// Shows a Lightsaber Duel: the original places, fighters, filmed cameras, effects and sounds (tools/build-duel.mjs). What happens is decided by rules.js: here against a master,
// on the server (server/duel.mjs) between two players; both send the same events.
// Both fighters stand on the same spot, the second turned round: the distance between them is in the animations, and so are the cameras.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyTextures } from '../textures.js';
import { buildSky } from '../sky.js';
import { fadeFlash, flash, setRoomLight } from '../roomlight.js';
import { createPost } from '../post.js';
import { breathe, warmUp } from '../slowly.js';
import { looseEffect } from '../effects.js';
import { addSounds, allGameSounds, gameSound } from '../audio.js';
import { armMaster, duelist } from '../looks.js';
import { Duel, KEYS } from './rules.js';
import { createHud } from './hud.js';

const json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error('missing ' + f); return r.json(); }), gltf = new GLTFLoader(), files = new Map();
const load = (f) => files.get(f) ?? files.set(f, gltf.loadAsync('./assets/glb/' + f).catch((e) => { files.delete(f); throw e; })).get(f);
let table = null; export const duels = () => table ??= json('./assets/duel/duel.json').catch((e) => { table = null; throw e; });
const WIDE = 65;                                           // degrees across the screen: ld_fov_degrees in CloneWars.exe
const READY = 5001, WIN = 5002, LOSE = 5003, INTRO = 5004, STAND = 5005, TIE = [5021, 5022], SHOW = 6005;          // numbers of animations, and of one camera
const RIGHT = 1260, WRONG = 1106;                          // sounds of the own keys
const MIX = 0.12, BACK = 0.5;                              // s: from one movement to the next, and of the camera's way back. Ours

// foe: null against a master; between players the line to the server: { find(), ready(), key(k), leave(), on(f) }
export async function createDuel({ renderer, stage, challenge = null, name, line = null, samples = null, shadows = 2048, gamma = 1, onProgress = () => {}, onExit = () => {}, onEnd = () => {}, onLeft = () => {} }) {
  const D = await duels(), before = { mapping: renderer.toneMapping, exposure: renderer.toneMappingExposure }, quit = new AbortController(), on = { signal: quit.signal };
  const view = document.createElement('div'); view.className = 'tdview'; document.body.append(view);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.25, 6000), ring = new THREE.Group(); ring.rotation.y = stage.turn; scene.add(ring);
  const lens = () => { camera.aspect = innerWidth / innerHeight; camera.fov = 2 * Math.atan(Math.tan(WIDE * Math.PI / 360) / camera.aspect) * 180 / Math.PI; camera.updateProjectionMatrix(); }; lens();
  let dead = false, ended = false, post = null, hud = null, sky = null, fighters = [], me = 0, duel = null, clock = 0, phase = 'show', left = 0, went = null, held = false;
  const played = [], loose = new Set(), spare = new Map(), around = [];

  // ---- the place ----
  const place = await json(`./assets/duel/${stage.arena}.scene.json`), models = [...new Set(place.pieces.map((p) => p.glb))]; let done = 0;
  await addSounds('./assets/audio-duel.json');
  const got = new Map(), next = async () => { for (let g; (g = models.pop());) { try { got.set(g, await gltf.loadAsync('./assets/glb/' + g)); } catch (e) { console.warn('failed', g, e); } onProgress(0.6 * ++done / (done + models.length)); } }; await Promise.all(Array.from({ length: 6 }, next));
  sky = await buildSky(scene, (await json('./assets/veranda.scene.json')).sky, renderer); sky.setIndoor(place.light.sky); sky.setShadows(shadows); renderer.toneMappingExposure *= gamma; await setRoomLight(place.light);
  const arena = new THREE.Group(), box = new THREE.Box3(); scene.add(arena); let n = 0;
  for (const p of place.pieces) {
    const g = got.get(p.glb); if (!g) continue; if (++n % 12 === 0) await breathe();
    const it = g.scene.clone(); it.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    it.position.set(...p.position); it.rotation.set(...p.rotation, 'YXZ'); it.scale.setScalar(p.scale ?? 1); it.name = p.name; applyTextures(it, { indoor: true }); arena.add(it); it.updateMatrixWorld(true);
    if (!/^Coruscant_|Facade|_Buckets$/.test(p.name)) box.expandByObject(it);
    for (const e of p.effects ?? []) looseEffect(e.file).then((fx) => {
      if (dead) return fx.dispose(); const holder = new THREE.Group(); holder.position.set(...e.position); holder.rotation.set(e.pitch, e.yaw, e.roll, 'YXZ'); (it.getObjectByName(e.bone) ?? it).add(holder); holder.add(fx.group); around.push(fx);
      for (const m of fx.group.children) if (m.material.uniforms?.wide) m.material.uniforms.wide.value = 1;          // as in the same rooms of the Temple
    }).catch((x) => console.warn('effect', e.file, x));
  }
  sky.fit(box);

  // ---- the cameras ---- their clips move the bone "camera"; Granny's look along +z
  const film = await load('duel/cameras.glb'), rig = film.scene.clone(); ring.add(rig); const eye = rig.getObjectByName('camera'), shots = new THREE.AnimationMixer(rig), about = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  const rest = { p: new THREE.Vector3(-6, 1.2, 0), q: new THREE.Quaternion() }; { const m = new THREE.Matrix4().lookAt(rest.p, new THREE.Vector3(0, 1.2, 0), new THREE.Vector3(0, 1, 0)); rest.q.setFromRotationMatrix(m); ring.updateMatrixWorld(true); rest.p.applyMatrix4(ring.matrixWorld); rest.q.premultiply(ring.quaternion); }
  const shot = { on: false, back: false, left: 0, home: 1, p: new THREE.Vector3(), q: new THREE.Quaternion() }, S = new THREE.Vector3();
  function shoot(id, back = false, long = 0) {
    const clip = film.animations.find((c) => c.name === D.cameras[id]); if (!clip) return 0;
    shots.stopAllAction(); const a = shots.clipAction(clip); a.reset(); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play(); shot.on = true; shot.back = back; shot.left = Math.max(clip.duration, long); return clip.duration;
  }
  const home = (soft) => { if (shot.on && soft) { shot.p.copy(camera.position); shot.q.copy(camera.quaternion); shot.home = 0; } else if (!soft) shot.home = 1; shot.on = false; };
  const filmed = (group, flip) => { const f = D.film[group]; return f ? shoot(flip ? f.flip ?? f.anim : f.anim, f.back) : 0; };
  function look(dt) {
    if (shot.on) { shots.update(dt); rig.updateMatrixWorld(true); eye.matrixWorld.decompose(camera.position, camera.quaternion, S); camera.quaternion.multiply(about); if ((shot.left -= dt) <= 0 && phase === 'fight') home(shot.back); return; }
    shot.home = Math.min(1, shot.home + dt / BACK); const k = shot.home * shot.home * (3 - 2 * shot.home); camera.position.lerpVectors(shot.p, rest.p, k); camera.quaternion.slerpQuaternions(shot.q, rest.q, k);
  }

  // ---- effects on a fighter ----
  const bone = (root, called) => { let b = null; if (called) root.traverse((o) => { if (!b && o.name.toLowerCase() === called.toLowerCase()) b = o; }); return b ?? root; };
  async function effect(who, def, till) {
    const once = !!def.once || till === undefined, pool = spare.get(def.file) ?? spare.set(def.file, []).get(def.file), holder = new THREE.Group(), it = { holder, fx: null, once, file: def.file, left: once ? 8 : till, after: 1.5 }; loose.add(it);
    holder.position.set(...def.at); holder.rotation.set(def.turn[1], def.turn[0], def.turn[2], 'YXZ'); holder.scale.setScalar(def.scale); bone(who.scene, def.bone).add(holder);
    if (def.stay || def.world) scene.attach(holder);
    let fx = once ? pool.pop() : null; if (fx) fx.restart(); else fx = await looseEffect(def.file, { once, lit: true }); if (dead || !loose.has(it)) return fx.dispose(); it.fx = fx; holder.add(fx.group);
  }
  function drop(it) { loose.delete(it); it.holder.removeFromParent(); if (!it.fx) return; it.fx.group.removeFromParent(); if (it.once) spare.get(it.file).push(it.fx); else it.fx.dispose(); }
  const spot = new THREE.Vector3();
  function mark(who, m) {
    if (m.sound) gameSound('play', m.sound); if (m.fx !== undefined) effect(who, D.effects[m.fx], m.to === undefined ? undefined : m.to - m.t).catch((e) => console.warn('effect', e));
    if (m.light) { const l = m.light; bone(who.scene, l.bone).localToWorld(spot.set(...l.at)); flash(spot, l.color.map((c) => c * l.power), l.far, l.long); }
  }

  // ---- the fighters ----
  async function fighter(who) {
    let body, scene3, set, close, move;
    if (who.master) {
      const f = who.master; set = D.fighters[f.actor]; const g = await load('duel/' + set.glb); body = new THREE.Group(); scene3 = g.scene; body.add(scene3);
      if (!scene3.userData.dressed) { scene3.userData.dressed = true; applyTextures(scene3, { indoor: true }); scene3.traverse((o) => { o.frustumCulled = false; if (o.isMesh) o.castShadow = true; }); }
      const arms = await armMaster(scene3, f.sabers); move = arms.move; close = arms.close;
    } else { const d = await duelist(who.look, who.gender); body = d.root; scene3 = d.scene; set = D.fighters[`${d.gender}_${d.kind}`] ?? D.fighters[`${d.gender}_standard`]; move = d.move; close = d.close; }
    const clips = new Map(), read = async (f) => { for (const c of (await load(`duel/${f}.glb`)).animations) if (!clips.has(c.name)) clips.set(c.name, c); }; await Promise.all(set.packs.map(read));
    const wanted = Object.values(set.clips).flat().map(([, c]) => c); if (who.master && wanted.some((c) => !clips.has(c))) await read(who.master.actor + '_own');
    { const has = new Set(); scene3.traverse((o) => has.add(o.name)); for (const [k, c] of clips) if (c.tracks.some((t) => !has.has(t.name.split('.')[0]))) clips.set(k, new THREE.AnimationClip(c.name, c.duration, c.tracks.filter((t) => has.has(t.name.split('.')[0])))); }          // some move a bone that this figure does not have
    const mixer = new THREE.AnimationMixer(scene3); let now = null;
    const it = {
      who, body, scene: scene3, left: 0, long: 0, marks: [], t: 0,
      // Plays one animation once, or over and over; mix: seconds from the one before. Returns its length.
      play(group, { loop = false, mix = MIX } = {}) {
        const all = set.clips[group]; if (!all?.length) { console.warn('no animation', group); return 0; } const [slot, called] = all[Math.floor(Math.random() * all.length)], clip = clips.get(called); if (!clip) { console.warn('no animation', called); return 0; }
        const a = mixer.clipAction(clip); a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.play();
        if (now && now !== a) { if (mix) now.crossFadeTo(a, mix, false); else now.stop(); } now = a; it.t = 0; it.long = clip.duration; it.marks = loop ? [] : [...D.tracks[set.marks[slot]] ?? []].sort((x, y) => x.t - y.t); return clip.duration;
      },
      update(dt) { mixer.update(dt); it.t += dt; while (it.marks.length && it.marks[0].t <= it.t) mark(it, it.marks.shift()); move(dt); },
      close() { mixer.stopAllAction(); mixer.uncacheRoot(scene3); body.removeFromParent(); close(); },
      files: () => Object.entries(set.marks).filter(([slot]) => Object.entries(set.clips).some(([g, l]) => l.some(([s]) => s === slot) && (g < 5033 || g >= 6200 || stage.moves.flat().some((m) => m === +g || m + 1 === +g)))).flatMap(([, t]) => D.tracks[t]).filter((m) => m.fx !== undefined && (m.to === undefined || D.effects[m.fx].once)).map((m) => D.effects[m.fx].file),
    };
    return it;
  }
  async function enter(list) {
    const now = await Promise.all(list.map(fighter)); if (dead) { now.forEach((f) => f.close()); return; }
    fighters.forEach((f) => f.close()); fighters = now;
    now.forEach((f, i) => { f.body.rotation.y = i ? Math.PI : 0; ring.add(f.body); f.play(STAND, { loop: true, mix: 0 }); });
    for (const file of new Set(now.flatMap((f) => f.files()))) { const pool = spare.get(file) ?? spare.set(file, []).get(file); if (!pool.length) pool.push(await looseEffect(file, { once: true, lit: true })); }
  }

  // ---- how it goes ----
  const own = { name, look: null, gender: null };
  function show() { phase = 'show'; hud.pressKey(true); fighters.forEach((f) => f.play(STAND, { loop: true, mix: 0 })); left = shoot(SHOW); }
  function start() { if (phase !== 'show' || !fighters[1]) return; hud.pressKey(false); entrance(0); }
  function entrance(i) {
    phase = i ? 'second' : 'first'; const f = fighters[i], group = f.who.master?.entrance ?? INTRO; fighters[1 - i].play(STAND, { loop: true, mix: 0 }); left = Math.max(f.play(group, { mix: 0 }), filmed(group, i === 1)); hud.enter(f.who.name);
    if (f.who.master) gameSound('play', f.who.master.say.enter);
  }
  function fight() { phase = 'fight'; home(false); fighters.forEach((f) => f.play(READY, { loop: true, mix: 0 })); hud.begin(); if (line) hud.waiting(true); ready(); }
  const ready = () => (line ? line.ready() : duel.ready(0));
  const calm = (soft) => fighters.forEach((f) => f.play(READY, { loop: true, mix: soft ? MIX : 0 }));
  const after = (s, then) => { left = s; went = then; };
  // both strike or tie; then both say that they have seen it
  function clash(groups, group, flip) { const long = Math.max(...fighters.map((f, i) => f.play(groups[i]))), cam = filmed(group, flip), soft = !!D.film[group]?.back; after(Math.max(long, soft ? 0 : cam), () => { home(soft); calm(soft); ready(); }); }
  const pose = (winner) => { fighters.forEach((f, i) => f.play(i === winner ? WIN : LOSE)); filmed(WIN, winner === 1); };
  const voice = (what) => { const m = fighters[1]?.who.master; if (m) gameSound('play', m.say[what]); };
  const HEARD = {
    set(e) { hud.waiting(false); home(false); calm(false); hud.set(e.n); },
    bout(e) { hud.waiting(false); hud.bout(e.keys, e.special); },
    key(e) { if (e.p === me) gameSound('play', e.ok ? RIGHT : WRONG); hud.key(e.p, e.ok, e.n); },
    won(e) { hud.over(e.p, e.points); const g = [0, 1].map((i) => (i === e.p ? e.move : e.move + 1)); clash(g, e.move, e.p === 1); },
    tie() { hud.over(null); clash(TIE, TIE[0], false); },
    'set-won'(e) { hud.setOver(e.p, e.sets); pose(e.p); voice(e.p ? 'won' : 'lost'); },
    over(e) { went = null; hud.gameOver(e.p, e.failed[me]); pose(e.p); voice(e.p ? 'won' : 'lost'); HEARD.result = e.result ?? e.results[me]; },
    end() { finish(); },
    left(e) { if (ended) return; ended = true; hud.quiet(); allGameSounds('stop'); onLeft(e.p === me ? null : fighters[1 - me]?.who.name); },
  };
  function finish() { if (ended) return; ended = true; hud.quiet(); allGameSounds('stop'); onEnd(HEARD.result); }
  function heard(e) { if (!dead) HEARD[e.t]?.(e); }
  function begin() {
    ended = false; clock = 0; went = null; duel = line ? null : new Duel(stage, { challenge, tell: heard }); for (const id of D.places[stage.arena].sounds) gameSound('play', id); show();
  }

  // ---- the line, between two players ---- one waits in the arena, alone, until somebody else chooses the same stage
  async function matched(e) {
    me = e.you; const list = e.who.map((w) => ({ name: w.name, look: w.look, gender: w.gender })); hud.waiting(false); hud.remove(); hud = null;
    const [h] = await Promise.all([createHud({ me, names: list.map((w) => w.name), memory: false }), enter(list)]); if (dead) return h.remove(); hud = h;
    if (pending) { const p = pending; pending = null; return heard(p); } begin();
  }
  let pending = null;
  const news = (e) => { if (dead) return; if (e.t === 'match') matched(e).catch((x) => { console.error('duel', x); if (!dead) onLeft(null); }); else if (e.t === 'lost') { if (!ended) { ended = true; hud?.quiet(); onLeft(null); } } else if (!hud) pending = e; else heard(e); };

  await enter(line ? [own] : [own, { name: stage.foe.name, master: stage.foe }]); onProgress(0.85);
  hud = await createHud({ me: 0, names: [name, stage.foe?.name ?? ''], memory: challenge === 'Memory' });
  post = samples ? createPost(renderer, scene, camera, samples) : null; post?.setBloom(0.15 + 0.17 * place.light.sky.bloom);
  const draw = () => (post ? post.render() : renderer.render(scene, camera));
  if (line) { phase = 'alone'; shoot(SHOW); hud.waiting(true); for (const id of D.places[stage.arena].sounds) gameSound('play', id); line.on(news); } else begin();
  { // one of every effect is seen once, out of the way, so that none has to be set up in the middle of a duel
    const all = new THREE.Group(); all.position.set(0, -50, 0); for (const l of spare.values()) for (const x of l) all.add(x.group); scene.add(all); look(0); sky.update(0, camera); await warmUp(renderer, scene, camera, post?.renderTarget1 ?? null); draw(); for (const l of spare.values()) for (const x of l) x.group.removeFromParent(); all.removeFromParent(); }
  if (line) line.find();

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#windows .game, #windows .dialog, #windows .loading')) return; e.stopPropagation(); if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return;
    if (e.code === 'Escape') return onExit(); if (phase === 'show') return start();
    const k = KEYS[e.code]; if (k && phase === 'fight') (line ? line.key(k) : duel.press(0, k));
  }, { ...on, capture: true });
  view.addEventListener('pointerdown', () => { if (phase === 'show') start(); }, on); view.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  addEventListener('resize', () => { lens(); post?.setSize(innerWidth, innerHeight); }, on);

  function update(dt) {
    if (dead) return; dt = Math.min(dt, 0.1); const run = held ? 0 : dt;
    if (left > 0 && (left -= run) <= 0) {
      if (phase === 'show' && line) start();               // nobody keeps the other waiting
      else if (phase === 'first') entrance(1); else if (phase === 'second') fight(); else if (phase === 'fight') { const f = went; went = null; f?.(); }
    }
    if (phase === 'fight' && duel) { clock += run * 1000; duel.tick(clock); if (dead) return; }
    for (const f of fighters) f.update(run); look(run); fadeFlash(run); sky.update(run, camera);
    for (const x of around) x.update(run);
    for (const it of [...loose]) { if (!it.fx) continue; it.fx.update(run); it.left -= run; if (it.once ? it.fx.over || it.left < 0 : it.left < 0) { if (!it.once && it.after > 0) { it.fx.close(); it.after -= run; } else drop(it); } }
    draw();
  }
  function dispose() {
    if (dead) return; dead = true; quit.abort(); line?.leave(); hud?.remove(); view.remove(); allGameSounds('stop'); fighters.forEach((f) => f.close());
    for (const it of [...loose]) { it.fx?.dispose(); it.holder.removeFromParent(); } for (const l of spare.values()) for (const x of l) x.dispose(); for (const x of around) x.dispose();
    scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) m.dispose(); } if (o.isLight) o.shadow?.map?.dispose(); }); scene.environment?.dispose();
    post?.renderTarget1.dispose(); post?.renderTarget2.dispose(); for (const p of post?.passes ?? []) p.dispose?.(); post = null; renderer.toneMapping = before.mapping; renderer.toneMappingExposure = before.exposure;
  }
  return { update, dispose, camera, scene, get hud() { return hud; }, get phase() { return phase; }, get duel() { return duel; }, get fighters() { return fighters; }, get me() { return me; }, get ended() { return ended; }, heard, start,
    act: { pause: (x = !held) => { held = x; }, restart: begin } };
}
