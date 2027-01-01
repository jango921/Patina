// Builds the Jedi Temple rooms behind the doors: every object at its original zone position.
//   web/assets/rooms/<Room>.scene.json + shared models in web/assets/glb/rooms/
// Coordinates stay in zone space, only moved so the room's own origin is 0,0,0.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { readAdr, dress } from './adr.mjs';
import { ROOMS } from './rooms.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { ORIGIN as VERANDA, dmeFor, buildSignFaces, linkDoors } from './veranda-doors.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted');
const OUT = join(ROOT, 'web/assets/rooms'), GLB = join(ROOT, 'web/assets/glb/rooms');
mkdirSync(OUT, { recursive: true }); mkdirSync(GLB, { recursive: true });

// rooms with windows onto the city
const VIEW = { Hallway: 1, Hangar: 1, Lounge: 1, TrainingRoom: 1, LightsaberConstruction: 1, Club: 1 };

const lower = (dir) => new Map(readdirSync(join(EX, dir)).map((f) => [f.toLowerCase(), f]));
const ADR = lower('adr'), DME = lower('dme'), DDS = lower('dds');
const resolveTex = (n) => DDS.get(n.toLowerCase()) || n;

export function placements(zone) {
  const found = new Map();
  for (const f of readdirSync(join(EX, 'gcnk')).filter((f) => new RegExp(`^${zone}_-?\\d+_-?\\d+\\.gcnk$`).test(f))) {
    const file = readFileSync(join(EX, 'gcnk', f));
    if (file.length < 17) continue;                                       // empty chunk
    const d = inflateSync(file.subarray(16));
    for (const m of d.toString('latin1').matchAll(/([A-Za-z0-9_-]+)\.adr\0/g)) {
      const at = m.index + m[0].length + 1;
      if (at + 44 > d.length) continue;
      const v = Array.from({ length: 9 }, (_, i) => d.readFloatLE(at + i * 4));
      if (!v.every(Number.isFinite)) continue;
      // big pieces are listed once per chunk they touch
      found.set([m[1], ...v.map((x) => x.toFixed(2))].join(), { name: m[1], p: v.slice(0, 3), rotation: [v[5], v[4], v[6]], scale: v[8] });
    }
  }
  return [...found.values()];
}

// Lamps the designers placed by hand: type name, position, range, strength, colour.
function placedLights(zone) {
  const found = new Map();
  for (const f of readdirSync(join(EX, 'gcnk')).filter((f) => new RegExp(`^${zone}_-?\\d+_-?\\d+\\.gcnk$`).test(f))) {
    const file = readFileSync(join(EX, 'gcnk', f));
    if (file.length < 17) continue;
    const d = inflateSync(file.subarray(16));
    for (const m of d.toString('latin1').matchAll(/newLight\0([A-Za-z0-9_ ]+)\0/g)) {
      const at = m.index + m[0].length + 1, v = [0, 1, 2, 4, 5].map((i) => +d.readFloatLE(at + i * 4).toFixed(3));
      found.set(m[1] + v, { type: m[1], p: v.slice(0, 3), range: v[3], power: v[4], color: [...d.subarray(at + 25, at + 28)] });
    }
  }
  return [...found.values()];
}
const lamps = {};
export const lightsIn = ({ zone, origin, area }) => (lamps[zone] ??= placedLights(zone))
  .filter(({ p }) => p[0] >= area[0] && p[0] <= area[2] && p[2] >= area[1] && p[2] <= area[3] && Math.abs(p[1] - origin[1]) < 45)
  .map(({ type, p, range, power, color }) => ({ type, position: p.map((v, i) => +(v - origin[i]).toFixed(3)), range, power, color }));

// Sun, ambient light, fog and bloom from the game's own sky definition.
export function readSky(file) {
  const x = readFileSync(join(EX, 'xml', file + '.xml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const n = (tag, ...keys) => { const t = new RegExp(`<${tag}\\b[^>]*>`).exec(x)?.[0] ?? ''; return keys.map((k) => +(new RegExp(`${k}="([^"]*)"`).exec(t)?.[1] ?? 0)); };
  const sunColor = /<SunLight>[\s\S]*?<\/SunLight>/.exec(x)[0], amb = /<Ambient>\s*<Texture File="([^"]+)" Brightness="([^"]+)"/.exec(x);
  const c = (s) => ['R', 'G', 'B'].map((k) => +new RegExp(`${k}="(\\d+)"`).exec(s)[1]);
  const [heading, pitch] = n('Direction', 'Heading', 'Pitch'), [near, far] = n('Range', 'Near', 'Far');
  return { name: file, sun: { heading, pitch, color: c(sunColor), brightness: +/<Color[^>]*Brightness="([^"]+)"/.exec(sunColor)[1] },
    ambient: { file: amb[1], brightness: +amb[2] }, fog: { color: c(/<Fog>[\s\S]*?<\/Fog>/.exec(x)[0]), near, far }, bloom: n('Bloom', 'Strength')[0] };
}

// props with their own movement, built by build-actors.mjs
const MOVING = { JediTemple_Lounge_Fan: 'Fan', JediTemple_Workshop_Buckets: 'Buckets' };

// The Training Room's two lifts: moving things came from the server, so they are not in the zone data. Model, places, height, speed and time as the open
// server project Oxide has them (github.com/soir20/oxide), less the room's origin [136, 10, 380]. One goes to the balcony, one to the duelling platform.
const LIFTS = { TrainingRoom: [{ x: 12.8, z: 0, rise: 10, turn: 10 }, { x: -5.1, z: 0, rise: 12, turn: 12 }].map((l) => ({ name: 'Furniture_BuildingSetMustafar_Floor01', half: 2.5, thick: 0.13, low: -13.62, speed: 2, ...l })) };

// Walls nobody sees, from the end of the zone's .gzne file: each a strip of points, bottom and top in turn. As [x0, z0, x1, z1, bottom, top].
function hiddenWalls(zone, origin, [ax, az, bx, bz]) {
  const d = readFileSync(join(EX, 'gzne', zone + '.gzne')), out = []; let at = d.indexOf('.dds\0') + 5 + 12;
  for (let n = d.readUInt32LE(at), i = (at += 4, 0); i < n; i++) {
    const count = d.readUInt32LE(at), p = Array.from({ length: count }, (_, k) => [0, 4, 8].map((o) => d.readFloatLE(at + 4 + k * 12 + o))); at += 4 + count * 12;
    for (let k = 0; k + 3 < count; k += 2) if (p[k][0] >= ax && p[k][0] <= bx && p[k][2] >= az && p[k][2] <= bz)
      out.push([p[k][0] - origin[0], p[k][2] - origin[2], p[k + 2][0] - origin[0], p[k + 2][2] - origin[2], p[k][1] - origin[1], p[k + 1][1] - origin[1]].map((v) => +v.toFixed(3)));
  }
  if (at !== d.length) throw new Error('walls of ' + zone + ' do not end with the file');
  return out;
}

// The Hangar's two starfighters: way (txt/RailPoints.txt), ship, seconds in sight (Oxide's zone file). Effect 1021 of both: engine glow, wing-tip trails after 2 s, sound 1090.
const FLYBYS = { Hangar: [{ rail: 37, ship: 'Ship_JediStarfighter_PurpleStripes', seen: 12.5 }, { rail: 36, ship: 'Ship_JediStarfighter_Green', seen: 11.5 }] };
const flyby = ({ rail, ship, seen }, origin) => ({ glb: modelFor(ship).glb, name: ship, seen, sound: 1090,
  effects: [{ file: 'Glow_Engine_JediStarfighter.xml', at: [0, 0, 0], after: 0 }, { file: 'Trail_WingTip_blue_loop_JediStarfighter.xml', at: [0, 0, -0.8], after: 2 }],
  points: readFileSync(join(EX, 'txt/RailPoints.txt'), 'utf8').split(/\r?\n/).map((l) => l.split('^')).filter((l) => l[0] === String(rail)).sort((a, b) => a[1] - b[1]).map((l) => [...[2, 3, 4].map((k, i) => +(l[k] - origin[i]).toFixed(3)), +l[5], +l[6]]) });

// What starts a minigame here: Oxide has Star Typer on the Hangar's monitor and the two ships beside it. [zone x, z, number in games.js]
const PLAY = { Hangar: [[83.21, -195.01, 19], [78.92, -194.06, 19], [88.13, -194.29, 19]] };

// The Hangar stands open to the city, so there it reaches as far as its sky file shows things (FadeRange), counted from the opening to the nearest part of a block.
const OPENING = { Hangar: { at: [72, -181], reach: 700 } };
function cityNear({ at: [x, z], reach }, { name, p, rotation: [, yaw], scale }) {
  const b = modelFor(name)?.bbox; if (!b) return false;
  const dx = x - p[0], dz = z - p[2], c = Math.cos(yaw), s = Math.sin(yaw), lx = (dx * c - dz * s) / scale, lz = (dx * s + dz * c) / scale;       // the opening as the block sees it
  return Math.hypot(Math.max(b[0] - lx, 0, lx - b[3]), Math.max(b[2] - lz, 0, lz - b[5])) * scale < reach;
}

const models = new Map();
export function modelFor(name) {
  if (models.has(name)) return models.get(name);
  let out = null, edit = null, file, def;
  if (/DoorSign/.test(name)) { const s = dmeFor(name); file = s.dme + '.dme'; edit = s.edit; }
  else {
    const adr = ADR.get(name.toLowerCase() + '.adr');
    if (adr) { def = readAdr(join(EX, 'adr', adr)); file = def.model; edit = (model) => dress(model, def); }
    // a length byte in front of the name can look like a letter
    while (file && !DME.has(file.toLowerCase()) && file.length > 8) file = file.slice(1);
  }
  const real = file && DME.get(file.toLowerCase());
  if (real) try {
    const { glb, model } = dmeToGlb(readFileSync(join(EX, 'dme', real)), resolveTex, edit);
    writeFileSync(join(GLB, name + '.glb'), glb);
    out = { glb: MOVING[name] ? `actors/${MOVING[name]}.glb` : 'rooms/' + name + '.glb', bbox: model.bbox, ...(def?.effects.length && { effects: def.effects }) };
  } catch (e) { console.warn('  skip', name, e.message); }
  else console.warn('  no model for', name);
  models.set(name, out);
  return out;
}

// The particle files the rooms use, with texture names spelled as the files are.
export function copyEffect(file) {
  const dir = join(ROOT, 'web/assets/effects'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), readFileSync(join(EX, 'xml', file), 'utf8').replace(/[\w.-]+\.dds/gi, resolveTex));
}

if (process.argv[1] === import.meta.filename) {          // tools/build-duel.mjs only borrows the functions above
// What people.js adds to people: hologram screens with their beams, and the sparks of the broken droids.
for (const n of ['Hologram_Screen_CrystalAttunement', 'Hologram_Screen_DailyHolocron', 'Hologram_Screen_Infiltration', 'HologramBeam_Projector', 'HologramBeam_R2', 'HologramBeam_RabbitDroid_lg', 'Hologram_Projector']) modelFor(n);
for (const f of ['Sparks_DroidPile.xml', 'DroidTorso_Electricity.xml', 'DroidTorso_Diagram.xml', 'DroidTorso_Sparks_loop.xml', 'Sparks.xml', 'Sparks_2.xml', 'Glow_Engine_JediStarfighter.xml', 'Trail_WingTip_blue_loop_JediStarfighter.xml']) copyEffect(f);
buildSignFaces();
const zones = {};
for (const [id, def] of Object.entries(ROOMS)) {
  const { zone, origin, area, sky } = def;
  const mine = (zones[zone] ??= placements(zone)).filter((x) => {
    const { name, p } = x;
if (/^Coruscant_|_Facade$/.test(name))                                // the city and traffic outside the windows
      return OPENING[id] ? cityNear(OPENING[id], x) : VIEW[id] && Math.hypot(p[0] - origin[0], p[2] - origin[2]) < 460;
    const home = Math.hypot(...p.map((v, i) => v - origin[i])) < 0.1;
    return home || (p[0] >= area[0] && p[0] <= area[2] && p[2] >= area[1] && p[2] <= area[3] && Math.abs(p[1] - origin[1]) < 40);
  });
  const pieces = [];
  for (const { name, p, rotation, scale } of mine) {
    const m = modelFor(name);
    for (const e of m?.effects ?? []) copyEffect(e.file);
    const game = PLAY[id]?.find(([x, z]) => Math.hypot(x - p[0], z - p[2]) < 0.1)?.[2];
    if (m) pieces.push({ name, ...m, ...(game && { game }), ...(/^Coruscant_|_Facade$/.test(name) && { far: true }), position: p.map((v, i) => +(v - origin[i]).toFixed(3)), rotation, scale });
  }
  const doors = linkDoors(pieces), lifts = LIFTS[id]?.map((l) => ({ ...l, glb: modelFor(l.name).glb }));
  writeFileSync(join(OUT, id + '.scene.json'), JSON.stringify({ name: id, indoor: true, light: { sky: { ...readSky(sky), ...(!VIEW[id] && id !== 'WarRoom' && { sun: { heading: 0, pitch: 90, color: [0, 0, 0], brightness: 0 } }) }, lamps: lightsIn(def) }, pieces, doors, ...(lifts && { lifts }), ...((w) => w.length && { walls: w })(hiddenWalls(zone, origin, area)), ...(FLYBYS[id] && { flybys: FLYBYS[id].map((f) => flyby(f, origin)) }) }, null, 1));
  console.log(`${id}: ${pieces.length} pieces, doors -> ${doors.map((d) => d.to).join(', ')}`);
}

// The Veranda's own lamps, for its otherwise finished scene.
const lampsV = lightsIn({ zone: 'JediTemple', origin: VERANDA, area: [VERANDA[0] - 60, VERANDA[2] - 60, VERANDA[0] + 60, VERANDA[2] + 60] });
for (const l of lampsV) l.position = [l.position[2], l.position[1], -l.position[0]];
writeFileSync(join(OUT, 'veranda.lamps.json'), JSON.stringify(lampsV));
// and its hidden walls, turned as it is
writeFileSync(join(OUT, 'veranda.walls.json'), JSON.stringify(hiddenWalls('JediTemple', VERANDA, [VERANDA[0] - 70, VERANDA[2] - 70, VERANDA[0] + 70, VERANDA[2] + 70]).map(([x0, z0, x1, z1, bottom, top]) => [z0, -x0, z1, -x1, bottom, top])));
}
