// The original stages of Republic Defender: ground, scenery and building slots of each TD_ zone in the packs.
//   web/assets/td/<zone>.glb          the ground, one mesh per terrain chunk       (from extracted/gcnk)
//   web/assets/td/<zone>_<a>_<b>.dds  its colours, painted per chunk              (from extracted/gck2)
//   web/assets/td/<zone>.json         scenery, slots for turrets, routes, sky
//   web/assets/glb/td/<model>.glb     every piece of scenery used
// node tools/build-td-stages.mjs [zone ...]
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { Glb, CT } from './glb.mjs';
import { readAdr, dress } from './adr.mjs';
import { parseDme } from './dme.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { ROUTES } from './td-routes.mjs';

// The round Kamino pads have a tower in the middle (3.4 m) and are open to 7 m: the way goes round it, on the shorter side.
const ROUND = 5;
function around(route, pads) {
  for (const [cx, , cz] of pads) {
    const out = [], cut = (a, b) => {          // where the line a-b crosses the circle, as parts of its length
      const dx = b[0] - a[0], dz = b[1] - a[1], fx = a[0] - cx, fz = a[1] - cz, A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), D = B * B - 4 * A * (fx * fx + fz * fz - ROUND * ROUND);
      return D <= 0 ? [] : [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)].filter((t) => t > 0 && t < 1).map((t) => [a[0] + dx * t, a[1] + dz * t]);
    };
    let from = null; const inside = (p) => Math.hypot(p[0] - cx, p[1] - cz) < ROUND, angle = (p) => Math.atan2(p[1] - cz, p[0] - cx);
    route.forEach((p, i) => {
      if (i) for (const q of cut(route[i - 1], p)) {
        if (!from) { from = q; out.push(q); continue; }
        const a = angle(from); let turn = angle(q) - a; turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2)); const n = Math.max(2, Math.ceil(Math.abs(turn) / 0.3));
        for (let k = 1; k < n; k++) out.push([cx + Math.cos(a + turn * k / n) * ROUND, cz + Math.sin(a + turn * k / n) * ROUND].map((v) => +v.toFixed(2)));
        out.push(q); from = null;
      }
      if (!inside(p)) out.push(p);
    });
    route = out;
  }
  return route;
}

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/td'), MODELS = join(ROOT, 'web/assets/glb/td');
mkdirSync(OUT, { recursive: true }); mkdirSync(MODELS, { recursive: true });
const lower = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const DME = lower('dme'), DDS = lower('dds'), ADR = lower('adr'), XML = lower('xml'), GCNK = readdirSync(join(EX, 'gcnk'));

// Which sky belongs to which zone is not in the packs, only the skies; paired by name and by the original stage pictures (1-3 is at dusk).
const SKY = [[/Maridun_1-3/, 'Sky_Maridun_Dusk'], [/Maridun/, 'Sky_Maridun'], [/Felucia_3-1/, 'Sky_Felucia_Dusk'], [/Felucia/, 'Sky_Felucia'], [/Mustafar/, 'Sky_Mustafar'], [/Christophsis/, 'sky_christophsis'],
  [/Excis|Venerator/, 'sky_Excis'], [/Kamino_6-1/, 'Sky_Kamino'], [/Kamino_6-2/, 'Sky_Kamino_Overcast'], [/Kamino/, 'Sky_Kamino_Storm'], [/Geonosis_7-3/, 'Sky_Geonosis_Dusk'], [/Geonosis/, 'Sky_Geonosis'],
  [/Ryloth_8-2/, 'Sky_TD_Ryloth_8-2'], [/Ryloth/, 'Sky_Ryloth'], [/Iceberg/, 'Sky_TD_Iceberg_Planet'], [/Orto/, 'sky_TD_ortoplutonia']];
const sky = (zone) => readSky(SKY.find(([re]) => re.test(zone))[1]);
export function readSky(name) {
  const t = readFileSync(join(EX, 'xml', XML.get(name.toLowerCase() + '.xml')), 'latin1');
  const part = (tag) => new RegExp(`<${tag}[ >][\\s\\S]*?</${tag}>`).exec(t)?.[0] ?? '', at = (s, tag, k) => { const m = new RegExp(`<${tag}[^>]*\\b${k}="([^"]*)"`).exec(s); return m ? m[1] : null; };
  const num = (s, tag, k, or) => { const v = parseFloat(at(s, tag, k)); return Number.isFinite(v) ? v : or; }, rgb = (s) => ['R', 'G', 'B'].map((k) => num(s, 'Color', k, 128));
  const sun = part('SunLight'), fog = part('Fog'), hor = part('Horizon'), dome = part('Dome'), file = (s) => DDS.get((at(s, 'Texture', 'File') ?? '').toLowerCase()) ?? null;
  return { name, sun: { heading: num(sun, 'Direction', 'Heading', 0), pitch: num(sun, 'Direction', 'Pitch', 60), color: rgb(sun), brightness: num(sun, 'Color', 'Brightness', 1) },
    ambient: num(part('Ambient'), 'Texture', 'Brightness', 1), fog: { color: rgb(fog), near: num(fog, 'Range', 'Near', 200), far: num(fog, 'Range', 'Far', 400) },
    horizon: { file: file(hor), bottom: num(hor, 'Position', 'Bottom', 0), top: num(hor, 'Position', 'Top', 40) }, dome: file(dome) };
}

const modelOf = (def) => { let f = def.model; while (f && !DME.has(f.toLowerCase()) && f.length > 8) f = f.slice(1); return DME.get((f ?? '').toLowerCase()); };

// ---- slots ---- a platform has a square hole wherever a turret base goes; they are found by looking straight down on it
const slotCache = new Map();
function slotsOf(name) {
  if (slotCache.has(name)) return slotCache.get(name);
  const faces = [];
  for (const m of parseDme(readFileSync(join(EX, 'dme', modelOf(readAdr(join(EX, 'adr', ADR.get(name.toLowerCase() + '.adr'))))))).meshes)
    for (let i = 0; i < m.indices.length; i += 3) faces.push([0, 1, 2].map((k) => [0, 1, 2].map((c) => m.positions[m.indices[i + k] * 3 + c])));
  const top = (x, z) => {
    let y = -99;
    for (const [a, b, c] of faces) {
      const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-6) continue;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) y = Math.max(y, u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
    return y;
  };
  const slots = [];
  for (let x = -20; x <= 20; x += 2.5) for (let z = -30; z <= 30; z += 2.5) {
    const edge = [[2.3, 0], [-2.3, 0], [0, 2.3], [0, -2.3]].map(([a, b]) => top(x + a, z + b)), deck = Math.min(...edge);
    if (deck > -50 && Math.max(...edge) - deck < 0.6 && [[0.03, 0.03], [1.8, 1.8], [-1.8, 1.8], [1.8, -1.8], [-1.8, -1.8]].every(([a, b]) => top(x + a, z + b) < deck - 0.5)) slots.push([x, deck, z]);
  }
  slotCache.set(name, slots); return slots;
}

// ---- ground ----
export function chunksOf(zone) {
  const re = new RegExp('^' + zone.replace(/[-]/g, '\\-') + '_(-?\\d+)_(-?\\d+)\\.gcnk$', 'i'), list = [];
  for (const f of GCNK) { const m = re.exec(f), raw = m && readFileSync(join(EX, 'gcnk', f)); if (raw?.length > 17) list.push({ a: +m[1], b: +m[2], data: inflateSync(raw.subarray(16)) }); }
  return list;
}
// the vertices (32 bytes each) end the file; before them the indices, before those the batches: 16 times [first index, count, first vertex, count]
export function meshOf(d) {
  for (let nv = 1; nv < 60000; nv++) {
    const e = d.length - nv * 32 - 4; if (e < 8) return null;
    if (d.readUInt32LE(e) !== nv) continue;
    for (let ni = 3; ni < 200000; ni += 3) { const q = e - ni * 2 - 4; if (q < 0) break; if (d.readUInt32LE(q) === ni) return { q, ni, nv, index: q + 4, vertex: e + 4 }; }
  }
  return null;
}
export function batchesOf(d, m) {
  for (let p = m.q - 260; p > 0; p--) {                      // with or without the 512 x 512 weights in between
    if (d.readUInt32LE(p) !== 16) continue;
    let i = 0, v = 0, k = 0; const list = [];
    for (; k < 16; k++) { const [a, b, c, e] = [0, 4, 8, 12].map((o) => d.readUInt32LE(p + 4 + k * 16 + o)); if (a !== i || c !== v) break; i += b; v += e; list.push([a, b, c]); }
    if (k === 16 && i === m.ni && v === m.nv) return list;
  }
  return null;
}

// One terrain chunk as a node of `glb`, its colours beside it in `out`. material: file name -> glTF material.
export function groundChunk(glb, zone, { a, b, data }, side, x0, z0, out, material = (name) => ({ name })) {
  const m = meshOf(data), list = m && batchesOf(data, m); if (!list) { console.warn('  no ground in', zone, a, b); return null; }
  const pos = new Float32Array(m.nv * 3), nor = new Float32Array(m.nv * 3), uv = new Float32Array(m.nv * 2), idx = new Uint32Array(m.ni), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.nv; i++) {
    const p = m.vertex + i * 32;
    for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k] = data.readFloatLE(p + k * 4); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); nor[i * 3 + k] = data[p + 12 + k] / 127.5 - 1; }
    uv[i * 2] = (pos[i * 3 + 2] - z0) / side; uv[i * 2 + 1] = 1 - (pos[i * 3] - x0) / side;      // the picture lies on its side
  }
  for (const [first, n, base] of list) for (let i = first; i < first + n; i++) idx[i - i % 3 + 2 - i % 3] = data.readUInt16LE(m.index + i * 2) + base;      // turned round, glTF wants the front counter-clockwise
  const file = `${zone}_${a}_${b}`;
  writeFileSync(join(out, file + '.dds'), inflateSync(readFileSync(join(EX, 'gck2', file + '.gck2')).subarray(20)));
  return { m, node: glb.node({ name: file, mesh: glb.mesh({ primitives: [{ indices: glb.accessor(idx, 'SCALAR', CT.UINT, {}, 34963), material: glb.material(material(file)),
    attributes: { POSITION: glb.accessor(pos, 'VEC3', CT.FLOAT, { min: lo, max: hi }, 34962), NORMAL: glb.accessor(nor, 'VEC3', CT.FLOAT, {}, 34962), TEXCOORD_0: glb.accessor(uv, 'VEC2', CT.FLOAT, {}, 34962) } }] }) }) };
}

const used = new Set();
function stage(zone) {
  const chunks = chunksOf(zone), routes = ROUTES[zone], pts = routes.flat(), mid = [0, 1].map((k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2);
  // the small zones have tiles of 64 m, four to a chunk; the ones with many chunks have tiles of 20 m
  const tile = chunks.length > 16 ? 20 : 64, side = tile * 4, glb = new Glb(), nodes = [], props = new Map(); let faces = 0;
  for (const { a, b, data } of chunks) {
    for (const m of data.toString('latin1').matchAll(/([A-Za-z][A-Za-z0-9_-]+)\.adr\0/g)) {
      const at = m.index + m[0].length + 1; if (at + 44 > data.length) continue;
      const v = Array.from({ length: 9 }, (_, i) => +data.readFloatLE(at + i * 4).toFixed(3));
      if (v.every(Number.isFinite)) props.set(m[1] + v, [m[1], v[0], v[1], v[2], v[4], v[5], v[6], v[8]]);
    }
    const x0 = b * tile, z0 = a * tile;
    if (Math.abs(x0 + side / 2 - mid[0]) > side / 2 + 230 || Math.abs(z0 + side / 2 - mid[1]) > side / 2 + 230) continue;
    const made = groundChunk(glb, zone, { a, b, data }, side, x0, z0, OUT); if (!made) continue;
    const { m } = made; nodes.push(made.node);
    faces += m.ni / 3;
  }
  glb.json.scenes[0].nodes = nodes; writeFileSync(join(OUT, zone + '.glb'), glb.build());

  const scenery = {}, slots = []; let left = 0;
  for (const [name, x, y, z, yaw, pitch, roll, size] of props.values()) {
    if (/^invis_/i.test(name)) continue;            // carried a smoke effect
    if (!ADR.has(name.toLowerCase() + '.adr')) { left++; continue; }
    (scenery[name] ??= []).push([x, y, z, yaw, pitch, roll, size]); used.add(name);
    // platforms far below the deck of 5-4 are dressing on the hull
    if (/Platform_(\d|Plus)/.test(name) && !(zone === 'TD_Venerator_5-4' && y < 50)) for (const [u, deck, w] of slotsOf(name)) slots.push([x + u * Math.cos(yaw) + w * Math.sin(yaw), y + deck, z - u * Math.sin(yaw) + w * Math.cos(yaw), yaw].map((v) => +v.toFixed(2)));
  }
  writeFileSync(join(OUT, zone + '.json'), JSON.stringify({ zone, sky: sky(zone), middle: mid, routes: routes.map((r) => around(r, scenery.TD_Kamino_Road_Dome_01 ?? [])), slots, scenery }));
  console.log(`${zone}: ${nodes.length} chunks, ${faces} triangles, ${Object.values(scenery).flat().length} pieces of ${Object.keys(scenery).length} models, ${slots.length} slots, ${routes.length} routes${left ? `, ${left} pieces without a model` : ''}`);
}

if (process.argv[1] === import.meta.filename) {
  const only = process.argv.slice(2);
  for (const zone of only.length ? only : Object.keys(ROUTES)) stage(zone);
  let made = 0;
  for (const n of used) {
    if (existsSync(join(MODELS, n + '.glb'))) continue;
    try { const def = readAdr(join(EX, 'adr', ADR.get(n.toLowerCase() + '.adr'))); writeFileSync(join(MODELS, n + '.glb'), dmeToGlb(readFileSync(join(EX, 'dme', modelOf(def))), (t) => DDS.get(t.toLowerCase()) || t, (m) => dress(m, def)).glb); made++; }
    catch (e) { console.warn('  no model for', n, e.message); }
  }
  console.log(`${used.size} models of scenery, ${made} new`);
}
