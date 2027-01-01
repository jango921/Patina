// Shows a speeder bike race: the original tracks, bikes, riders' movements, pads, effects and sounds (tools/build-sr.mjs). What happens is decided by race.js.
// The bike and who sits on it stand on one and the same spot and play the movement of one name together; so the animations were made.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { applyTextures, loadDDS } from '../textures.js';
import { fadeFlash, flash } from '../roomlight.js';
import { asLabel, createPost, drawLabels } from '../post.js';
import { warmUp } from '../slowly.js';
import { looseEffect } from '../effects.js';
import { addSounds, allGameSounds, gameSound } from '../audio.js';
import { duelist } from '../looks.js';
import { showcase } from '../portrait.js';
import { loadTrack } from './track.js';
import { LAPS, Race, TUNE, payOf, scoreOf } from './race.js';
import { chooseBike, createHud } from './hud.js';

const json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error('missing ' + f); return r.json(); }), gltf = new GLTFLoader(), files = new Map();
const load = (f) => files.get(f) ?? files.set(f, gltf.loadAsync('./assets/glb/' + f).catch((e) => { files.delete(f); throw e; })).get(f);
let table = null; export const races = () => table ??= json('./assets/sr/race.json').catch((e) => { table = null; throw e; });
const TALL = 56;                                          // degrees up the screen, as measured in the films
const EYE = { rest: 6.8, fast: 14, high: [4.5, 4.1], pitch: [-11.5 * Math.PI / 180, -6.5 * Math.PI / 180] };      // m behind the bike and over the ground, and how far it looks down: at rest, at full speed; from the films too
const SIZE = 1.7;                                         // bikes and riders against their models: nothing in the files says so, but beside the pads and from the measured cameras they are that large in every film
const FULL = 44;                                          // m/s at which setSpeed is 1; the needle goes on beyond it, in the films too
const SECONDS = 4, GLIDE = 3, TOUR = 3;                    // the countdown's 3, 2, 1, and the way of the camera to the bike; each view of the track before
const KEYS = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const MAPS = { Coruscant1: 1, Coruscant2: 2, Coruscant3: 3, Orto1: 4, Orto2: 5, Orto3: 6 };          // as the corners in the map itself fit the tracks
const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'], MUSIC = { Orto: [2134, 2135, 2136], Coruscant: [2137, 2138, 2139] }, WON = 2132, LOST = 2133, SCRAPE = [1176, 1177];
const ARROWS = 'bbe_spdr_boost_sphere_arrow.xml', RING = [0, 1237, 1749, 1750, 1751], GREEN = 1205, ORANGE = 1287, SLOWED = 1889, DUST = 1292, FLAKES = 1293, RINGS = 1446, ENERGY = 41, SPARKS = 1233, SNOWY = 1306, ICY = 1307;
// Who the others are: nobody knows what they wore in the original, only that they were people of the game. The choice is ours.
const RIDERS = ['CourseCloneA', 'Guest_Clone_Generic01_Green', 'Guest_Clone_Generic01_Orange', 'Guest_Clone_Ambient07', 'Guest_HumanMale_cloneBasic', 'Guest_PantoranMale_Ambient2', 'Guest_ZabrakMale_Ambient01', 'Guest_TogrutaFemale_Ambient02', 'Guest_HumanFemale_Ambient09', 'Guest_TwilekMale_AmbientJedi05', 'Guest_TogrutaMale_jediRobe01'];
const shuffled = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

export async function createRace({ renderer, stage, challenge = null, name, samples = null, shadows = 2048, gamma = 1, onProgress = () => {}, onExit = () => {}, onEnd = () => {}, bike: given = null, seed = null }) {
  const R = await races(), before = { mapping: renderer.toneMapping, exposure: renderer.toneMappingExposure }, quit = new AbortController(), on = { signal: quit.signal };
  const view = document.createElement('div'); view.className = 'tdview'; document.body.append(view);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(TALL, innerWidth / innerHeight, 0.3, 6000); let dead = false, post = null, hud = null, choose = null, shown = null;
  await addSounds('./assets/audio-sr.json'); renderer.toneMappingExposure *= gamma;
  const track = await loadTrack({ renderer, scene, id: stage.id, shadows, onProgress: (x) => onProgress(x * 0.7) }), { place, walls } = track, snowy = stage.id.startsWith('Orto');
  const rules = { line: place.line, ...stage.race };

  // ---- pads ----
  // The bodies' bands wander down, green-yellow on the boosts and red on the brakes, as in the films; model, bands and speed are the files' own, and under both lies the same ring of metal.
  const pads = [], models = {}; for (const k of ['boost_pad_bbe', 'boost_pad_sphere_01_bbe']) models[k] = await load(`housing/${k}.glb`);
  const bands = loadDDS('boost_pad_volume_banding_bbe.dds', { color: false }); bands.wrapS = bands.wrapT = THREE.RepeatWrapping; const wander = { value: 0 };
  const glow = [[0.8, 1, 0], [1, 0.09, 0]].map((ink) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { bands: { value: bands }, ink: { value: new THREE.Color().setRGB(...ink, THREE.SRGBColorSpace) }, wander },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform sampler2D bands; uniform vec3 ink; uniform float wander; varying vec2 vUv; varying vec3 vN, vV; void main(){ float b = texture2D(bands, vec2(vUv.x, vUv.y - wander)).a, rim = clamp(abs(dot(normalize(vN), normalize(vV))) * 1.8, 0., 1.); gl_FragColor = vec4(ink * 1.15, b * rim * .85);\n#include <colorspace_fragment>\n}' }));
  const ringOf = () => { const it = cloneRig(models.boost_pad_bbe.scene); it.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); applyTextures(it, { indoor: true }); return it; };
  const bodyOf = (slow) => { const it = cloneRig(models.boost_pad_sphere_01_bbe.scene); it.traverse((o) => { if (o.isMesh) { o.material = glow[slow ? 1 : 0]; o.renderOrder = 4; } }); return it; };
  function layPads(race) {
    for (const p of pads) { p.root.removeFromParent(); p.arrows?.dispose(); } pads.length = 0;
    for (const d of race.pads) { const root = new THREE.Group(), body = bodyOf(d.slow), g = walls.ground(d.x, d.y, d.z, 3, {}); root.position.set(d.x, g.y > -1e8 ? g.y : d.y - 2.75, d.z); if (g.y > -1e8) root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(g.nx, g.ny, g.nz)); const q = race.line.spot(d.s); const turned = new THREE.Group(), p = { d, root, body, arrows: null }; turned.rotation.y = Math.atan2(q.tx, q.tz); turned.add(body, ringOf()); root.add(turned); scene.add(root); pads.push(p); if (!d.slow) looseEffect(ARROWS, { lit: true }).then((fx) => { if (dead || !root.parent) return fx.dispose(); p.arrows = fx; const at = new THREE.Group(); at.position.y = 2.75; at.add(fx.group); turned.add(at); }).catch((e) => console.warn('effect', e)); }
  }

  const showPad = (p, yes) => { p.body.visible = yes; if (p.arrows) p.arrows.group.visible = yes; };

  // ---- bikes and riders ----
  const clipsOf = async (file, root) => { const has = new Set(); root.traverse((o) => has.add(o.name)); return new Map((await load(file)).animations.map((c) => [c.name, new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => has.has(t.name.split('.')[0])))])); };
  async function bikeModel(b) { const g = await load(b.glb), it = cloneRig(g.scene); it.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; o.frustumCulled = false; } }); applyTextures(it, { indoor: true }); return it; }
  async function riderOf(who) {
    if (!who) { const d = await duelist(null, null); d.scene.traverse((o) => { if (/_wield$/i.test(o.name)) o.visible = false; }); return { root: d.root, scene: d.scene, sex: d.gender === 'female' ? 'Female' : 'Male', move: d.move, close: d.close }; }
    const g = await load(`actors/${who}.glb`), it = cloneRig(g.scene); it.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; o.frustumCulled = false; } if (/_wield$/i.test(o.name)) o.visible = false; }); applyTextures(it, { indoor: true });
    return { root: it, scene: it, sex: /Female/.test(who) ? 'Female' : 'Male', move() {}, close() {} };
  }
  // Both play what is called the same. The movements that go on are mixed by how he steers; the others come once over them.
  async function makeRacer(b, who) {
    const root = new THREE.Group(), lean = new THREE.Group(), [machine, rider] = await Promise.all([bikeModel(b), riderOf(who)]); lean.add(machine, rider.root); lean.scale.setScalar(SIZE); root.add(lean); root.rotation.order = 'YXZ'; scene.add(root);
    const sides = [[machine, await clipsOf(b.clips, machine)], [rider.scene, await clipsOf(`sr/${rider.sex}_${b.kind}.glb`, rider.scene)]].map(([it, clips]) => ({ clips, mixer: new THREE.AnimationMixer(it) })), weights = {}, STEADY = ['forwardidle', 'turnleft', 'turnright', 'reverseidle', 'reverseleft', 'reverseright'];
    const acts = (called) => sides.map((s) => s.clips.get(called) && s.mixer.clipAction(s.clips.get(called))).filter(Boolean); for (const k of STEADY) { weights[k] = 0; for (const a of acts(k)) { a.setLoop(THREE.LoopRepeat); a.setEffectiveWeight(0); a.play(); } }
    const it = {
      root, lean, bike: b, rider, one: null, left: 0, base: 1, fx: new Map(), tag: null,
      once(called, { loop = false, hold = false } = {}) { const now = acts(called); if (!now.length) return 0; if (it.one) for (const a of it.one) a.fadeOut(0.15); for (const a of now) { a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.fadeIn(0.15); a.play(); } it.one = now; it.left = loop || hold ? Infinity : now[0].getClip().duration - 0.15; return now[0].getClip().duration; },
      free() { if (it.one) for (const a of it.one) a.fadeOut(0.2); it.one = null; it.left = 0; },
      steer(r, dt) {
        const back = r.v < -0.5, l = Math.max(0, -r.lean), g = Math.max(0, r.lean), want = back ? { reverseidle: 1 - l - g, reverseleft: l, reverseright: g } : { forwardidle: 1 - l - g, turnleft: l, turnright: g }, k = 1 - Math.exp(-10 * dt); it.base += ((it.one ? 0 : 1) - it.base) * k;
        for (const n of STEADY) { weights[n] += ((want[n] ?? 0) - weights[n]) * k; for (const a of acts(n)) a.setEffectiveWeight(weights[n] * it.base); } },
      update(dt) { if (it.one && (it.left -= dt) <= 0) it.free(); for (const s of sides) s.mixer.update(dt); rider.move(dt); },
      close() { for (const s of sides) s.mixer.stopAllAction(); for (const f of it.fx.values()) f.forEach((x) => x.fx?.dispose()); rider.close(); root.removeFromParent(); it.tag?.removeFromParent(); },
    };
    return it;
  }

  // ---- effects and lights on a bike ----
  const loose = new Set(), spare = new Map();
  async function effect(to, id, at = null) {
    for (const e of R.effects[id] ?? []) {
      if (e.sound) { gameSound('play', e.sound); continue; } if (e.light) { to.localToWorld(spot.set(...e.light.at)); flash(at ?? spot, e.light.color.map((c) => c * e.light.power), e.light.far, e.to ?? 0.3); continue; }
      const pool = spare.get(e.file) ?? spare.set(e.file, []).get(e.file), holder = new THREE.Group(), it = { holder, fx: null, file: e.file, left: 6 }; loose.add(it); holder.position.set(...e.at); if (at) { holder.position.copy(at); scene.add(holder); } else to.add(holder);
      let fx = pool.pop(); if (fx) fx.restart(); else fx = await looseEffect(e.file, { once: true, lit: true }); if (dead || !loose.has(it)) return fx.dispose(); it.fx = fx; holder.add(fx.group);
    }
  }
  // one that lasts: its parts live on for a moment after it is taken away
  function trail(x, id, yes) {
    const now = x.fx.get(id); if (yes === !!now) return;
    if (!yes) { x.fx.delete(id); for (const t of now) { t.gone = true; if (t.fx) { t.fx.close(); fading.add(Object.assign(t, { left: 1.5 })); } } return; }
    const list = []; x.fx.set(id, list); for (const e of R.effects[id] ?? []) { if (!e.file) continue; const t = { fx: null, gone: false, holder: new THREE.Group() }; list.push(t); t.holder.position.set(...e.at); x.root.add(t.holder); looseEffect(e.file, { lit: true }).then((fx) => { if (dead || t.gone) return fx.dispose(); t.fx = fx; t.holder.add(fx.group); }).catch((y) => console.warn('effect', e.file, y)); }
  }
  const fading = new Set(), spot = new THREE.Vector3();

  const upright = (t) => { t.repeat.y = -1; t.offset.y = 1; return t; }, placeTag = PLACES.map((p) => new THREE.SpriteMaterial({ map: upright(loadDDS(`bbe_spdr_position_${p}.dds`, { color: true })), transparent: true, depthWrite: false, toneMapped: false }));
  function tagFor() { const s = asLabel(new THREE.Sprite(placeTag[7].clone())); s.scale.setScalar(3.1); s.visible = false; scene.add(s); return s; }

  // ---- how it goes ----
  let phase = 'load', left = 0, race = null, racers = [], mine = null, held = false, ended = false, clock = 0, tour = 0, engine = null, boosting = false, scraping = 0, late = 0, podium = null; const down = {}, song = (MUSIC[snowy ? 'Orto' : 'Coruscant'])[Number(stage.id.slice(-1)) - 1]; let ambience = null;
  const names = shuffled(stage.names ?? []), riders = shuffled(RIDERS), bikes = shuffled(R.bikes.map((_, i) => i)); let pickNow = given;
  const others = await Promise.all(Array.from({ length: 7 }, (_, i) => makeRacer(R.bikes[bikes[i]], riders[i]))); for (const x of others) x.tag = tagFor(); onProgress(0.85);

  const E = { at: new THREE.Vector3(), yaw: 0, far: EYE.rest, y: 0, ground: 0 }, from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, H = {};
  function put(x, r) { x.root.position.set(r.x, r.y - TUNE.hover + 0.3, r.z); x.root.rotation.set(r.tilt, r.yaw, -(r.bank ?? 0)); }
  // Behind the bike: farther off the faster it goes, never rolling, always the same height over the ground
  function follow(dt, now = false) {
    const r = race.me, k = now ? 1 : 1 - Math.exp(-5.5 * dt), d = Math.atan2(Math.sin(r.yaw - E.yaw), Math.cos(r.yaw - E.yaw)), speed = Math.min(1, Math.max(0, r.v) / TUNE.top); E.yaw += d * k; E.far += (EYE.rest + (EYE.fast - EYE.rest) * speed + (r.step > 0 ? 1.5 : 0) - E.far) * (now ? 1 : 1 - Math.exp(-2.5 * dt));
    let far = E.far; const h = walls.ray(r.x, r.y + 2, r.z, -Math.sin(E.yaw) * (far + 0.6), 1.5, -Math.cos(E.yaw) * (far + 0.6), false, H); if (h.t < 1) far = Math.max(2.5, far * h.t - 0.3);
    const x = r.x - Math.sin(E.yaw) * far, z = r.z - Math.cos(E.yaw) * far, g = walls.ground(x, r.y + 1, z, 3, H), floor = g.y > r.y - 12 ? g.y : r.y - 1, high = EYE.high[0] + (EYE.high[1] - EYE.high[0]) * speed, y = Math.max(r.y * 0.5 + floor * 0.5, floor) + high; E.pitch = EYE.pitch[0] + (EYE.pitch[1] - EYE.pitch[0]) * Math.min(1, Math.max(0, (E.far - EYE.rest) / (EYE.fast - EYE.rest))); E.y = now ? y : E.y + (y - E.y) * (1 - Math.exp(-9 * dt));
    camera.position.set(x, Math.max(E.y, floor + 1.2), z); camera.rotation.set(E.pitch, E.yaw + Math.PI, 0, 'YXZ');
  }
  const tours = stage.race.shots ?? [], A = new THREE.Vector3(), B = new THREE.Vector3();
  function seeTour() { const s = tours[tour], k = Math.min(1, clock / (s.t ?? TOUR)); camera.position.copy(A.set(...s.from[0]).lerp(B.set(...s.to[0]), k)); A.set(...s.from[1]).lerp(B.set(...s.to[1]), k); camera.lookAt(A.add(camera.position)); }

  async function select() {
    phase = 'pick'; clock = 0; tour = 0; if (pickNow !== null) return ride(pickNow);
    choose = await chooseBike(R.bikes, { look: (i, film) => { const b = R.bikes[i]; if (!b) return; const turn = look.n = (look.n ?? 0) + 1; bikeModel(b).then((it) => { if (dead || turn !== look.n || !choose) return; shown?.close(); const root = new THREE.Group(); root.add(it); shown = showcase(film, '_root.instance1.mc3dCanvas', { who: { root, move() {}, close() {} }, see: { from: [0, 1.9, -5.5], at: [0, 0.55, 0], angle: 32 } }); }); }, pick: (i) => ride(Number.isFinite(i) && R.bikes[i] ? i : 0) });
    if (dead) { choose.remove(); choose = null; } }
  const look = {};
  const closePick = () => { shown?.close(); shown = null; choose?.remove(); choose = null; look.n = (look.n ?? 0) + 1; };

  async function ride(i) {
    pickNow = i; closePick(); gameSound('stop', engine?.engine ?? 0); const x = await makeRacer(R.bikes[i], null); if (dead) return x.close(); mine?.close(); mine = x; racers = [...others, mine]; start(); }
  function start() {
    gameSound('stop', WON); gameSound('stop', LOST); ended = false; podium = null; late = 0; Object.keys(down).forEach((k) => { down[k] = false; });
    race = new Race(rules, walls, { challenge, seed: seed ?? undefined, tell: heard }); race.racers.forEach((r, n) => { r.name = r.me ? name : names[n] ?? `Racer ${n + 1}`; r.show = racers[n]; r.show.root.visible = true; r.show.free(); put(r.show, r); for (const id of [...r.show.fx.keys()]) trail(r.show, id, false); r.wait = Math.random() * 2; });
    layPads(race); hud.off(); gameSound('play', song); engine = R.bikes[pickNow].sounds; boosting = false; clock = 0; tour = 0; phase = tours.length ? 'tour' : 'glide'; E.yaw = race.me.yaw; if (phase === 'glide') glide(); else seeTour();
  }
  // from farther back to its place behind the bike
  function glide() { phase = 'glide'; clock = 0; E.yaw = race.me.yaw; E.far = EYE.rest; follow(0, true); const r = race.me; from.p.copy(camera.position).add(new THREE.Vector3(-Math.sin(r.yaw) * 14, 0.6, -Math.cos(r.yaw) * 14)); const h = walls.ray(r.x, r.y + 3, r.z, from.p.x - r.x, 0, from.p.z - r.z, false, H); if (h.t < 1) from.p.lerp(camera.position, 1 - h.t * 0.9); gameSound('play', engine.engine); gameSound('volume', engine.engine, 0.5); }
  function count() { phase = 'count'; clock = 0; hud.countdown(true); }
  function go() { phase = 'race'; race.start(); hud.begin(race.me.id); hud.table(race.racers, 0); hud.lap(1); for (const x of racers) x.free(); }

  function heard(e) {
    if (dead) return; const r = e.r, x = r.show, own = r.me;
    if (e.t === 'pad') {
      const p = pads.find((q) => q.d === e.d); if (p) showPad(p, false);
      if (e.step < 0) { effect(x.root, SLOWED).catch(() => {}); if (own) { x.once('impactsoft'); hud.hit(); } } else if (e.step > 0) { effect(x.root, RING[e.step]).catch(() => {}); x.once('speedboost'); if (own) { gameSound('play', engine.on[e.step - 1]); boosting = true; gameSound('play', engine.boost); } }
    } else if (e.t === 'fade') { if (own && e.step > 0) { gameSound('play', engine.off[e.step - 1]); gameSound('stop', engine.boost); boosting = false; } }
    else if (e.t === 'hit') { const hard = e.hard > 14; x.once(hard ? 'impacthard' : Math.abs(e.side) > 0.45 ? (e.side > 0 ? 'impactleft' : 'impactright') : 'impactsoft'); if (own) { hud.hit(); gameSound('play', e.hard > 6 ? 1175 : SCRAPE[0]); scraping = 0.3; } if (e.hard > 6) effect(x.root, e.bike || !snowy ? SPARKS : track.sky === 'cave' ? ICY : SNOWY, new THREE.Vector3(e.x, e.y + 0.6, e.z)).catch(() => {}); }
    else if (e.t === 'land' && own) { x.once(e.hard > 22 ? 'impacthard' : 'impactsoft'); }
    else if (e.t === 'lap' && own) hud.lap(e.lap); else if (e.t === 'wrong') hud.wrong(e.on);
    else if (e.t === 'end' && own) home();
  }
  function home() { phase = 'home'; late = 0; gameSound('stop', engine.boost); gameSound('stop', engine.engine); gameSound('stop', SCRAPE[1]); gameSound('play', engine.end); gameSound('stop', song); gameSound('play', race.me.place <= 3 ? WON : LOST); hud.wrong(false); }
  // The first three, side by side behind the line, each with a movement of its own; over it the list
  function honour() {
    phase = 'podium'; hud.off(); const list = race.results(), q = race.line.spot(race.finish + 24), yaw = Math.atan2(q.tx, q.tz); race.racers.forEach((r) => { r.show.root.visible = false; if (r.show.tag) r.show.tag.visible = false; for (const id of [...r.show.fx.keys()]) trail(r.show, id, false); });
    list.slice(0, 3).forEach(({ r }, i) => { const side = [0, -4, 4][i], s = race.line.spot(race.finish + 24 - (i ? 1.5 : 0), side), g = walls.ground(s.x, s.y, s.z, 3, H); r.show.root.visible = true; r.show.root.position.set(s.x, g.y > -1e8 ? g.y : s.y, s.z); r.show.root.rotation.set(0, yaw + Math.PI, 0); r.show.once(`podium${i + 1}`, { loop: true }); });
    const e = race.line.spot(race.finish + 13.5), g = walls.ground(e.x, e.y, e.z, 3, H); camera.position.set(e.x, (g.y > -1e8 ? g.y : e.y) + 2.6, e.z); camera.lookAt(q.x, q.y + 1.2, q.z); podium = list; hud.results(list); }
  function finish() { if (ended || !podium) return; ended = true; hud.off(); const at = podium.findIndex(({ r }) => r.me), time = podium[at].time; allGameSounds('stop'); hud.movie.set('_root.mcResultsScreen', '_visible', false); onEnd({ won: at < 3, place: at + 1, time, score: scoreOf(time), pay: payOf(at + 1) }); }

  hud = await createHud({ track: MAPS[stage.id], laps: LAPS, full: FULL, onClose: () => finish() }); onProgress(0.95);
  post = samples ? createPost(renderer, scene, camera, samples) : null; track.setSky('open'); post?.setBloom(0.2);
  const draw = () => { if (post) { post.render(); drawLabels(renderer, scene, camera); } else { camera.layers.enable(1); renderer.render(scene, camera); } };
  { // the pads, and one of every effect, are seen once, so that none has to be set up in the middle of a race
    race = new Race(rules, walls, { challenge }); race.racers.forEach((r, n) => { if (others[n]) put(others[n], r); }); layPads(race); if (tours.length) seeTour(); else follow(0, true); track.update(0, camera.position);
    const all = new THREE.Group(); all.position.copy(camera.position).add(new THREE.Vector3(0, -30, 0)); scene.add(all); const seen = []; for (const id of [...RING.slice(1), SLOWED, SPARKS, SNOWY, ICY]) for (const e of R.effects[id] ?? []) if (e.file) { const fx = await looseEffect(e.file, { once: true, lit: true }); all.add(fx.group); seen.push([e.file, fx]); }
    await warmUp(renderer, scene, camera, post?.renderTarget1 ?? null); draw(); all.removeFromParent(); for (const [f, fx] of seen) { fx.group.removeFromParent(); (spare.get(f) ?? spare.set(f, []).get(f)).push(fx); } }
  race = null; select().catch((e) => console.error('speeder', e));

  const busy = () => document.querySelector('#windows .game, #windows .dialog, #windows .loading');
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || busy()) return; if (phase === 'podium') { if (e.code === 'Enter' || e.code === 'Escape') finish(); return; } e.stopPropagation(); if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.code === 'Escape' && !e.repeat) return onExit();
    const k = KEYS[e.code]; if (k) down[k] = true; if (phase === 'tour' && !e.repeat) glide(); }, { ...on, capture: true });
  addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) down[k] = false; }, { ...on, capture: true }); addEventListener('blur', () => { for (const k of Object.keys(down)) down[k] = false; }, on);
  view.addEventListener('pointerdown', () => { if (phase === 'tour') glide(); }, on); view.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post?.setSize(innerWidth, innerHeight); }, on);

  const STEP = 1 / 60; let rest = 0; const input = { gas: false, brake: false, turn: 0 };
  function update(dt) {
    if (dead) return; dt = Math.min(dt, 0.1); const run = held ? 0 : dt; clock += run;
    if (race) {
      if (phase === 'tour') { if (clock >= (tours[tour].t ?? TOUR)) { clock = 0; const was = tours[tour]; if (++tour >= tours.length) { glide(); if (was.home) count(); } } if (phase === 'tour') seeTour(); }
      else if (phase === 'glide') { const k = Math.min(1, clock / GLIDE), s = k * k * (3 - 2 * k); follow(run, true); camera.position.lerpVectors(from.p, A.copy(camera.position), s); if (k >= 1) count(); }
      else if (phase === 'count') { follow(run); if (clock >= SECONDS) go(); }
      if (phase === 'race' || phase === 'home') {
        input.gas = !!down.gas; input.brake = !!down.brake; input.turn = (down.right ? 1 : 0) - (down.left ? 1 : 0); rest = Math.min(rest + run, 0.12); while (rest >= STEP) { race.step(STEP, input); rest -= STEP; }
        follow(run); hud.update(run, race.me, race.racers, race.time); const r = race.me;
        if (phase === 'race') gameSound('volume', engine.engine, 0.45 + 0.55 * Math.min(1, Math.abs(r.v) / TUNE.top)); if (scraping > 0 && (scraping -= run) <= 0) gameSound('stop', SCRAPE[1]); else if (r.scrape > 0.15 && Math.abs(r.v) > 8 && phase === 'race') { gameSound('play', SCRAPE[1]); scraping = 0.3; }
        if (phase === 'home' && (late += run) > 4.5) honour();
      }
      if (phase !== 'podium') for (const r of race.racers) {
        const x = r.show; if (!x) continue; put(x, r); const still = phase !== 'race' && phase !== 'home'; if (still && !x.one && (r.wait -= run) <= 0) { x.once(`idle${1 + Math.floor(Math.random() * 3)}`); r.wait = 1 + Math.random() * 3; } x.steer(r, run);
        const fast = !still && r.v > 15 && !r.air; trail(x, GREEN, r.step > 0 && !r.super); trail(x, ORANGE, r.super); const under = r.kind === ENERGY ? RINGS : snowy && track.sky !== 'inside' ? FLAKES : DUST; for (const id of [RINGS, FLAKES, DUST]) trail(x, id, fast && id === under); if (x.tag) { x.tag.visible = phase === 'race' && camera.position.distanceToSquared(A.set(r.x, r.y + 4, r.z)) > 110; x.tag.position.set(r.x, r.y + 4.6, r.z); x.tag.material.map = placeTag[r.place - 1].map; }
      }
      wander.value = (wander.value + 0.3 * run) % 1; for (const p of pads) { showPad(p, p.d.off <= 0); if (p.root.position.distanceToSquared(camera.position) < 200 * 200) p.arrows?.update(run); }
    } else if (tours.length) { if (clock >= (tours[tour].t ?? TOUR)) { clock = 0; tour = (tour + 1) % tours.length; } seeTour(); }
    for (const x of racers) x.update(run);
    for (const it of [...loose]) { if (!it.fx) continue; it.fx.update(run); if ((it.left -= run) < 0 || it.fx.over) { loose.delete(it); it.holder.removeFromParent(); it.fx.group.removeFromParent(); spare.get(it.file)?.push(it.fx); } }
    for (const x of racers) for (const l of x.fx.values()) for (const t of l) t.fx?.update(run); for (const t of [...fading]) { t.fx.update(run); if ((t.left -= run) < 0) { fading.delete(t); t.fx.dispose(); t.holder.removeFromParent(); } }
    fadeFlash(run); track.update(run, camera.position, race && phase !== 'tour' && phase !== 'podium' ? spot.set(race.me.x, race.me.y + 1, race.me.z) : camera.position);
    const now = track.areaOf(camera.position, 'sound'); if (now !== ambience) { if (ambience) gameSound('stop', ambience); ambience = now; if (now) gameSound('play', now); }
    draw();
  }
  function dispose() {
    if (dead) return; dead = true; quit.abort(); closePick(); hud?.remove(); view.remove(); allGameSounds('stop'); for (const x of new Set([...others, ...racers])) x.close(); for (const it of loose) it.fx?.dispose(); for (const t of fading) t.fx.dispose(); for (const l of spare.values()) for (const x of l) x.dispose(); track.close();
    scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } if (o.isLight) o.shadow?.map?.dispose(); }); scene.environment?.dispose(); files.clear();
    post?.renderTarget1.dispose(); post?.renderTarget2.dispose(); for (const p of post?.passes ?? []) p.dispose?.(); post = null; renderer.toneMapping = before.mapping; renderer.toneMappingExposure = before.exposure;
  }
  return { update, dispose, camera, scene, track, down, finish, get hud() { return hud; }, get race() { return race; }, get racers() { return racers; }, get phase() { return phase; }, get ended() { return ended; }, get choose() { return choose; }, ride,
    act: { pause: (x = !held) => { held = x; if (phase === 'count') hud.hold(x); }, restart: start } };
}
