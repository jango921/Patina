// Speeder Bike Racing (web/src/sr/): everything the six tracks need, converted from the game's files.
//   web/assets/sr/<track>.scene.json      scenery, skies, ambience and placed effects of one track
//   web/assets/sr/<track>.glb, <zone>_<a>_<b>.dds   the ground
//   web/assets/sr/<track>.walls.bin       what the bikes run on and into: the game's own collision (.cdt), see walls()
//   web/assets/glb/housing/*.glb          scenery (shared with the houses)
//   web/assets/glb/sr/<bike>.glb          the four bikes with their movements; Male_A..D.glb, Female_A..D.glb: those of who sits on them
//   web/assets/sr/race.json               bikes and their names, stages, effects by number; web/assets/audio-sr.json: the sounds
// node tools/build-sr.mjs [tracks | bikes | data | sounds | pictures ...]     nothing named: all
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compose } from './mat4.mjs';
import { Glb } from './glb.mjs';
import { chunksOf, groundChunk } from './build-td-stages.mjs';
import { Walls, SNOW } from '../web/src/sr/walls.js';
import { lineOf } from './sr-line.mjs';
import { BIKES, ROUTES, STAGES, TRACKS } from './sr-tracks.mjs';
import { execFileSync } from 'node:child_process';
import { readSounds } from './adr-sounds.mjs';
import { loadGR2 } from './gr2.mjs';
import { buildClips } from './anim.mjs';
import { copyEffect } from './build-rooms.mjs';
import { trimPictures } from './build-pictures.mjs';

const wanted = process.argv.splice(2);                     // taken away before build-housing.mjs looks at them
const { modelFor, placed, sky, layersOf, detailOf } = await import('./build-housing.mjs');
const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/sr'); mkdirSync(OUT, { recursive: true });
const want = (p) => !wanted.length || wanted.includes(p), fix = (v) => +v.toFixed(3);
const attrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const lower = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f])), CDT = lower('cdt'), XML = lower('xml');

// ---- collision ---- a .cdt is "CDTA", version, what it is made of, 1, 0, then the corners (count, x y z each) and the triangles (count, three numbers each); a search tree follows, which is not needed here
export function readCdt(file) {
  const b = readFileSync(file); if (b.toString('latin1', 0, 4) !== 'CDTA') throw new Error('not a collision file: ' + file);
  const n = b.readUInt32LE(20), at = 24 + n * 12, m = b.readUInt32LE(at), pos = new Float32Array(n * 3), idx = new Uint16Array(m * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = b.readFloatLE(24 + i * 4); for (let i = 0; i < m * 3; i++) idx[i] = b.readUInt16LE(at + 4 + i * 2);
  return { kind: b.readUInt32LE(8), pos, idx };
}
// All of a track in world metres: number of parts, corners, triangles; for each part its kind, first triangle, count; the corners; the triangles.
function walls(things, land = null) {
  const parts = [], pos = [], idx = []; let none = 0;
  for (const t of things) {
    const adr = join(EX, 'adr', t.name + '.adr'), f = /([A-Za-z0-9_-]+\.cdt)/i.exec(readFileSync(adr, 'latin1'))?.[1]; if (!f) continue; let name = f.toLowerCase(); while (!CDT.has(name) && name.length > 8) name = name.slice(1);
    if (!CDT.has(name)) { none++; continue; }
    const c = readCdt(join(EX, 'cdt', CDT.get(name))), [x, y, z] = t.rotation, h = [x / 2, y / 2, z / 2], [cx, cy, cz] = h.map(Math.cos), [sx, sy, sz] = h.map(Math.sin);
    const q = [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz], m = compose(t.position, q, [t.scale, t.scale, t.scale]), base = pos.length / 3;      // turned in the order Y X Z, as the scenery is
    for (let i = 0; i < c.pos.length; i += 3) { const [a, b, d] = c.pos.subarray(i, i + 3); for (let k = 0; k < 3; k++) pos.push(m[k] * a + m[4 + k] * b + m[8 + k] * d + m[12 + k]); }
    parts.push({ name: t.name, kind: c.kind, first: idx.length / 3, count: c.idx.length / 3 }); for (const i of c.idx) idx.push(i + base);
  }
  if (land) {                                             // on Orto Plutonia they ride on the ground itself: as much of it as lies near the checkpoints
    const near = []; for (const p of parts) if (p.kind === 5) for (let i = p.first * 3; i < (p.first + p.count) * 3; i++) near.push(pos[idx[i] * 3], pos[idx[i] * 3 + 2]);
    const first = idx.length / 3, base = pos.length / 3, seen = new Map(), P = land.pos, close = (x, z) => { for (let i = 0; i < near.length; i += 2) if ((near[i] - x) ** 2 + (near[i + 1] - z) ** 2 < 150 * 150) return true; return false; };
    for (let t = 0; t < land.idx.length; t += 3) { const q = [0, 1, 2].map((k) => land.idx[t + k]), xs = q.map((i) => P[i * 3]), zs = q.map((i) => P[i * 3 + 2]); if (!close((xs[0] + xs[1] + xs[2]) / 3, (zs[0] + zs[1] + zs[2]) / 3)) continue; for (const i of q) { if (!seen.has(i)) { seen.set(i, base + seen.size); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } idx.push(seen.get(i)); } }
    parts.push({ name: 'the ground', kind: SNOW, first, count: idx.length / 3 - first });
  }
  const head = new Uint32Array([parts.length, pos.length / 3, idx.length / 3, ...parts.flatMap((p) => [p.kind, p.first, p.count])]);
  return { bytes: Buffer.concat([head, new Float32Array(pos), new Uint32Array(idx)].map((a) => Buffer.from(a.buffer))), parts, none };
}

// The triangles of the ground as it was just written
function landOf(glb) {
  const b = glb.build(), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), pos = [], idx = []; const view = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView]; return [bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count]; };
  for (const m of j.meshes) { const q = m.primitives[0], [p0, pn] = view(q.attributes.POSITION), [i0, n0] = view(q.indices), base = pos.length / 3, P = new Float32Array(bin.buffer.slice(p0, p0 + pn * 12)), I = new Uint32Array(bin.buffer.slice(i0, i0 + n0 * 4)); for (const v of P) pos.push(v); for (const v of I) idx.push(v + base); }
  return { pos, idx };
}
function track(def) {
  const chunks = chunksOf(def.zone), glb = new Glb(), nodes = [], layers = layersOf(def.zone), side = 256;
  for (const c of chunks) { const made = groundChunk(glb, def.zone, c, side, c.b * 64, c.a * 64, OUT, (f) => ({ name: f, doubleSided: true, extras: { dds: `./assets/sr/${f}.dds`, detail: detailOf(c.data, layers) } })); if (made) nodes.push(made.node); }
  glb.json.scenes[0].nodes = nodes; writeFileSync(join(OUT, def.id + '.glb'), glb.build());
  const things = placed(chunks).filter((t) => !/^invis_/i.test(t.name)), w = walls(things, /^Orto/.test(def.id) ? landOf(glb) : null), pieces = nodes.length ? [{ name: 'Ground', glb: `../sr/${def.id}.glb`, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }] : []; let none = 0;
  writeFileSync(join(OUT, def.id + '.walls.bin'), w.bytes);
  for (const x of things) { if (/Collision|_Blockers_/.test(x.name)) continue; const m = modelFor(x.name); if (!m) { none++; continue; } pieces.push({ name: x.name, glb: m.glb, position: x.position, rotation: x.rotation, scale: x.scale, ...(m.effects.length && { effects: m.effects }) }); }
  // areas: the sound of the place, its echo, and effects that stand there
  const areas = [], xml = readFileSync(join(EX, 'xml', XML.get(def.zone.toLowerCase() + 'areas.xml')), 'latin1');
  for (const [, head, body = ''] of xml.matchAll(/<AreaDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/AreaDefinition>)/g)) {
    const a = attrs(head), n = (q, k) => +(q[k] ?? 0), list = [...body.matchAll(/<Property ([^>]*)\/>/g)].map((m) => attrs(m[1]));
    const at = a.shape === 'box' ? { box: ['x1', 'y1', 'z1', 'x2', 'y2', 'z2'].map((k) => +a[k]) } : { ball: [+a.x1, +a.y1, +a.z1, +a.radius] }, sound = list.find((q) => /^Sound/.test(q.type)), room = list.find((q) => q.type === 'RoomType');
    areas.push({ id: +a.id, ...(a.parentAreaId && { parent: +a.parentAreaId }), ...at, ...(sound && { sound: +sound.SoundDefinitionId }), ...(room && { room: +room.RoomTypeId }),
      ...(list.some((q) => q.CompositeEffectDefId) && { effects: list.filter((q) => q.CompositeEffectDefId).map((q) => ({ fx: +q.CompositeEffectDefId, at: [n(q, 'effectLocOffsetX'), n(q, 'effectLocOffsetY'), n(q, 'effectLocOffsetZ')].map((v, i) => fix(v + +a[['x1', 'y1', 'z1'][i]])), turn: [n(q, 'effectRotationH'), n(q, 'effectRotationP'), n(q, 'effectRotationR')], scale: q.effectScale ? n(q, 'effectScale') : 1, ...(q.type === 'RandomEffect' && { every: [n(q, 'MinFrequency'), n(q, 'MaxFrequency')], spread: [n(q, 'MinDistance'), n(q, 'MaxDistance')] }) })) }) });
  }
  const skies = Object.fromEntries(Object.entries(def.skies).map(([k, name]) => [k, sky(name)]));
  const solid = new Walls(w.bytes.buffer.slice(w.bytes.byteOffset, w.bytes.byteOffset + w.bytes.length)), line = lineOf(solid, ROUTES[def.id].main);
  writeFileSync(join(OUT, def.id + '.scene.json'), JSON.stringify({ id: def.id, map: def.map, music: def.music, pieces, skies, areas, line, gates: ROUTES[def.id].main }));
  const acc = glb.json.accessors ?? [], tris = acc.filter((a) => a.type === 'SCALAR').reduce((n, a) => n + a.count / 3, 0), ys = acc.filter((a) => a.min).flatMap((a) => [a.min[1], a.max[1]]);
  console.log(`${def.id}: ground of ${nodes.length} chunks, ${tris} triangles, ${Math.min(...ys).toFixed(1)} to ${Math.max(...ys).toFixed(1)} m high; ${pieces.length} pieces${none ? `, ${none} without a model` : ''}, ${w.parts.length} solid of ${w.parts.reduce((s, p) => s + p.count, 0)} triangles${w.none ? `, ${w.none} without their collision` : ''}, ${areas.length} areas`);
  console.log('   ' + w.parts.map((p) => `${p.name}(${p.kind})`).join(' '));
}
if (want('tracks')) for (const def of TRACKS) track(def);

// ---- bikes ---- what each movement is called is in the .adr files, those of the riders in the ones of the two bodies
const GLB = join(ROOT, 'web/assets/glb/sr'); mkdirSync(GLB, { recursive: true });
const GR2 = lower('gr2'), DDS = lower('dds'), KINDS = 'ABCD', quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };
const LOOPS = /(idle|stand|turn|left$|right$|podium)/i, ONCE = /impact|boost/i;
const moves = (adr, letter) => Object.fromEntries(Object.entries(readSounds(join(EX, 'adr', adr + '.adr')).files).map(([slot, f]) => [new RegExp(`^spd_speeder${letter}_(\\w+)$`, 'i').exec(slot)?.[1] ?? (slot === 'loc_stand' && /^speeder_/i.test(adr) ? 'stand' : null), GR2.get(f + '.gr2')]).filter(([k, f]) => k && f));
if (want('bikes')) for (const [i, b] of BIKES.entries()) {
  const letter = KINDS[i], { build } = await import('./build-actors.mjs'), clips = moves(b.adr, letter), take = (c) => Object.fromEntries(Object.entries(c).map(([k, f]) => [k, { gr2: f.slice(0, -4), loop: LOOPS.test(k) && !ONCE.test(k) }]));
  for (const [look, tex] of b.looks.entries()) build(look ? `${b.adr}_${look}` : b.adr, [[look ? [b.adr, DDS.get(tex.toLowerCase())] : b.adr], look ? { idle: clips.stand.slice(0, -4) } : { idle: clips.stand.slice(0, -4), ...Object.fromEntries(Object.entries(clips).map(([k, f]) => [k, f.slice(0, -4)])) }], GLB);
  for (const [sex, body] of [['Male', 'Char_HumanMaleBody'], ['Female', 'Char_HumanFemaleBody']]) {
    const c = moves(body, letter), bones = loadGR2(join(EX, 'gr2', c.idle1)).root.Skeletons[0].Bones, glb = new Glb(), names = bones.map((x) => x.Name.replace(/^.*\|/, '')), node = bones.map((x, k) => glb.node({ name: names[k], translation: x.Transform.position.map(Number), rotation: x.Transform.orientation.map(Number) }));
    bones.forEach((x, k) => { if (x.ParentIndex >= 0) (glb.json.nodes[node[x.ParentIndex]].children ||= []).push(node[k]); }); glb.json.scenes[0].nodes = node.filter((_, k) => bones[k].ParentIndex < 0);
    quiet(() => buildClips(glb, take(c), join(EX, 'gr2'), names, node, { fps: 30, short: true })); const out = glb.build(); writeFileSync(join(GLB, `${sex}_${letter}.glb`), out); console.log(`${sex} on ${b.adr}: ${Object.keys(c).length} movements, ${out.length >> 10} KB`);
  }
}

// ---- texts, effects ---- by the numbers of the game's own tables
const TEXT = JSON.parse(readFileSync(join(ROOT, 'client_original/decoded/texts.json'))).ids, raw = (f) => readFileSync(join(EX, 'xml', f), 'latin1').replace(/<!--[\s\S]*?-->/g, '');
const defs = (f) => new Map([...raw(f).matchAll(/<EffectDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/EffectDefinition>)/g)].map(([, head, body = '']) => { const a = attrs(head); return [+a.id, { ...a, body }]; }));
const sounds = defs('ActorSoundEmitterDefinitions.xml'), N = (d, k, or = 0) => (d[k] === undefined ? or : +d[k]);
// 1237, 1749-1751: the ring of each step of boost; 1205, 1287: the trail of a boost and of the last step; 1889: slowed down; 1292, 1293: what the bike throws up; 1233, 1306, 1307: knocks on metal, snow, ice
const EFFECTS = [1205, 1287, 1237, 1749, 1750, 1751, 1301, 1327, 1889, 1290, 1291, 1513, 1292, 1293, 1446, 1453, 1233, 1306, 1307];
const heardBy = (b) => { const own = (w) => [...sounds].find(([, d]) => d.name === `MG_SB_VEH_${b.sound}_${w}`)?.[0]; return { engine: own('Engine_LP'), boost: own('Boost_LP'), on: ['Boost_On', 'Boost_On_02', 'Boost_On_03', 'Boost_On_04'].map(own), off: ['Boost_Off', 'Boost_Off_02', 'Boost_Off_03', 'Boost_Off_04'].map(own), end: own('Engine_ShutDown') }; };
if (want('data')) {
  const composite = defs('ActorCompositeEffectDefinitions.xml'), particle = defs('ActorParticleEmitterDefinitions.xml'), light = defs('ActorLightEmitterDefinitions.xml'), placedOnes = TRACKS.flatMap((t) => JSON.parse(readFileSync(join(OUT, t.id + '.scene.json'))).areas.flatMap((a) => (a.effects ?? []).map((e) => e.fx))), effects = {};
  for (const id of new Set([...EFFECTS, ...placedOnes])) {
    const c = composite.get(id); if (!c) { console.warn('no effect', id); continue; }
    effects[id] = [...c.body.matchAll(/<Effect ([^>]*)>([\s\S]*?)<\/Effect>/g)].flatMap(([, head, body]) => {
      const a = attrs(head), [t = 0, to] = [...body.matchAll(/time="([^"]*)"/g)].map((m) => +m[1]), when = { ...(t && { t }), ...(to !== undefined && { to }) };
      if (a.effectType === 'PARTICLE') { const d = particle.get(+a.effectId), f = d && XML.get(d.definitionName.toLowerCase()); if (!f) { console.warn('no particles', a.effectId); return []; } copyEffect(f); return [{ ...when, file: f, at: [N(d, 'offsetX'), N(d, 'offsetY'), N(d, 'offsetZ')], turn: [N(d, 'heading'), N(d, 'pitch'), N(d, 'roll')], scale: N(d, 'scale', 1), ...(d.boneName && { bone: d.boneName }), once: /<ParticleEntity[^>]*Continuous="false"/i.test(raw(f)) }]; }
      if (a.effectType === 'LIGHT') { const d = light.get(+a.effectId); return d ? [{ ...when, light: { at: [N(d, 'offsetX'), N(d, 'offsetY'), N(d, 'offsetZ')], color: d.color.split(' ').slice(0, 3).map(Number), power: N(d, 'intensity', 1), far: N(d, 'falloff', 10) } }] : []; }
      return a.effectType === 'SOUND' ? [{ ...when, sound: +a.effectId }] : [];
    });
  }
  const bikes = BIKES.flatMap((b, k) => b.looks.map((_, look) => ({ name: TEXT[b.names[look]], glb: look ? `sr/${b.adr}_${look}.glb` : `sr/${b.adr}.glb`, kind: KINDS[k], clips: `sr/${b.adr}.glb`, sounds: heardBy(b) })));
  const film = JSON.parse(readFileSync(new URL('./sr-films.json', import.meta.url))), local = new URL('./local/sr-names.json', import.meta.url), names = existsSync(local) ? JSON.parse(readFileSync(local)) : {};          // without the file the others are called Racer 1 to 7
  const stages = STAGES.map((s) => ({ ...s, title: TEXT[s.title], text: TEXT[s.text], names: names[s.id.replace(/\d/, '')] ?? [], race: raceOf(film[s.id]) })), challenges = [[33904, 33906, 'overdrive', 3024], [33905, 33907, 'dampened', 3025]].map(([name, text, kind, say]) => ({ name: TEXT[name], text: TEXT[text], kind, say }));
  for (const f of ['boost_pad_bbe', 'boost_pad_sphere_01_bbe', 'boost_pad_sphere_02_bbe', 'boost_pad_sphere_reverse_bbe']) modelFor(f);
  writeFileSync(join(OUT, 'race.json'), JSON.stringify({ title: TEXT[6368], bikes, stages, challenges, effects })); console.log(`${bikes.length} bikes, ${Object.keys(effects).length} effects`);
}
// what the films told about a track (tools/sr-films.json), in the form src/sr/race.js reads
function raceOf(f) { const pad = ([x, y, z, slow]) => ({ p: [x, y, z], slow: !!slow }); return { finish: f.finish, start: f.start, grid: f.grid, lane: f.lane, times: f.times, pads: f.pads.map(pad), more: f.overdrive ? { overdrive: f.overdrive.map(pad) } : {}, shots: f.shots ?? [] }; }
if (want('sounds')) {
  const FILES = new Map(['mp3', 'ogg', 'wav'].flatMap((d) => (existsSync(join(EX, d)) ? readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`]) : []))), real = (f) => FILES.get(f.toLowerCase()) ?? FILES.get(f.toLowerCase().replace(/\.(mp3|ogg)$/, '_en_us.$1')) ?? null, out = {}, areas = TRACKS.flatMap((t) => JSON.parse(readFileSync(join(OUT, t.id + '.scene.json'))).areas), wantedOnes = new Set([1175, 1176, 1177, 2132, 2133, 2287, 1507, 1508, 3024, 3025, 1849, 1394, 1395, 1396, 1397, 1398, 1399, 1400, ...TRACKS.map((t) => t.music), ...areas.map((a) => a.sound).filter(Boolean), ...BIKES.flatMap((b) => Object.values(heardBy(b)).flat())]);
  for (const list of Object.values(JSON.parse(readFileSync(join(OUT, 'race.json'))).effects)) for (const e of list) if (e.sound) wantedOnes.add(e.sound);
  for (const [id, a] of sounds) if (wantedOnes.has(id)) out[id] = { name: a.name, files: [...a.body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((f) => [real(f.fileName), +f.weight]).filter(([f]) => f), volume: N(a, 'volume', 1), volumeRange: N(a, 'volumeOffset'), rate: N(a, 'rateMultiplier', 1), rateRange: N(a, 'rateMultiplierOffset'), loop: a.loopCount === '0', near: N(a, 'attenuationDistance', 1), far: N(a, 'clipDistance', 100), fadeIn: N(a, 'fadeTime') / 1000, fadeOut: N(a, 'fadeOutTime') / 1000, flat: true };
  writeFileSync(join(ROOT, 'web/assets/audio-sr.json'), JSON.stringify(out)); const none = [...wantedOnes].filter((i) => !out[i]?.files.length); console.log(`${Object.keys(out).length} sounds${none.length ? ', nothing for ' + none : ''}`);
}
if (want('pictures')) {
  const image = new Map(readFileSync(join(EX, 'txt/Images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^'))); let n = 0;
  for (const id of new Set([370, 371, 1250, 1386, ...STAGES.flatMap((s) => [s.tile, s.icon])])) { const f = image.get(String(id)), r = DDS.get(f?.toLowerCase()); if (!r) { console.warn('no picture', id, f); continue; } execFileSync('magick', [join(EX, 'dds', r) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); n++; }
  console.log(n, 'pictures'); trimPictures();
}
