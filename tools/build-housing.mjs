// Player houses (web/src/house.js): the lots they stand on and the furniture.
//   web/assets/housing/<lot>.scene.json   scenery, light, place of arrival, where one may build
//   web/assets/housing/<lot>.glb, <zone>_<a>_<b>.dds   the ground and its colours
//   web/assets/housing/items.json         furniture: item number -> model, category, set
//   web/assets/glb/housing/*.glb          scenery and furniture
// node tools/build-housing.mjs [furniture | <lot> ...]     nothing named: all
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Glb } from './glb.mjs';
import { loadGR2 } from './gr2.mjs';
import { compose, multiply } from './mat4.mjs';
import { readAdr, dress } from './adr.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { chunksOf, groundChunk } from './build-td-stages.mjs';
import { trimPictures } from './build-pictures.mjs';
import { LOTS, CATEGORIES } from './housing.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/housing'), GLB = join(ROOT, 'web/assets/glb/housing'), FX = join(ROOT, 'web/assets/effects');
for (const d of [OUT, GLB, FX]) mkdirSync(d, { recursive: true });
const lower = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const ADR = lower('adr'), DME = lower('dme'), DDS = lower('dds'), XML = lower('xml'), TGA = lower('tga');
const BARE = new Map([...ADR.values()].filter((f) => /furniture/i.test(f)).map((f) => [f.slice(0, -4).toLowerCase().replaceAll('_', ''), f.slice(0, -4)]));      // the pictures' names place the _ differently
const wanted = process.argv.slice(2), want = (p) => !wanted.length || wanted.includes(p);
const fix = (v) => +v.toFixed(3);

// ---- models ----
// Where the bones stand that effects hang on: a turret's muzzles, the lamps of the DJ lights. Most pieces have no skeleton, the names in them mean nothing: those effects are placed from the piece's own middle.
const GR2 = lower('gr2');
function seatsOf(def) {
  let bones = null; for (const c of def.effects.length ? def.clips : []) { const f = GR2.get(c.toLowerCase()); bones = f && loadGR2(join(EX, 'gr2', f)).root.Skeletons?.[0]?.Bones; if (bones) break; }
  const world = (i) => { const { position: p, orientation: q } = bones[i].Transform, m = compose(p, q, [1, 1, 1]), up = bones[i].ParentIndex; return up >= 0 ? multiply(world(up), m) : m; };
  return (name) => { const i = bones?.findIndex((b) => b.Name.toLowerCase() === name.toLowerCase()) ?? -1; return i >= 0 ? { seat: Array.from(world(i), (v) => +v.toFixed(4)) } : null; };
}
const models = new Map();
export function modelFor(adr, label = '') {
  const key = adr + (label && '~' + label); if (models.has(key)) return models.get(key);
  let out = null;
  try {
    const def = readAdr(join(EX, 'adr', adr + '.adr')); let file = def.model;
    while (file && !DME.has(file.toLowerCase()) && file.length > 8) file = file.slice(1);        // a length byte in front can look like a letter
    if (!file || !DME.has(file.toLowerCase())) throw new Error('no such model');
    const { glb, model } = dmeToGlb(readFileSync(join(EX, 'dme', DME.get(file.toLowerCase()))), (t) => DDS.get(t.toLowerCase()) || t, (m) => dress(m, def, label));
    writeFileSync(join(GLB, key + '.glb'), glb);
    for (const { file: f } of def.effects) { const x = XML.get(f.toLowerCase()); if (x) writeFileSync(join(FX, f), readFileSync(join(EX, 'xml', x), 'utf8').replace(/[\w.-]+\.dds/gi, (n) => DDS.get(n.toLowerCase()) || n)); }
    const seat = seatsOf(def);
    out = { glb: `housing/${key}.glb`, bbox: model.bbox.map(fix), effects: def.effects.filter((e) => XML.has(e.file.toLowerCase())).map((e) => ({ ...e, ...seat(e.bone) })) };
  } catch (e) { console.warn('  no model for', key, e.message); }
  models.set(key, out); return out;
}

// ---- lots ----
export function placed(chunks) {
  const out = new Map();
  for (const { data } of chunks) for (const m of data.toString('latin1').matchAll(/([A-Za-z0-9_][A-Za-z0-9_-]+)\.adr\0/g)) {
    let n = m[1]; while (n && !ADR.has(n.toLowerCase() + '.adr')) n = n.slice(1);
    const at = m.index + m[0].length + 1; if (!n || at + 36 > data.length) continue;
    const v = Array.from({ length: 9 }, (_, i) => fix(data.readFloatLE(at + i * 4))); if (!v.every(Number.isFinite)) continue;
    n = ADR.get(n.toLowerCase() + '.adr').slice(0, -4); out.set(n + v, { name: n, position: v.slice(0, 3), rotation: [v[5], v[4], v[6]], scale: v[8] });
  }
  return [...out.values()];
}
const NOON = '10:05';                                     // skies that change with the hour stay at this one
export function sky(name) {
  const t = readFileSync(join(EX, 'xml', XML.get(name.toLowerCase() + '.xml')), 'latin1').replace(/<!--[\s\S]*?-->/g, '').replace(/<\w+ Time="([^"]*)"[^>]*\/>/g, (x, at) => (at === NOON ? x : ''));
  const part = (n) => new RegExp(`<${n}[ >][\\s\\S]*?</${n}>`).exec(t)?.[0] ?? '';
  const at = (s, n, k) => new RegExp(`<${n}[^>]*\\b${k}="([^"]*)"`).exec(s)?.[1], num = (s, n, k, or) => { const v = parseFloat(at(s, n, k)); return Number.isFinite(v) ? v : or; };
  const picture = (s) => { const f = (at(s, 'Texture', 'File') ?? '').toLowerCase(), base = f.replace(/\.\w+$/, ''); return DDS.get(base + '.dds') ?? TGA.get(base + '.tga') ?? null; };
  const rgb = (s) => ['R', 'G', 'B'].map((k) => num(s, 'Color', k, 128)), sun = part('SunLight'), fog = part('Fog'), hor = part('Horizon'), amb = at(part('Ambient'), 'Texture', 'File');
  // as in the tower defense stage in the same crater (web/src/td/game.js): a sun hardly over the horizon is lifted, and the scenery throws no shadow, or the ground would be black
  const tall = num(sun, 'Direction', 'Pitch', 45);
  const mesh = /<Mesh[^>]*File="([^"]*)"/.exec(t)?.[1], dme = mesh && DME.get(mesh.toLowerCase());
  if (dme) writeFileSync(join(GLB, dme.replace(/\.dme$/i, '.glb')), dmeToGlb(readFileSync(join(EX, 'dme', dme)), (x) => DDS.get(x.toLowerCase()) || x).glb);
  return { name, sun: { heading: num(sun, 'Direction', 'Heading', 210), pitch: Math.max(35, tall), ...(tall < 35 && { low: true }), color: rgb(sun), brightness: num(sun, 'Color', 'Brightness', 1) },
    ambient: { file: TGA.get((amb ?? '').toLowerCase().replace(/\.\w+$/, '.tga')) ?? 'ambient_lightSaber_Construction_chamber.tga', brightness: num(part('Ambient'), 'Texture', 'Brightness', 1) },
    fog: { color: rgb(fog), near: num(fog, 'Range', 'Near', 75), far: num(fog, 'Range', 'Far', 450) }, bloom: num(part('Post'), 'Bloom', 'Strength', 0),
    dome: picture(part('Dome')), horizon: { file: picture(hor), bottom: num(hor, 'Position', 'Bottom', -10), top: num(hor, 'Position', 'Top', 40) }, ...(dme && { mesh: `housing/${dme.replace(/\.dme$/i, '.glb')}` }) };
}

// The heights of the ground every 2 m around a point, from its triangles.
const STEP = 2, HALF = 120;
function heights(meshes, cx, cz) {
  const n = HALF * 2 / STEP + 1, h = new Float32Array(n * n).fill(-1e9), x0 = cx - HALF, z0 = cz - HALF;
  for (const { pos, idx } of meshes) for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const j = idx[i + k] * 3; return [pos[j], pos[j + 1], pos[j + 2]]; });
    const lo = [0, 2].map((k) => Math.min(a[k], b[k], c[k])), hi = [0, 2].map((k) => Math.max(a[k], b[k], c[k]));
    if (hi[0] < x0 || lo[0] > cx + HALF || hi[1] < z0 || lo[1] > cz + HALF) continue;
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
    for (let p = Math.max(0, Math.ceil((lo[0] - x0) / STEP)); p <= Math.min(n - 1, (hi[0] - x0) / STEP); p++) for (let q = Math.max(0, Math.ceil((lo[1] - z0) / STEP)); q <= Math.min(n - 1, (hi[1] - z0) / STEP); q++) {
      const x = x0 + p * STEP, z = z0 + q * STEP, u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) h[p * n + q] = Math.max(h[p * n + q], u * a[1] + v * b[1] + (1 - u - v) * c[1]);
    }
  }
  return { h, n, x0, z0, at: (x, z) => h[Math.round((x - x0) / STEP) * n + Math.round((z - z0) / STEP)] ?? -1e9 };
}
// The picture laid over the ground close up. The zone's list has [number, layer, file, how often in a tile of 64 m]; each of a chunk's 16 tiles names its layers, the first one lies everywhere.
export function layersOf(zone) {
  const d = readFileSync(join(EX, 'gzne', zone + '.gzne')), out = []; let at = 52; const text = () => { const z = d.indexOf(0, at), s = d.toString('latin1', at, z); at = z + 1; return s; };
  for (let n = d.readUInt32LE(48); n > 0; n--) { const id = d.readUInt32LE(at); at += 4; text(); const file = text(), repeat = d.readUInt32LE(at); at += 8; out[id] = { file: DDS.get(file.toLowerCase()), repeat }; }
  return out;
}
const mean = new Map();
function meanOf(file) {                                   // what counts as middle grey: its average colour
  if (!mean.has(file)) { const m = execFileSync('magick', [join(EX, 'dds', file) + '[0]', '-alpha', 'off', '-resize', '1x1!', '-depth', '8', 'rgb:-']); mean.set(file, [...m.subarray(0, 3)]); }
  return mean.get(file);
}
export function detailOf(data, layers) {
  const many = new Map();
  for (let o = 4; o < 1400; o += 4) if (data.readUInt32LE(o) === 0xc47a0000 && data.readUInt32LE(o + 12) !== 0xc47a0000) { const id = data.readUInt32LE(o + 8); many.set(id, (many.get(id) ?? 0) + 1); }
  const d = layers[[...many].sort((a, b) => b[1] - a[1])[0]?.[0]]; return d?.file && Math.max(...meanOf(d.file)) > 8 ? { file: d.file, repeat: d.repeat * 4, mean: meanOf(d.file) } : undefined;
}

function lot(id, { zone, name, icon, sky: skyName, area, arrive }) {
  const chunks = chunksOf(zone), side = (chunks.length > 16 ? 20 : 64) * 4, things = placed(chunks), light = sky(skyName);
  const ship = things.filter((x) => /JediStarfighter/.test(x.name)).sort((a, b) => /Hangar/.test(b.name) - /Hangar/.test(a.name))[0];
  const spot = /<AreaDefinition[^>]*x1="([-\d.]+)" y1="([-\d.]+)" z1="([-\d.]+)"/.exec(readFileSync(join(EX, 'xml', XML.get(zone.toLowerCase() + 'areas.xml') ?? 'Housing_Environment_TatooineAreas.xml'), 'latin1')).slice(1).map(Number);   // without a ship: the middle of its sound
  const by = arrive ? [arrive[0], arrive[2]] : ship ? [ship.position[0], ship.position[2]] : [spot[0], spot[2]].map((v) => (v > 30 && v < side * 4 ? v : 256));
  const glb = new Glb(), nodes = [], meshes = [], layers = layersOf(zone);
  const reach = Math.min(Math.max(light.fog.far + 60, 260), 520);
  for (const c of chunks) {
    const made = groundChunk(glb, zone, c, side, c.b * 64, c.a * 64, OUT, (f) => ({ name: f, doubleSided: true, extras: { dds: `./assets/housing/${f}.dds`, detail: detailOf(c.data, layers) } })); if (!made) continue;
    nodes.push(made.node); const { m } = made, prim = glb.json.meshes.at(-1).primitives[0], view = (i, T) => { const a = glb.json.accessors[i], v = glb.json.bufferViews[a.bufferView]; return new T(new Uint8Array(Buffer.concat(glb.chunks).subarray(v.byteOffset, v.byteOffset + v.byteLength)).buffer); };
    meshes.push({ pos: view(prim.attributes.POSITION, Float32Array), idx: view(prim.indices, Uint32Array) }); void m;
  }
  glb.json.scenes[0].nodes = nodes; writeFileSync(join(OUT, id + '.glb'), glb.build());

  // where he stands and where he may build
  const g = heights(meshes, ...by), near = []; for (let r = 5; r < 12; r += 1) for (let a = 0; a < 24; a++) { const p = [by[0] + Math.cos(a * Math.PI / 12) * r, by[1] + Math.sin(a * Math.PI / 12) * r], y = g.at(...p); if (y > -1e8) near.push(y); }
  near.sort((a, b) => a - b); const level = arrive?.[1] ?? (ship && /Hangar.*_02/.test(ship.name) ? ship.position[1] - 1.2 : near[near.length >> 1] ?? 0)       // on every level lot that ship stands 1.2 m up
    , box = area;
  const mid = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2], way = Math.atan2(mid[1] - by[1], mid[0] - by[0]), start = arrive ?? (ship ? [by[0] + Math.cos(way) * 6, 0, by[1] + Math.sin(way) * 6] : [mid[0], 0, mid[1]]);
  start[1] = id === 'Kamino' ? start[1] : g.at(start[0], start[2]) > -1e8 ? g.at(start[0], start[2]) : level;

  const pieces = [{ name: 'Ground', glb: `../housing/${id}.glb` }]; let left = 0;
  for (const x of things) {
    if (/^invis_/i.test(x.name) || Math.hypot(x.position[0] - mid[0], x.position[2] - mid[1]) > reach) { left++; continue; }
    const m = modelFor(x.name); if (!m) continue;
    pieces.push({ name: x.name, glb: m.glb, position: x.position, rotation: x.rotation, scale: x.scale, ...(m.effects.length && Math.hypot(x.position[0] - mid[0], x.position[2] - mid[1]) < 110 && { effects: m.effects }) });
  }
  writeFileSync(join(OUT, id + '.scene.json'), JSON.stringify({ name: id, lot: { title: name, icon, area: box.map(fix), level: fix(level), ship: ship?.name ?? null }, indoor: true, light: { sky: light, lamps: [] }, pieces,
    spawn: { position: [start[0], start[1] + 1.65, start[2]].map(fix), yaw: fix(Math.atan2(-(mid[0] - start[0]), -(mid[1] - start[2]))) } }));
  console.log(`${id}: ${nodes.length} chunks, ${pieces.length - 1} pieces (${left} too far off), level ${fix(level)}, may build ${box.map(Math.round)} = ${Math.round(box[2] - box[0])} x ${Math.round(box[3] - box[1])} m, arrives ${start.map(Math.round)}, ${light.dome} ${light.horizon.file} ${light.ambient.file}${light.mesh ? ' ' + light.mesh : ''}`);
}

// ---- furniture ---- the item list lived on the server; an item's picture is named after its model and the look it has: Furniture_CoruscantHighClass_Bed01_Purple
function furniture() {
  const rows = (f) => readFileSync(join(EX, 'txt', f), 'latin1').split(/\r?\n/).map((l) => l.split('^')), image = new Map(rows('Images.txt').map((r) => [r[0], r[1]]));
  const store = JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/store.json'))), sold = new Set(Object.values(store).flatMap((s) => Object.values(s).flat()).map((x) => x[0]));
  const more = readFileSync(join(ROOT, 'web/Runtime/Client/Resources/Images/ImageSetMappings.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^')), names = new Map(readFileSync(join(ROOT, 'web/Runtime/Client/Resources/Images/images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^')));
  const items = {}, sets = new Map(), none = [], seen = new Set();
  for (const [set, type, picture] of more) {
    const key = /^Icon_Item_(Furniture_.+)_64\.dds$/i.exec(names.get(picture) ?? image.get(picture) ?? '')?.[1]; if (type !== '6' || !key || !sold.has(+set) || seen.has(+set)) continue;
    seen.add(+set);
    const parts = key.replace('TournamentTrophy_Box1', 'TournamentTrophy').replace('CrisisZero', 'CrisisZiro').replace('Fatheads_CloneTrooper_01', 'Fatheads_CloneTrooler_01').replace('MonkeyLizardFountain_', 'Fountains_').split('_'); let found = null;
    for (const plain of [(s) => s, (s) => s.replace(/\d+$/, '')]) for (let k = parts.length; k > 1 && !found; k--) for (const front of ['', 'housing']) {
      const adr = BARE.get(front + plain(parts.slice(0, k).join('').toLowerCase())); if (adr && !found) found = [adr, parts.slice(k).join('_')];
    }
    if (!found) { none.push(key); continue; }
    const def = readAdr(join(EX, 'adr', found[0] + '.adr')), look = Object.values(def.swaps).flat().map((s) => s.label).find((l) => l && l.toLowerCase() === found[1].toLowerCase()) ?? '';
    const m = modelFor(found[0], look); if (!m) { none.push(key); continue; }
    const group = parts[1], category = Math.max(0, CATEGORIES.findIndex(([, , re]) => re?.test(key.replace(/^Furniture_/, '_')))) || (CATEGORIES[0][2].test(key) ? 0 : 2);
    if (!sets.has(group)) sets.set(group, []); sets.get(group).push(+set);
    items[set] = { glb: m.glb.slice(8), box: m.bbox, at: category, ...(m.effects.length && { effects: m.effects }) };
  }
  // the pictures of the lots and categories, for the windows
  const art = join(ROOT, 'web/art/ui/sourceart'), wantSet = new Set(CATEGORIES.map((c) => String(c[1]))), pictures = [...Object.values(LOTS).map((l) => String(l.icon)), ...more.filter((r) => wantSet.has(r[0])).map((r) => r[2])];
  for (const id of new Set(pictures)) { const f = DDS.get((names.get(id) ?? '').toLowerCase()); if (!f) { console.warn('no picture', id); continue; } execFileSync('magick', [join(EX, 'dds', f) + '[0]', join(art, f.replace(/\.dds$/i, '.png'))]); }
  trimPictures();
  const words = (s) => s.replace(/^(Building|Environment)Set(.+)/, '$2 $1 Set').replace(/([a-z])([A-Z])/g, '$1 $2');
  writeFileSync(join(OUT, 'items.json'), JSON.stringify({ lots: Object.entries(LOTS).map(([id, { name, icon }]) => ({ id, name, icon })), categories: CATEGORIES.map(([n, icon]) => [n, icon]), sets: [...sets].map(([n, l]) => [words(n), l]).sort((a, b) => a[0].localeCompare(b[0])), items }));
  console.log(`furniture: ${Object.keys(items).length} items, ${sets.size} sets; ${CATEGORIES.map(([n], i) => n + ' ' + Object.values(items).filter((x) => x.at === i).length).join(', ')}\nwithout a model (${none.length}): ${none.join(' ')}`);
}

if (process.argv[1] === import.meta.filename) {
  for (const [id, def] of Object.entries(LOTS)) if (want(id)) lot(id, def);
  if (want('furniture')) furniture();
  void existsSync;
}
