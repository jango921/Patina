// Starfighter (web/src/sf/): everything the missions need, converted from the game's files.
//   web/assets/sf/<id>.json      flight paths, scenery, sky, music and placed effects of one mission
//   web/assets/sf/rails.json     the movement patterns enemies fly around the player (txt/Rails.txt, RELATIVE = 1)
//   web/assets/sf/ships.json     ship and weapon numbers (txt/StarfighterShip*.txt)
//   web/assets/sf/effects.json   the composite effects used: particles, sounds and meshes with their times
//   web/assets/sf/<zone>.glb, <zone>_<a>_<b>.dds   ground of the three missions near a planet's surface
//   web/assets/glb/sf/<model>.glb, web/assets/audio-sf.json, web/art/ui/sourceart/*.png
// node tools/build-sf.mjs [data|ground|models|sounds|pictures|guns ...]     nothing named: all
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { Glb, CT } from './glb.mjs';
import { readAdr, dress } from './adr.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { chunksOf, meshOf, batchesOf, readSky } from './build-td-stages.mjs';
import { MISSIONS } from './sf-missions.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/sf'), MODELS = join(ROOT, 'web/assets/glb/sf'), FX = join(ROOT, 'web/assets/effects');
for (const d of [OUT, MODELS, FX]) mkdirSync(d, { recursive: true });
const lower = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const DME = lower('dme'), DDS = lower('dds'), ADR = lower('adr'), XML = lower('xml');
const parts = process.argv.slice(2), want = (p) => !parts.length || parts.includes(p);
const table = (f) => readFileSync(join(EX, 'txt', f), 'latin1').split(/\r?\n/).filter((l) => l && l[0] !== '#').map((l) => l.split('^'));
const attrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const save = (f, x) => writeFileSync(join(OUT, f), JSON.stringify(x));

// ---- which sky ---- paired by name; the space missions without one of their own used the generic one
const SKY = { SF_Excarga_Evacuation: 'Sky_SF_Generic', SF_Quell: 'Sky_SF_Quell', SF_Ambush: 'Sky_SF_OrdMantell', SF_Mustafar_Ground: 'Sky_SF_Mustafar_Ground', SF_Kamino: 'Sky_SF_Kamino', SF_Christophsis: 'Sky_SF_Christophsis',
  SF_Dorin: 'Sky_SF_Dorin', SF_Felucia_Ground: 'Sky_SF_Felucia_Ground', SF_Felucia_Blockade: 'Sky_SF_Felucia', SF_Austan_Cluster: 'Sky_SF_Generic', SF_Saleucami: 'Sky_SF_Saleucami', SF_Malevolence_F: 'Sky_SF_Naboo', SF_OrtoPlutonia_Ground: 'sky_SF_ortoplutonia_ground' };
function skyOf(zone) {
  const s = readSky(SKY[zone]), t = readFileSync(join(EX, 'xml', XML.get(SKY[zone].toLowerCase() + '.xml')), 'latin1').replace(/<!--[\s\S]*?-->/g, '');
  const meshes = [...t.matchAll(/([\w-]+)\.dme/gi)].map((m) => m[1]), cubes = [...t.matchAll(/([\w-]*skybox[\w-]*\.dds)/gi)].map((m) => m[1]);
  const tag = (n) => new RegExp(`<${n}[ >][\\s\\S]*?</${n}>`).exec(t)?.[0] ?? '', val = (s0, k) => { const m = new RegExp(`\\b${k}="([^"]*)"`).exec(s0); return m ? +m[1] : null; }, own = (s0) => { const f = /File="([^"]*)"/.exec(s0)?.[1]; return f ? DDS.get(f.toLowerCase()) ?? DDS.get(f.toLowerCase().replace(/\.tga$/, '.dds')) ?? null : null; };
  const hor = tag('Horizon'), haze = tag('Fog').replace(/<Range/, '<Used');
  Object.assign(s, { dome: own(tag('Dome')), horizon: { file: own(hor), bottom: val(hor, 'Bottom') ?? 0, top: val(hor, 'Top') ?? 40, opacity: val(hor, 'Opacity') ?? 1 }, ambientMap: (() => { const f = /<Ambient>[\s\S]*?File="([^"]*)"/.exec(t)?.[1]; return f ? readdirSync(join(EX, 'tga')).find((q) => q.toLowerCase() === f.toLowerCase()) : null; })(), fade: /<FadeRange Near="([^"]*)" Far="([^"]*)"/.exec(haze)?.slice(1).map(Number) ?? null });
  return { ...s, meshes, cube: cubes.map((c) => DDS.get(c.toLowerCase())).find(Boolean) ?? null, bloom: +(/<Bloom[^>]*Strength="([^"]*)"/.exec(t)?.[1] ?? 0) };
}

// ---- flight paths ----
const points = new Map(); for (const [id, , x, y, z, roll, v] of table('RailPoints.txt')) { if (!points.has(id)) points.set(id, []); points.get(id).push([x, y, z, roll, v].map(Number)); }
const rails = table('Rails.txt').map(([id, geometry, type, relative, average]) => ({ id: +id, geometry: +geometry, type: +type, relative: +relative, average: +average, points: points.get(id) ?? [] })).filter((r) => r.points.length);
const cameras = table('RailCameras.txt').map((r) => r.map(Number));

// ---- placed things ---- a record is  name.adr 0, a byte, x y z 1, yaw pitch roll 0, size; some names have stray letters in front
function placed(chunks) {
  const out = new Map();
  for (const { data } of chunks) for (const m of data.toString('latin1').matchAll(/([A-Za-z0-9_][A-Za-z0-9_-]+)\.adr\0/g)) {
    let n = m[1]; while (n && !ADR.has(n.toLowerCase() + '.adr')) n = n.slice(1);
    const at = m.index + m[0].length + 1; if (!n || at + 36 > data.length) continue;
    const v = Array.from({ length: 9 }, (_, i) => +data.readFloatLE(at + i * 4).toFixed(3)); if (!v.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6)) continue;
    n = ADR.get(n.toLowerCase() + '.adr').slice(0, -4); out.set(n + v, [n, v[0], v[1], v[2], v[4], v[5], v[6], v[8]]);
  }
  return [...out.values()];
}
const near = (path, x, z) => { let d = 1e9; for (let i = 1; i < path.length; i++) { const [ax, , az] = path[i - 1], [bx, , bz] = path[i], l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))); } return d; };

const effectIds = new Set(), soundIds = new Set(), models = new Set();
// The ones the rules call for: engine, boost, roll, shields, hits, guns of the five ranks, power-ups, explosions, end music (StarfighterShip*.txt, ActorCompositeEffectDefinitions.xml)
export const FX_IDS = [1021, 1991, 1992, 1993, 1994, 1037, 1126, 1123, 1141, 2003, 1143, 1987, 1988, 1957, 1958, 1058, 1061, 1181, 1182, 1936, 1937, 1955, 1956, 1133, 1052, 1119, 1116, 1112, 1273, 1108, 1114, 1118,
  1048, 1050, 1091, 1092, 1093, 1199, 1200, 1257, 1340, 1342, 1405, 1584, 1916, 1264, 1265, 1266, 1267, 1305, 1310, 1329, 1330, 1337, 1338, 1357, 1380, 1402, 1660, 1663, 1664, 1665, 1681, 1685, 1694, 1696, 1962, 1963, 1964, 1965, 1966, 1067, 1094, 1044, 1051, 1284, 1268,
  1341, 1343, 1629, 2041, 2359, 1381, 1740, 1741, 1748, 1032];     // the enemies' engines, guns, hits and ends
FX_IDS.forEach((i) => effectIds.add(i));
const geometry = (rail) => rails.find((r) => r.id === rail).geometry;
const zones = MISSIONS.map((mission) => {
  const { zone, rail } = mission, chunks = chunksOf(zone), g = geometry(rail), path = rails.find((r) => r.id === rail).points;
  const ground = /_Ground$|Quell/.test(zone), scenery = {};
  for (const [n, ...v] of placed(chunks)) { if (/^invis_/i.test(n)) continue; if (/_Ground$/.test(zone) && near(path, v[0], v[2]) > 900) continue; (scenery[n] ??= []).push(v); models.add(n); }
  const areas = [], xml = readFileSync(join(EX, 'xml', XML.get(zone.toLowerCase() + 'areas.xml')), 'latin1'); let music = null;
  for (const [, head, body] of xml.matchAll(/<AreaDefinition ([^>]*)>([\s\S]*?)<\/AreaDefinition>/g)) {
    const a = attrs(head);
    for (const [, p] of body.matchAll(/<Property ([^>]*)\/>/g)) {
      const q = attrs(p), n = (k) => +(q[k] ?? 0);
      if (/^Music/.test(q.type)) { music ??= +q.SoundDefinitionId; continue; }
      if (!q.CompositeEffectDefId) continue; effectIds.add(+q.CompositeEffectDefId);
      areas.push({ name: a.name, fx: +q.CompositeEffectDefId, at: [+a.x1 + n('effectLocOffsetX'), +a.y1 + n('effectLocOffsetY'), +a.z1 + n('effectLocOffsetZ')], turn: [n('effectRotationH'), n('effectRotationP'), n('effectRotationR')], scale: q.effectScale ? n('effectScale') : 1, seen: +a.radius || 2000,
        ...(q.type === 'RandomEffect' && { every: [n('MinFrequency'), n('MaxFrequency')], spread: [n('MinDistance'), n('MaxDistance')], ahead: n('OnlyPlaceInFrontOfCamera') }) });
    }
  }
  if (music) soundIds.add(music);
  return { mission, chunks, ground, path, out: { id: mission.id, zone, rail, music, sky: skyOf(zone), scenery, areas, rails: Object.fromEntries(rails.filter((r) => r.geometry === g && (Math.min(...r.points.map((p) => near(path, p[0], p[2]))) < 6000 || r.id === rail)).map((r) => [r.id, { average: r.average, points: r.points }])),
    cameras: cameras.filter((c) => c[1] === g) } };
});

// ---- composite effects ----
const defs = (f) => new Map([...readFileSync(join(EX, 'xml', f), 'latin1').matchAll(/<EffectDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/EffectDefinition>)/g)].map(([, head, body = '']) => { const a = attrs(head); return [+a.id, { ...a, body }]; }));
const composite = defs('ActorCompositeEffectDefinitions.xml'), particle = defs('ActorParticleEmitterDefinitions.xml'), mesh = defs('ActorMeshEmitterDefinitions.xml'), light = defs('ActorLightEmitterDefinitions.xml');
// What each ship in the game is; most ships carry their own engine glow in their .adr
export const SHIPS = ['Ship_JediStarfighter', 'Ship_JediStarfighter_NPC', 'Ship_VultureDroid', 'Ship_HyenaBomber', 'Ship_TriFighter', 'Ship_Belbullab', 'Ship_Dooku', 'Ship_YWing_NPC', 'Ship_TorrentV19', 'Ship_LAATGunship', 'Ship_CISFrigate01', 'Ship_CISFrigate01wGuns', 'Ship_CISFrigate01Destroyed', 'Ship_RepublicDestroyer', 'Ship_RepublicDestroyerDestroyed',
  'Ship_RecusantDestroyer', 'Ship_Malevolence', 'Ship_MedicalStation', 'BonusRing_01', ...[1, 2, 3, 4, 5].flatMap((r) => [`BlasterTracer_Pill_SF_Green_R${r}`, `MissileCone_SF_R${r}`]), ...['Big2_Vulture', 'Big2_Belbullab', 'Big2_FrigateTurret', 'Big2_RecusantTurret', 'Huge_FrigateCannon', 'BC_AAT', 'BC_Red_SpiderDroid', 'BattleDroid'].map((k) => 'BlasterTracer_Pill_' + k), 'Ship_SuperBattleDroid', 'Ship_Droid', 'Ship_MTT', 'Ship_AAT', 'Char_HomingSpiderDroid', 'Ship_STAPBattleDroid', 'Ship_HailfireDroidTank', 'Mount_STAP', 'Ship_HyenaBomberWalker', 'Ship_AcclamatorOpenBay', 'Ship_VultureDroid', 'BlasterTracer_Pill_Big2_LAAT'];
// the paint jobs of the droid fighters, by their names in the .adr: Ship_VultureDroid@GreenGraphic
const SKINS = ['Ship_VultureDroid', 'Ship_HyenaBomber', 'Ship_TriFighter'].flatMap((s) => ['YellowGraphic', 'BlueGraphic', 'GreenGraphic', 'RedGraphic'].map((k) => s + '@' + k));
const adrOf = (n) => readAdr(join(EX, 'adr', ADR.get(n.toLowerCase() + '.adr')));
const modelOf = (def) => { let f = def.model; while (f && !DME.has(f.toLowerCase()) && f.length > 8) f = f.slice(1); return DME.get((f ?? '').toLowerCase()); };
const more = [...ADR.values()].map((f) => f.slice(0, -4)).filter((n) => /^(Ship_CISFrigate|Ship_Recusant|Ship_Malevolence|SF_CIS|SF_|MissileCone_SF|BlasterTracer_Pill_SF)/i.test(n) && !/bbe|Placeholder|Trophy/i.test(n));
for (const n of [...SHIPS, ...more]) if (ADR.has(n.toLowerCase() + '.adr')) models.add(ADR.get(n.toLowerCase() + '.adr').slice(0, -4));

const files = new Set(), effects = {};
const useFile = (f) => { const r = XML.get((f ?? '').toLowerCase()); if (r) files.add(r); return r ?? null; };
for (const id of effectIds) {
  const c = composite.get(id); if (!c) { console.warn('no composite effect', id); continue; }
  const list = [];
  for (const [, head, body] of c.body.matchAll(/<Effect ([^>]*)>([\s\S]*?)<\/Effect>/g)) {
    const a = attrs(head), times = [...body.matchAll(/<Trigger ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((t) => [+t.time, +t.eventSlot]), eid = +a.effectId, n = (d, k, or = 0) => (d[k] === undefined ? or : +d[k]);
    if (a.effectType === 'PARTICLE') { const d = particle.get(eid), f = d && useFile(d.definitionName); if (f) list.push({ kind: 'particle', times, file: f, bone: d.boneName, scale: n(d, 'scale', 1), at: [n(d, 'offsetX'), n(d, 'offsetY'), n(d, 'offsetZ')], turn: [n(d, 'heading'), n(d, 'pitch'), n(d, 'roll')], world: d.worldOrientation === 'true' }); }
    else if (a.effectType === 'SOUND') { soundIds.add(eid); list.push({ kind: 'sound', times, id: eid }); }
    else if (a.effectType === 'MESH') { const d = mesh.get(eid), n0 = d?.actorDefinition?.replace(/\.adr$/i, ''); if (d && n0 && ADR.has(n0.toLowerCase() + '.adr')) { models.add(n0); list.push({ kind: 'mesh', times, model: n0, scale: n(d, 'scale', 1), at: [n(d, 'offsetX'), n(d, 'offsetY'), n(d, 'offsetZ')], duration: n(d, 'duration') }); } }
    else if (a.effectType === 'LIGHT') { const d = light.get(eid); if (d) list.push({ kind: 'light', times, color: d.color.split(' ').map(Number), power: n(d, 'intensity', 1), far: n(d, 'falloff', 8), duration: n(d, 'duration') }); }
  }
  effects[id] = { name: c.name, list };
}

if (want('data')) {
  save('rails.json', Object.fromEntries(rails.filter((r) => r.relative === 1).map((r) => [r.id, r.points])));
  const num = (x) => (Number.isFinite(+x) ? +x : x);
  save('ships.json', { configs: table('StarfighterShipConfigs.txt').map((r) => r.map(num)), damage: table('StarfighterShipDamageLevels.txt').map((r) => r.map(num)), ranks: table('StarfighterShipRankConfigs.txt').map((r) => r.map(num)) });
  save('effects.json', effects);
  for (const z of zones) { save(z.mission.id + '.json', z.out); console.log(z.mission.id, `${Object.keys(z.out.rails).length} paths, ${Object.values(z.out.scenery).flat().length} pieces of ${Object.keys(z.out.scenery).length} models, ${z.out.areas.length} placed effects, music ${z.out.music}, sky ${z.out.sky.name} [${z.out.sky.meshes}] ${z.out.sky.cube ?? 'no cube'}`); }
  save('missions.json', MISSIONS.map(({ t0, ...x }) => ({ ...x, t0, lines: x.lines.map(([t, ...r]) => [+(t - t0).toFixed(1), ...r]), end: x.end && [+(x.end[0] - t0).toFixed(1), ...x.end.slice(1)], boss: x.boss && { ...x.boss, from: x.boss.from - t0 } })));
  for (const n of models) { const a = ADR.get(n.toLowerCase() + '.adr'); if (a) for (const e of readAdr(join(EX, 'adr', a)).effects) useFile(e.file); }
  for (const f of files) writeFileSync(join(FX, f), readFileSync(join(EX, 'xml', f), 'utf8').replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^[ \t]*[-=*]{3,}.*$/gm, ''));
  console.log(`${Object.keys(effects).length} composite effects, ${files.size} particle files`);
}

// ---- ground ---- as in build-td-stages.mjs; the size of a tile is taken from the ground itself
if (want('ground')) for (const { mission: { zone }, chunks, ground, path } of zones) {
  if (!ground) continue;
  const glb = new Glb(), nodes = [], list = []; let faces = 0;
  for (const c of chunks) { const m = meshOf(c.data), b = m && batchesOf(c.data, m); if (b) list.push({ ...c, m, batches: b }); }
  const span = ({ data, m }, k) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < m.nv; i++) { const v = data.readFloatLE(m.vertex + i * 32 + k * 4); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
  const side = Math.round(Math.max(...list.slice(0, 12).map((c) => { const [a, b] = span(c, 0); return b - a; }))), tile = side / 4;
  for (const { a, b, data, m, batches } of list) {
    const x0 = b * tile, z0 = a * tile; if (near(path, x0 + side / 2, z0 + side / 2) > side * 0.71 + (/Quell/.test(zone) ? 9000 : 900)) continue;
    const pos = new Float32Array(m.nv * 3), nor = new Float32Array(m.nv * 3), uv = new Float32Array(m.nv * 2), idx = new Uint32Array(m.ni), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < m.nv; i++) {
      const p = m.vertex + i * 32;
      for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k] = data.readFloatLE(p + k * 4); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); nor[i * 3 + k] = data[p + 12 + k] / 127.5 - 1; }
      uv[i * 2] = (pos[i * 3 + 2] - z0) / side; uv[i * 2 + 1] = 1 - (pos[i * 3] - x0) / side;
    }
    if (Math.abs(lo[0] - x0) > 1 || Math.abs(lo[2] - z0) > 1) console.warn('  ground of', zone, a, b, 'is not where its name says', lo, x0, z0);
    for (const [first, n, base] of batches) for (let i = first; i < first + n; i++) idx[i - i % 3 + 2 - i % 3] = data.readUInt16LE(m.index + i * 2) + base;
    const file = `${zone}_${a}_${b}`; writeFileSync(join(OUT, file + '.dds'), inflateSync(readFileSync(join(EX, 'gck2', file + '.gck2')).subarray(20)));
    nodes.push(glb.node({ name: file, mesh: glb.mesh({ primitives: [{ indices: glb.accessor(idx, 'SCALAR', CT.UINT, {}, 34963), material: glb.material({ name: file }),
      attributes: { POSITION: glb.accessor(pos, 'VEC3', CT.FLOAT, { min: lo, max: hi }, 34962), NORMAL: glb.accessor(nor, 'VEC3', CT.FLOAT, {}, 34962), TEXCOORD_0: glb.accessor(uv, 'VEC2', CT.FLOAT, {}, 34962) } }] }) }));
    faces += m.ni / 3;
  }
  glb.json.scenes[0].nodes = nodes; writeFileSync(join(OUT, zone + '.glb'), glb.build()); console.log(`${zone}: ${nodes.length} pieces of ground of ${side} m, ${faces} triangles`);
}

if (want('models')) {
  const info = {}; let bad = 0;
  for (const n of [...models, ...SKINS, ...new Set(zones.flatMap((z) => z.out.sky.meshes))]) try {
    const [base, look] = n.split('@'), isAdr = ADR.has(base.toLowerCase() + '.adr'), def = isAdr ? adrOf(base) : { model: n + '.dme', swaps: {}, effects: [] }, file = modelOf(def); if (!file) throw new Error('no mesh ' + def.model);
    const { glb, model } = dmeToGlb(readFileSync(join(EX, 'dme', file)), (t) => DDS.get(t.toLowerCase()) || t, (m) => dress(m, def, look));
    writeFileSync(join(MODELS, n + '.glb'), glb); info[n] = { box: model.bbox.map((v) => +v.toFixed(2)), fx: def.effects.map((e) => ({ ...e, file: XML.get(e.file.toLowerCase()) })).filter((e) => e.file) };
  } catch (e) { bad++; console.warn('no model for', n, '-', e.message); }
  save('models.json', info); console.log(`${Object.keys(info).length} models${bad ? `, ${bad} not made` : ''}`);
}

if (want('sounds')) {
  const FILES = new Map(['mp3', 'ogg', 'wav'].flatMap((d) => (existsSync(join(EX, d)) ? readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`]) : []))), real = (f) => FILES.get(f.toLowerCase()) ?? FILES.get(f.toLowerCase().replace(/\.(mp3|ogg)$/, '_en_us.$1')) ?? null;
  const table = defs('ActorSoundEmitterDefinitions.xml'), sounds = {}; [3161, 3217].forEach((i) => soundIds.add(i));
  for (const [id, a] of table) {
    if (!soundIds.has(id)) continue; const n = (k, or) => (a[k] === undefined ? or : +a[k]);
    sounds[id] = { name: a.name, files: [...a.body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((f) => [real(f.fileName), +f.weight]).filter(([f]) => f), volume: n('volume', 1), volumeRange: n('volumeOffset', 0), rate: n('rateMultiplier', 1), rateRange: n('rateMultiplierOffset', 0), loop: a.loopCount === '0', near: 1, far: 100, fadeIn: n('fadeTime', 0) / 1000, fadeOut: n('fadeOutTime', 0) / 1000, flat: true };
  }
  for (const { narrator, lines, end } of MISSIONS) for (const v of [narrator, ...lines.map((l) => l[3]), end?.[3]]) { if (!v) continue; const f = real(v + '.mp3'); if (!f) { console.warn('no voice', v); continue; } sounds[v] = { name: v, files: [[f, 1]], volume: 1, volumeRange: 0, rate: 1, rateRange: 0, loop: false, near: 1, far: 100, fadeIn: 0, fadeOut: 0, flat: true }; }
  writeFileSync(join(ROOT, 'web/assets/audio-sf.json'), JSON.stringify(sounds)); const none = [...soundIds].filter((i) => !sounds[i]?.files.length); console.log(`${Object.keys(sounds).length} sounds${none.length ? ', nothing for ' + none : ''}`);
}

if (want('pictures')) {
  const image = new Map(readFileSync(join(EX, 'txt/Images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^'))); let n = 0;
  for (const id of [103, 1251, 1387, 662, 2861, 2862, 2863, ...MISSIONS.map((m) => m.icon)]) { const f = image.get(String(id)), r = DDS.get(f?.toLowerCase()); if (!r) { console.warn('no picture', id, f); continue; } execFileSync('magick', [join(EX, 'dds', r) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); n++; }
  for (let i = 0; i < 6; i++) execFileSync('magick', [join(EX, 'dds/skybox_starfighter.dds') + `[${i}]`, '-quality', '92', join(OUT, `stars_${i}.jpg`)]);          // the star sky, a plain 24-bit cube no loader reads
  console.log(n, 'pictures');
}
if (want('data') || want('guns')) (await import('./sf-guns.mjs')).placeGuns();
