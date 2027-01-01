// Lightsaber Duel: everything src/duel/ needs, out of the game's own files. node tools/build-duel.mjs [data] [clips] [actors] [cameras] [arenas] [sounds] [pictures]
//   web/assets/duel/duel.json            stages, opponents, which animation is which, cameras, effects and sounds with their times
//   web/assets/glb/duel/<set>.glb        the fighters' animations, one file for each gender and way of holding a lightsaber
//   web/assets/glb/duel/<Master>.glb     the opponents, with the animations nobody else has; cameras.glb: the filmed cameras
//   web/assets/duel/<arena>.scene.json   the three places
// Animations: xml/AnimationGroups.xml (number -> slot for each way of holding), xml/LightsaberDuel.xml (which camera goes with which), adr/ (slot -> file, its sounds and effects).
// Not in the files, because the server had it: rules, stages, who stands where. Those are facts from the open server project Oxide (github.com/soir20/oxide): tools/duel-stages.json.
import { trimPictures } from './build-pictures.mjs';
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { readSounds, records, text } from './adr-sounds.mjs';
import { build } from './build-actors.mjs';
import { copyEffect, lightsIn, modelFor, placements, readSky } from './build-rooms.mjs';
import { readAdr, dress } from './adr.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { loadGR2 } from './gr2.mjs';
import { buildClips } from './anim.mjs';
import { Glb } from './glb.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/duel'), GLB = join(ROOT, 'web/assets/glb/duel');
mkdirSync(OUT, { recursive: true }); mkdirSync(GLB, { recursive: true });
const parts = process.argv.slice(2), want = (p) => !parts.length || parts.includes(p);
const xml = (f) => readFileSync(join(EX, 'xml', f), 'latin1').replace(/<!--[\s\S]*?-->/g, '');
const attrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const index = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const GR2 = index('gr2'), DDS = index('dds'), XML = index('xml'), DME = index('dme');
const TEXT = JSON.parse(readFileSync(join(ROOT, 'client_original/decoded/texts.json'))).ids, CUSTOM = JSON.parse(readFileSync(join(ROOT, 'web/assets/ui/custom.json'))).items;
const quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };

// ---- stages ----
const MASTERS = { ld1obiwan: 'ObiwanKenobi', ld2ahsoka: 'AhsokaTano', ld3bariss: 'BarrissOffee', ld4adi: 'KiAdiMundi', ld5kit: 'KitFisto', ld6aayla: 'AaylaSecura', ld7luminara: 'Luminara', ldAdiGallia: 'AdiGallia', ld9obiwan: 'ObiwanKenobi',
  ldEethKoth: 'EethKoth', ld8plo: 'PloKoon', ld11mace: 'MaceWindu', ldshaakti: 'ShaakTi', ld10anakin: 'Anakin', ldscvos: 'QuinlanVos', ldscyoda: 'Yoda' };
const ARENA = { 202: 'TrainingRoom', 203: 'TrainingRoom', 204: 'Hangar', 205: 'Chamber' };
// Oxide's numbers for hilts, blades and crystals, as this project's own (web/assets/ui/custom.json)
const HILTS = { 63: 'Luminara_PloKoon', 422: 'Reverse_Ahsoka_Ahsoka', 435: 'Anakin_Anakin', 437: 'Double_DarthMaul_DarthMaul', 526: 'AdiGallia_AdiGallia', 532: 'KitFisto_KitFisto', 534: 'Luminara_Luminara', 535: 'MaceWindu_MaceWindu', 536: 'ObiWan_ObiWan', 538: 'Training_Padawan1', 763: 'ShaakTi_ShaakTi',
  2134: 'QuinlanVos_QuinlanVos', 110008: 'BarrissOffee_BarrissOffee', 110021: 'KiAdiMundi_KiAdiMundi', 140000: 'AaylaSecura_AaylaSecura' };
const COLORS = ['Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Purple', 'Silver', 'Teal'], SHAPES = { 0: 'Lightsaber Beam Crystal', 14: 'Short Crystal' };
const named = (n, slot) => { const x = CUSTOM.find((c) => c.slot === slot && c.name === n); if (!x) throw new Error('nothing called ' + n); return x.id; };
const saber = (s) => s && { hilt: s.hilt_item_guid === 110030 ? { glb: 'duel/YodaHilt.glb', tex: DDS.get('wield_lightsaberhiltstandard_yoda_yoda_c.dds'), kind: 'standard' } : CUSTOM.find((c) => c.slot === 7 && new RegExp(`_${HILTS[s.hilt_item_guid]}_C`, 'i').test(c.tex) || c.tex?.endsWith(`Hilt${HILTS[s.hilt_item_guid]}_C.dds`)).id,
  gem: named(COLORS[s.color_item_guid % 1000], 11), shape: named(SHAPES[s.shape_item_guid % 1000], 10) };
const FROM = JSON.parse(readFileSync(join(ROOT, 'tools/duel-stages.json'))).map(([, s]) => s).filter((s) => s.short_name && s.zone_template_guid in ARENA);
const pairs = (list) => list.map((p) => p.attack_animation_id);           // the defender's is always the next number
const CHALLENGES = FROM[0].challenges.map((c) => ({ kind: c.minigame_type.challenge, name: TEXT[c.name_id], text: TEXT[c.description_id], say: c.start_sound_id }));
const LOWER = /^(Vs|Of|The|And)$/i;
const stages = FROM.map((s) => {
  const m = s.minigame_type, a = m.ai, online = s.zone_template_guid === 203;
  return { short: s.short_name, id: s.guid, title: TEXT[s.name_id], text: TEXT[s.description_id], tile: s.stage_icon_id, icon: s.start_screen_icon_id, say: s.start_sound_id ?? 0, rate: +/([\d.]+)$/.exec(s.score_to_credits_expression)[1], arena: ARENA[s.zone_template_guid], turn: m.camera_rot,
    points: m.points_to_win_round, basic: m.keys_per_basic_bout, special: m.keys_per_special_bout, first: m.first_special_bout, every: m.special_bout_interval, penalty: m.score_penalty_per_second, moves: [pairs(m.basic_bout_animations), pairs(m.special_bout_animations)],
    ...(online ? { online: true } : { foe: { name: TEXT[a.name_id], actor: MASTERS[s.short_name], entrance: a.entrance_animation_id, sabers: [saber(a.primary_saber), saber(a.secondary_saber)].filter(Boolean),
      key: [a.min_millis_per_key, a.max_millis_per_key], mistake: a.mistake_probability, say: { enter: a.entrance_sound_id, won: a.round_won_sound_id, lost: a.round_lost_sound_id } } }) };
});
// How each of the three challenges changes a stage: only the keys differ (Oxide has every one spelled out)
for (const s of FROM) for (const c of s.challenges ?? []) { const m = c.minigame_type, ten = m.challenge === 'Victory'; if ((ten && (m.keys_per_basic_bout !== 10 || m.keys_per_special_bout !== 10)) || (!ten && m.keys_per_basic_bout !== s.minigame_type.keys_per_basic_bout)) console.warn('another kind of challenge in', s.short_name); }

// ---- which animation is which ----
const groups = {};
for (const [, head, body] of xml('AnimationGroups.xml').matchAll(/<AnimationGroup ([^>]*)>([\s\S]*?)<\/AnimationGroup>/g)) {
  const a = attrs(head); if (!/^Duel_/.test(a.name)) continue;
  groups[a.id] = [...body.matchAll(/<AnimationGroupSlot ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((s) => ({ slot: s.name.toLowerCase(), way: +(s.filterType ?? 0) }));
}
const slotId = new Map([...xml('AnimationTypes.xml').matchAll(/<AnimationSlot ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((a) => [+a.id, a.name.toLowerCase()]));
const cameraFiles = readSounds(join(EX, 'adr/Char_Camera.adr')).files, film = {};
for (const [, a] of xml('LightsaberDuel.xml').matchAll(/<CameraAnimMapping ([^>]*)\/>/g)) { const m = attrs(a); film[m.group ?? m.slot] = { anim: +m.anim, ...(m.flip && { flip: +m.flip }), back: m.blend_back === '1' }; }
const WAYS = { standard: 1, double: 2, reverse: 3, dual: 4 };
const COMMON = [5001, 5002, 5003, 5004, 5005, 5021, 5022];
const moves = [...new Set(stages.flatMap((s) => s.moves.flat()))].sort();
const slotsFor = (ids, way) => Object.fromEntries(ids.map((id) => { const all = groups[id], own = all.filter((s) => s.way === way || !s.way); return [id, (own.length ? own : all.filter((s) => s.way === 1)).map((s) => s.slot)]; }));

// ---- effects and sounds along an animation ----
const defs = (f) => new Map([...xml(f).matchAll(/<EffectDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/EffectDefinition>)/g)].map(([, head, body = '']) => { const a = attrs(head); return [+a.id, { ...a, body }]; }));
const composite = defs('ActorCompositeEffectDefinitions.xml'), particle = defs('ActorParticleEmitterDefinitions.xml'), light = defs('ActorLightEmitterDefinitions.xml'), soundIds = new Set([1260, 1106]), effectFiles = new Set();
const N = (d, k, or = 0) => (d[k] === undefined ? or : +d[k]);
function particles(d) { const f = XML.get((d.definitionName ?? '').toLowerCase()); if (!f) return null; effectFiles.add(f); return { file: f, bone: d.boneName ?? '', at: [N(d, 'offsetX'), N(d, 'offsetY'), N(d, 'offsetZ')], turn: [N(d, 'heading'), N(d, 'pitch'), N(d, 'roll')], scale: N(d, 'scale', 1), ...(d.worldOrientation === 'true' && { world: true }) }; }
// Barriss Offee's entrance names effects whose definitions are gone; the files are there, called after her
const LOST = (label) => { const m = /^fx_(startup|cast|mid|end)(_[lr]-hand)?(_lg)?$/.exec(label); return m && particles({ definitionName: `LD_BarrissOffee_Entrance_${m[1]}${m[3] ?? ''}.xml`, boneName: m[2] ? (m[2] === '_l-hand' ? 'L_WIELD' : 'R_WIELD') : '' }); };
function marks(adr) {
  const file = join(EX, `adr/${adr}.adr`), b = readFileSync(file), top = records(b, 0, b.length), out = {}, points = {};
  const each = (n, f) => { const s = top.find((r) => r[0] === n); for (const a of (s ? records(b, s[1], s[2]) ?? [] : []).filter((r) => r[0] === 1)) { const p = records(b, a[1], a[2]) ?? [], name = p.find((r) => r[0] === 2), slot = name && text(b, name).toLowerCase(); if (/^duel_/.test(slot ?? '')) for (const e of p.filter((r) => r[0] === 1)) f(slot, records(b, e[1], e[2]) ?? []); } };
  const num = (r) => b.readUIntBE(r[1], r[2] - r[1]), time = (r) => (r && r[2] - r[1] === 4 ? +b.readFloatBE(r[1]).toFixed(3) : 0), put = (slot, x) => (out[slot] ??= []).push(x);
  const spans = (q) => q.filter((r) => r[0] === 1).map((r) => records(b, r[1], r[2]) ?? []).map((r) => [time(r.find((x) => x[0] === 1)), r.some((x) => x[0] === 2) ? time(r.find((x) => x[0] === 2)) : null]);
  each(12, (slot, q) => { for (const r of q.filter((x) => x[0] === 1)) { const p = records(b, r[1], r[2]) ?? [], n = p.find((x) => x[0] === 1); if (n && text(b, n) === 'ap_contact') points[slot] = time(p.find((x) => x[0] === 2)); } });
  each(11, (slot, q) => {
    const id = num(q.find((r) => r[0] === 5)), label = text(b, q.find((r) => r[0] === 3)), known = particle.get(id), d = known ? particles(known) : LOST(label);
    if (!d) return void console.warn('no effect', id, label, 'in', slot); for (const [t, to] of spans(q)) put(slot, { t, ...(to && { to }), fx: d });
  });
  each(21, (slot, q) => {
    const c = composite.get(num(q.find((r) => r[0] === 5))); if (!c) return;
    for (const [from] of spans(q)) for (const [, head, body] of c.body.matchAll(/<Effect ([^>]*)>([\s\S]*?)<\/Effect>/g)) {
      const a = attrs(head), at = a.triggerName === 'ap_contact' ? points[slot] ?? from : from, turns = [...body.matchAll(/<Trigger ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((t) => [+t.time, +t.eventSlot]);
      turns.filter(([, on]) => on === 0).forEach(([t]) => {                 // 0 starts it, 1 and 2 end it
        const end = turns.find(([u, on]) => on > 0 && u > t), t0 = +(at + t).toFixed(3), to = end && { to: +(at + end[0]).toFixed(3) };
        if (a.effectType === 'PARTICLE') { const d = particle.get(+a.effectId), f = d && particles(d); if (f) put(slot, { t: t0, ...to, fx: f }); }
        else if (a.effectType === 'LIGHT') { const d = light.get(+a.effectId); if (d) put(slot, { t: t0, light: { color: d.color.split(' ').slice(0, 3).map(Number), power: N(d, 'intensity', 1), far: N(d, 'falloff', 8), long: N(d, 'duration', 0.3), bone: d.boneName ?? '', at: [N(d, 'offsetX'), N(d, 'offsetY'), N(d, 'offsetZ')] } }); }
        else if (a.effectType === 'SOUND') { soundIds.add(+a.effectId); put(slot, { t: t0, sound: +a.effectId }); }
      });
    }
  });
  for (const [slot, list] of Object.entries(readSounds(file).anims)) if (/^duel_/.test(slot)) for (const { sound, times } of list) for (const t of times) { soundIds.add(sound); put(slot, { t, sound }); }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.sort((x, y) => x.t - y.t)]));
}

// ---- who fights ---- the players' bodies in four ways each; the masters have the way their own file has. What they share with the players is loaded from there.
const BODIES = { male: 'Char_HumanMaleBody', female: 'Char_HumanFemaleBody' }, packs = {}, home = new Map(), fighters = {};
const need = (files, slots, out, who) => { for (const [id, list] of Object.entries(slots)) for (const s of list) { const f = files[s], r = f && GR2.get(f + '.gr2'); if (r) (out[id] ??= []).push([s, r.slice(0, -4)]); else if (s !== 'duel_standard_intro2' && !/_intro2$/.test(s)) console.warn(who, 'has no', s); } return out; };
for (const [gender, body] of Object.entries(BODIES)) {
  const { files } = readSounds(join(EX, `adr/${body}.adr`)), m = marks(body);
  for (const [way, n] of Object.entries(WAYS)) {
    const clips = need(files, slotsFor([...COMMON, ...moves.flatMap((x) => [x, x + 1])], n), {}, `${gender}_${way}`), pack = `${gender}_${way}`;
    fighters[pack] = { clips, packs: new Set() };
    for (const [, g] of Object.values(clips).flat()) { if (!home.has(g)) { home.set(g, pack); (packs[pack] ??= new Set()).add(g); } fighters[pack].packs.add(home.get(g)); }
    fighters[pack].marks = Object.fromEntries(Object.values(clips).flat().filter(([s]) => m[s]).map(([s]) => [s, m[s]]));
  }
}
const own = {};
for (const actor of new Set(Object.values(MASTERS))) {
  const body = actor === 'Yoda' ? 'Char_Yoda' : `Char_${actor}Body`, { files } = readSounds(join(EX, `adr/${body}.adr`)), m = marks(body), mine = stages.filter((s) => s.foe?.actor === actor);
  const way = Object.keys(files).some((s) => /^duel_dualwield_attackready/.test(s)) ? 'dual' : Object.keys(files).some((s) => /^duel_dualblade_attackready/.test(s)) ? 'double' : Object.keys(files).some((s) => /^duel_reverse_attackready/.test(s)) ? 'reverse' : 'standard';
  const ids = [...new Set(mine.flatMap((s) => s.moves.flat()))].flatMap((x) => [x, x + 1]), clips = need(files, slotsFor([...COMMON.filter((x) => x !== 5004), ...ids], WAYS[way]), {}, actor), slot = slotId.get(mine[0].foe.entrance), g = GR2.get(files[slot] + '.gr2').slice(0, -4);
  clips[mine[0].foe.entrance] = [[slot, g]];
  const f = fighters[actor] = { glb: `${actor}.glb`, way, clips, packs: new Set() }; own[actor] = { body, extra: new Set() };
  for (const [, x] of Object.values(clips).flat()) if (home.has(x)) f.packs.add(home.get(x)); else own[actor].extra.add(x);
  f.marks = Object.fromEntries(Object.values(clips).flat().filter(([s]) => m[s]).map(([s]) => [s, m[s]]));
}
const cameras = {}, need6 = new Set([6005]);
for (const id of [...COMMON, ...moves, ...stages.filter((s) => s.foe).map((s) => s.foe.entrance)]) if (film[id]) { need6.add(film[id].anim); if (film[id].flip) need6.add(film[id].flip); }
for (const id of need6) { const f = cameraFiles[slotId.get(id)], r = f && GR2.get(f + '.gr2'); if (r) cameras[id] = r.slice(0, -4); else console.warn('no camera', id, slotId.get(id), f); }

// ---- the three places ---- pieces at their own spots, moved so that the middle of the duel is 0, 0, 0. Hangar and Chamber have no sky file with their name: they get the one of the room of the Temple they are a copy of.
const PLACES = { TrainingRoom: { zone: 'Dueling_Environment', origin: [115, 9.2, 380], area: [54, 320, 194, 440], sky: 'Sky_DuelingEnvironment', sounds: [1644, 1527] },
  Hangar: { zone: 'LD_QuinlanVos', origin: [246.5403, 51, 229.75], area: [146, 129, 346, 329], sky: 'Sky_Hanger', sounds: [1644, 4276] }, Chamber: { zone: 'LD_Yoda', origin: [230.9804, 200, 227.3198], area: [180, 177, 280, 277], sky: 'sky_LightSaber_Chamber', sounds: [1644, 1120] } };
for (const p of Object.values(PLACES)) p.sounds.forEach((i) => soundIds.add(i));
for (const s of stages) for (const i of [s.say, ...Object.values(s.foe?.say ?? {})]) if (i) soundIds.add(i); for (const c of CHALLENGES) soundIds.add(c.say);

if (want('data')) {
  for (const f of effectFiles) copyEffect(f);
  // once: it ends by itself; stay: what flies about does so in the world, where the hit was, and not with the hand
  const kind = (f) => { const x = readFileSync(join(ROOT, 'web/assets/effects', f), 'utf8'); return /<ParticleEntity[^>]*Continuous="false"/.test(x) ? { once: 1, ...(/ParticleCoordinates="World"/.test(x) && { stay: 1 }) } : {}; };
  const effects = [], tracks = [], once = (list, x) => { const t = JSON.stringify(x); let i = list.findIndex((y) => y === t); if (i < 0) i = list.push(t) - 1; return i; };      // the same for most of them: kept once
  const list = (x) => ({ ...x, packs: [...x.packs], marks: Object.fromEntries(Object.entries(x.marks).map(([k, m]) => [k, once(tracks, m.map((e) => (e.fx ? { ...e, fx: once(effects, e.fx) } : e)))])) });
  const all = Object.fromEntries(Object.entries(fighters).map(([k, v]) => [k, list(v)]));
  writeFileSync(join(OUT, 'duel.json'), JSON.stringify({ stages, challenges: CHALLENGES, film, cameras, fighters: all, effects: effects.map((t) => JSON.parse(t)).map((e) => ({ ...e, ...kind(e.file) })), tracks: tracks.map((t) => JSON.parse(t)), places: Object.fromEntries(Object.entries(PLACES).map(([k, p]) => [k, { sounds: p.sounds }])) }));
  console.log(`${stages.length} stages, ${Object.keys(fighters).length} fighters, ${moves.length} attacks, ${effectFiles.size} effects`);
}
const skeleton = (gr2) => { const bones = loadGR2(join(EX, 'gr2', gr2 + '.gr2')).root.Skeletons[0].Bones, glb = new Glb(), names = bones.map((b) => b.Name.replace(/^.*\|/, ''));
  const node = bones.map((b, i) => glb.node({ name: names[i], translation: b.Transform.position.map(Number), rotation: b.Transform.orientation.map(Number) })); bones.forEach((b, i) => { if (b.ParentIndex >= 0) (glb.json.nodes[node[b.ParentIndex]].children ||= []).push(node[i]); });
  glb.json.scenes[0].nodes = node.filter((_, i) => bones[i].ParentIndex < 0); return { glb, names, node }; };
const LOOPS = /(attackready|attack_ready_idle|introstand|establishing|_ready)/i;
function pack(name, files, fps = 30) {
  const { glb, names, node } = skeleton(files[0]), meta = quiet(() => buildClips(glb, Object.fromEntries(files.map((g) => [g, { gr2: g, loop: LOOPS.test(g) }])), join(EX, 'gr2'), names, node, { fps, short: true })), out = glb.build(); writeFileSync(join(GLB, name + '.glb'), out);
  console.log(`${name}: ${out.length >> 10} KB, ${meta.length} of ${files.length} animations`);
}
if (want('clips')) { for (const [name, files] of Object.entries(packs)) pack(name, [...files]); for (const [name, { extra }] of Object.entries(own)) if (extra.size) pack(name + '_own', [...extra]); }
if (want('cameras')) pack('cameras', Object.values(cameras), 60);
if (want('actors')) {
  for (const [actor, { body }] of Object.entries(own)) build(actor, [actor === 'Yoda' ? ['Char_Yoda'] : [body, `Char_${actor}Head`], { idle: Object.values(fighters[actor].clips[5001])[0][1] }], GLB);
  const def = readAdr(join(EX, 'adr/Wield_LightsaberHiltStandard_Yoda_LightsaberDueling.adr')), { glb } = dmeToGlb(readFileSync(join(EX, 'dme', DME.get(def.model.toLowerCase()))), (n) => DDS.get(n.toLowerCase()) || n, (model) => dress(model, def)); writeFileSync(join(GLB, 'YodaHilt.glb'), glb);
}
if (want('arenas')) for (const [id, p] of Object.entries(PLACES)) {
  const { origin: o, area } = p, pieces = [];
  for (const { name, p: at, rotation, scale } of placements(p.zone)) {
    const city = /^Coruscant_|_Facade$/.test(name), off = Math.hypot(at[0] - o[0], at[2] - o[2]); if (city ? off > 460 : off > 0.1 && !(at[0] >= area[0] && at[0] <= area[2] && at[2] >= area[1] && at[2] <= area[3])) continue;
    const m = quiet(() => modelFor(name)); if (!m) continue; for (const e of m.effects ?? []) copyEffect(e.file);
    pieces.push({ name, ...m, ...(city && { far: true }), position: at.map((v, i) => +(v - o[i]).toFixed(3)), rotation, scale });
  }
  writeFileSync(join(OUT, id + '.scene.json'), JSON.stringify({ name: id, indoor: true, light: { sky: readSky(p.sky), lamps: lightsIn({ zone: p.zone, origin: o, area }) }, pieces })); console.log(`${id}: ${pieces.length} pieces`);
}
if (want('sounds')) {
  const FILES = new Map(['mp3', 'ogg', 'wav'].flatMap((d) => (existsSync(join(EX, d)) ? readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`]) : []))), real = (f) => FILES.get(f.toLowerCase()) ?? FILES.get(f.toLowerCase().replace(/\.(mp3|ogg)$/, '_en_us.$1')) ?? null, sounds = {};
  for (const [id, a] of defs('ActorSoundEmitterDefinitions.xml')) if (soundIds.has(id)) sounds[id] = { name: a.name, files: [...a.body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((f) => [real(f.fileName), +f.weight]).filter(([f]) => f), volume: N(a, 'volume', 1), volumeRange: N(a, 'volumeOffset'), rate: N(a, 'rateMultiplier', 1), rateRange: N(a, 'rateMultiplierOffset'), loop: a.loopCount === '0', near: 1, far: 100, fadeIn: N(a, 'fadeTime') / 1000, fadeOut: N(a, 'fadeOutTime') / 1000, flat: true };
  writeFileSync(join(ROOT, 'web/assets/audio-duel.json'), JSON.stringify(sounds)); const none = [...soundIds].filter((i) => !sounds[i]?.files.length); console.log(`${Object.keys(sounds).length} sounds${none.length ? ', nothing for ' + none : ''}`);
}
if (want('pictures')) {
  const image = new Map(readFileSync(join(EX, 'txt/Images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^'))); let n = 0;
  for (const id of new Set([368, 1244, 1409, 1410, ...stages.flatMap((s) => [s.tile, s.icon])])) { const f = image.get(String(id)), r = DDS.get(f?.toLowerCase()); if (!r) { console.warn('no picture', id, f); continue; } execFileSync('magick', [join(EX, 'dds', r) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); n++; }
  console.log(n, 'pictures'); trimPictures();
}
