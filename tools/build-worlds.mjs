// The planets of the ground battles (tools/worlds.mjs): ground, scenery, sky; and those one meets there.
//   web/assets/worlds/<name>.scene.json   scenery, light, arrival
//   web/assets/worlds/<name>.glb, <zone>_<a>_<b>.dds   the ground and its colours
//   web/assets/worlds/<name>.heights.bin  the height of the ground every 2 m, in cm, row by row along z; -32768: no ground
//   web/assets/worlds/foes.json           the guns of the fighters and what they drop
//   web/assets/glb/housing/*.glb          scenery (shared with the houses)
//   web/assets/glb/actors/Foe_*.glb       the fighters
// node tools/build-worlds.mjs [foes | <name> ...]     nothing named: all
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Glb } from './glb.mjs';
import { chunksOf, groundChunk } from './build-td-stages.mjs';
import { build } from './build-actors.mjs';
import { shotOf } from './shots.mjs';
import { FOES, GUNS } from './foes.mjs';
import { PLANETS, WORLDS } from './worlds.mjs';
import { trimPictures } from './build-pictures.mjs';

const wanted = process.argv.splice(2);                     // taken away before build-housing.mjs looks at them
const { modelFor, placed, sky, layersOf, detailOf } = await import('./build-housing.mjs');
const OUT = join(import.meta.dirname, '../web/assets/worlds'); mkdirSync(OUT, { recursive: true });
const want = (n) => !wanted.length || wanted.includes(n), fix = (v) => +v.toFixed(3);

const STEP = 2, NONE = -32768;
function world(name, { zone, sky: skyName, map, arrive, table, opens, more = [] }) {
  const chunks = chunksOf(zone), side = 256, glb = new Glb(), nodes = [], layers = layersOf(zone), light = sky(skyName);
  const ends = [0, 1].map((k) => { const l = chunks.map((c) => [c.b, c.a][k] * 64); return [Math.min(...l), Math.max(...l) + side]; }), wide = ends.map(([a, b]) => (b - a) / STEP + 1), h = new Int16Array(wide[0] * wide[1]).fill(NONE); let low = Infinity;
  for (const c of chunks) {
    const made = groundChunk(glb, zone, c, side, c.b * 64, c.a * 64, OUT, (f) => ({ name: f, doubleSided: true, extras: { dds: `./assets/worlds/${f}.dds`, detail: detailOf(c.data, layers) } })); if (!made) continue;
    nodes.push(made.node);
    const prim = glb.json.meshes.at(-1).primitives[0], view = (i, T) => { const v = glb.json.bufferViews[glb.json.accessors[i].bufferView]; return new T(new Uint8Array(Buffer.concat(glb.chunks).subarray(v.byteOffset, v.byteOffset + v.byteLength)).buffer); };
    const pos = view(prim.attributes.POSITION, Float32Array), idx = view(prim.indices, Uint32Array);
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, e] = [0, 1, 2].map((k) => { const j = idx[i + k] * 3; return [pos[j] - ends[0][0], pos[j + 1], pos[j + 2] - ends[1][0]]; }), d = (b[2] - e[2]) * (a[0] - e[0]) + (e[0] - b[0]) * (a[2] - e[2]); if (Math.abs(d) < 1e-9) continue;
      for (let p = Math.max(0, Math.ceil(Math.min(a[0], b[0], e[0]) / STEP)); p <= Math.min(wide[0] - 1, Math.max(a[0], b[0], e[0]) / STEP); p++) for (let q = Math.max(0, Math.ceil(Math.min(a[2], b[2], e[2]) / STEP)); q <= Math.min(wide[1] - 1, Math.max(a[2], b[2], e[2]) / STEP); q++) {
        const x = p * STEP, z = q * STEP, u = ((b[2] - e[2]) * (x - e[0]) + (e[0] - b[0]) * (z - e[2])) / d, v = ((e[2] - a[2]) * (x - e[0]) + (a[0] - e[0]) * (z - e[2])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = Math.round((u * a[1] + v * b[1] + (1 - u - v) * e[1]) * 100); low = Math.min(low, y); h[p * wide[1] + q] = Math.max(h[p * wide[1] + q], y);
      }
    }
  }
  glb.json.scenes[0].nodes = nodes; writeFileSync(join(OUT, name + '.glb'), glb.build()); writeFileSync(join(OUT, name + '.heights.bin'), Buffer.from(h.buffer));
  const pieces = [{ name: 'Ground', glb: `../worlds/${name}.glb` }]; let none = 0;
  for (const x of placed(chunks)) {
    if (/^invis_/i.test(x.name)) continue; const m = modelFor(x.name); if (!m) { none++; continue; }
    pieces.push({ name: x.name, glb: m.glb, position: x.position, rotation: x.rotation, scale: x.scale, size: fix(Math.hypot(m.bbox[3] - m.bbox[0], m.bbox[4] - m.bbox[1], m.bbox[5] - m.bbox[2]) * x.scale), ...(m.effects.length && { effects: m.effects }) });
  }
  for (const p of pieces) if (/Starfighter/i.test(p.name) && opens.some(([x, , z]) => Math.hypot(p.position[0] - x, p.position[2] - z) < 5)) p.opens = true;
  for (const [adr, position, scale] of [['Iceberg_3_GalaxyMap_Mesh_V2', table, 1], ...more]) pieces.push({ name: adr, glb: modelFor(adr).glb, position, rotation: [0, 0, 0], scale, opens: true });
  const [x, y, z, dx, dz] = arrive;
  writeFileSync(join(OUT, name + '.scene.json'), JSON.stringify({ name, world: { map, x: ends[0], z: ends[1], wide, step: STEP, low: low / 100 }, indoor: true, light: { sky: light, lamps: [] }, pieces, spawn: { position: [x, y + 1.65, z].map(fix), yaw: fix(Math.atan2(-dx, -dz)) } }));
  console.log(`${name}: ${nodes.length} chunks, x ${ends[0]}, z ${ends[1]}, lowest ${low / 100}, ${pieces.length - 1} pieces of ${new Set(pieces.map((p) => p.glb)).size - 1} models${none ? `, ${none} without a model` : ''}, ${pieces.filter((p) => p.effects).length} with effects, fog ${light.fog.near} to ${light.fog.far}`);
}
for (const [name, def] of Object.entries(WORLDS)) if (want(name)) world(name, def);
if (want('maps')) {                                     // the planets on the Galaxy Map: GalaxyMapWindow.swf asks for them by number
  const ROOT = join(import.meta.dirname, '..'), dds = new Map(readdirSync(join(ROOT, 'extracted/dds')).map((f) => [f.toLowerCase(), f]));
  const names = new Map(readFileSync(join(ROOT, 'web/Runtime/Client/Resources/Images/images.txt'), 'utf8').split(/\r?\n/).map((l) => l.split('^')));
  for (const id of PLANETS) { const f = dds.get(names.get(String(id))?.toLowerCase()); if (!f) { console.warn('no picture', id); continue; } execFileSync('magick', [join(ROOT, 'extracted/dds', f) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); console.log(id, f); }
  trimPictures();
}
if (want('foes')) {
  for (const [name, def] of Object.entries(FOES)) build('Foe_' + name, def);
  const EX = join(import.meta.dirname, '../extracted/adr'), guns = {};
  for (const [name, [adr, kind]] of Object.entries(GUNS)) { const s = shotOf(join(EX, adr + '.adr'), kind); guns[name] = { glb: modelFor(adr).glb, fx: s.fx, from: s.from, sounds: s.sounds.map((x) => x.id) }; }
  const drops = Object.fromEntries([['health', 'CMBT_PowerUP_Health'], ['power', 'CMBT_PowerUP_Force']].map(([k, adr]) => [k, modelFor(adr)]));
  writeFileSync(join(OUT, 'foes.json'), JSON.stringify({ guns, drops })); console.log(JSON.stringify({ guns, drops }));
}
