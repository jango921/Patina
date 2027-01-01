import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { applyTextures } from './textures.js';
import { play as playSound, playerSounds } from './audio.js';
import { passed } from './people.js';

// The real default Human (Jedi) avatar: one skinned glB built from the pack — the GR2
// skeleton (45 bones) + DME parts + the decoded locomotion AnimationClips. Every bone is
// driven by authentic Granny motion-capture (idle/walk/run/jump/fall): the float curves
// give the legs/feet/COG, and the normalized-quaternion curves (decoded via the nwn2mdk
// tables) give the spine, arms, neck and head. Matches the Avatar interface:
// { root, update(dt, speed, grounded) }.
// How much of an attack each bone takes while his legs go on running: bone mask Char_HumanMaleBody_UpperBodyCombat (BoneMasks.xml).
const UPPER = { spineLower: 1, spineUpper: 1, neck: 0.2, head: 0.4 };
for (const side of ['L_', 'R_']) for (const b of ['clavicle', 'shoulder', 'elbow', 'forearm', 'wrist', 'thumbA', 'thumbB', 'indexA', 'indexB', 'flipperA', 'flipperB', 'wield']) UPPER[side + b] = 1;

// like: another player instead, on the same bones and with the same animations as the one already loaded (others.js). He only starts an animation when he
// first needs it, as there may be many of them, and is heard from where he stands.
const strideAt = new WeakMap();
export async function loadCharacter(like = null) {
  if (like) return makeAvatar(like.rig(), like.bodies, 'other');
  const meta = await (await fetch('./assets/glb/char/character.json')).json();
  const gltf = await new GLTFLoader().loadAsync('./assets/glb/char/character.glb');
  const scene = gltf.scene;

  applyTextures(scene);
  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false;                 // skinned bounds move with the pose
      if (o.material) o.material.side = THREE.FrontSide;
    }
  });

  return makeAvatar(scene, null, meta.name, gltf.animations);
}
function makeAvatar(scene, known, name, animations) {
  const root = new THREE.Group(), lazy = !!known;
  root.add(scene);

  // Every clip keeps playing; states only move the blend weights, which always sum to 1.
  // (Interrupted cross-fades would otherwise leak the bind pose in or restart mid-stride.)
  const mixer = new THREE.AnimationMixer(scene);
  // Men and women have the same bones, but each their own proportions and their own animation for everything.
  const rest = (from) => { const list = []; from.traverse((o) => { if (o.isBone || scene.getObjectByName(o.name)?.isBone) list.push([o.name, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); }); return list; };
  const make = (animations, from) => ({ animations: [...animations], names: new Map(animations.map((c) => [c.name, c])), attacks: {}, rest: rest(from) });
  const bodies = known ?? { male: make(animations, scene) };
  const pose = (g) => { for (const [name, p, q, s] of bodies[g].rest) { const b = scene.getObjectByName(name); b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); } };
  if (lazy) pose('male');
  let gender = 'male', { attacks } = bodies.male, clips = {}, weight = {}, strides = {};
  const ONCE = /^(jump|land|flip|down|emo_.*)$/, GAIT = /^(walk|run|sprint)(_|$)/;
  const has = (n) => (lazy ? bodies[gender].names.has(n) : !!clips[n]);
  const ready = (n) => { if (lazy && !clips[n] && has(n)) start(bodies[gender].names.get(n), 0); return clips[n]; };
  let emote = null;                          // plays once while he stands still; moving ends it
  let current = 'idle', rate = 8;
  function start(c, w) {
    const a = clips[c.name] = mixer.clipAction(c).reset().play(); weight[c.name] = w; a.setEffectiveWeight(w);
    if (ONCE.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; }
    if (GAIT.test(c.name)) { strides[c.name] = strideOf(c); a.setEffectiveTimeScale(0); }        // moved on by hand, below
  }
  // ---- stride ---- Walk, run and sprint keep step with each other, so that a change of pace or weapon does not start the stride anew: that would
  // cross his legs, and jerk whatever he holds. Where in a clip the left foot leads is read off the clip itself. The keeping in step is ours.
  let stride = 0;                            // 0..1, 0 when his left foot leads
  function strideOf(clip) {
    if (strideAt.has(clip)) return strideAt.get(clip);
    const own = new Map(clip.tracks.map((t) => [t.name, t.createInterpolant()])), at = new THREE.Matrix4(), sum = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const ahead = (name, t) => {
      sum.identity();
      for (let b = scene.getObjectByName(name); b?.isBone; b = b.parent) {
        const P = own.get(b.name + '.position')?.evaluate(t), Q = own.get(b.name + '.quaternion')?.evaluate(t);
        sum.premultiply(at.compose(P ? p.fromArray(P) : b.position, Q ? q.fromArray(Q) : b.quaternion, one));
      }
      return p.setFromMatrixPosition(sum).z;
    };
    let s = 0, c = 0; const N = 32;
    for (let i = 0; i < N; i++) { const t = i / N, d = ahead('L_ankle', t * clip.duration) - ahead('R_ankle', t * clip.duration); s += d * Math.sin(2 * Math.PI * t); c += d * Math.cos(2 * Math.PI * t); }
    const at0 = ((Math.atan2(s, c) / (2 * Math.PI)) + 1) % 1; strideAt.set(clip, at0); return at0;
  }
  const inClip = (n, at) => ((at + strides[n]) % 1) * clips[n].getClip().duration;
  function walkOn(dt) {
    let w = 0, pace = 0;
    for (const n in strides) if (weight[n] > 1e-3) { w += weight[n]; pace += weight[n] / clips[n].getClip().duration; }
    if (w) stride = (stride + dt * pace / w) % 1;
    for (const n in strides) clips[n].time = inClip(n, stride);
  }
  const play = (name, fade) => {
    if (current === name || !ready(name)) return;
    if (GAIT.test(name)) { if (!Object.keys(strides).some((n) => weight[n] > 0.01)) stride = (1 - strides[name]) % 1; }      // sets off with the clip's first picture
    else if (ONCE.test(name) || weight[name] < 0.01) clips[name].reset().play();
    // AnimationTransitionRules.xml: 0.3 s from run to sprint, run to walk and walk to stand; 0.2 s otherwise
    const slow = (current.startsWith('run') && /^(sprint|walk)/.test(name)) || (current.startsWith('walk') && name.startsWith('idle'));
    current = name; rate = 3 / (slow ? 0.3 : fade);
  };
  const startAll = () => { for (const c of bodies[gender].animations) if (!lazy || c.name === current) start(c, +(c.name === current)); };
  startAll();

  // Footsteps: the moments a foot touches the floor are marked in the game's own animation data.
  const sounds = (n) => (lazy && !api.near ? [] : playerSounds(gender)?.[n] ?? []), from = () => { const { x, y, z } = root.position; return [x, y + 0.5, z]; };
  const sound = (id) => playSound(id, lazy ? { at: from } : undefined);
  const now = (n) => { for (const e of sounds(n)) sound(e.sound); };
  const heard = {};
  let stance = null;                         // with a lightsaber out he stands and runs differently
  const as = (n) => (stance && has(`${n}_${stance}`) ? `${n}_${stance}` : n);
  // ---- attacks ---- laid over whatever he does, after the rules of AnimationTransitionRules.xml: played once, 0.2 s in and out; walking or
  // running only the upper body takes part (0.25 s out); setting off or jumping ends one begun standing; no new one before the last is over.
  // That the easing out ends with the animation, and its shape (smooth), are ours.
  const acts = [], held = [];                  // those running; the bones' places without them (attacks: kind -> animations)
  const smooth = (x) => { const u = Math.min(1, Math.max(0, x)); return u * u * (3 - 2 * u); };
  const spot = new THREE.Vector3(), turn = new THREE.Quaternion();
  const letGo = () => { for (const h of held) h.bone[h.prop].copy(h.was); held.length = 0; };
  const endActs = () => { for (const a of acts) a.cut ??= a.t; };
  function overlay(dt) {
    for (const a of [...acts]) {
      const from = a.t; a.t += dt;
      if (!a.upper && current !== a.during && !current.startsWith('idle')) a.cut ??= from;
      for (const e of sounds(a.name)) for (const t of e.times) if (a.cut == null && (t ? t > from && t <= a.t : from <= 0 && a.t > 0)) sound(e.sound);
      const w = smooth((a.t + a.lead) / (a.lead || 0.2)) * smooth((a.length - a.t) / (a.upper ? 0.25 : 0.2)) * (a.cut == null ? 1 : smooth(1 - (a.t - a.cut) / 0.2));
      if (a.t >= a.length || (a.cut != null && a.t - a.cut >= 0.2)) { acts.splice(acts.indexOf(a), 1); continue; }
      for (const { bone, prop, at } of a.tracks) {
        const k = w * (a.upper ? UPPER[bone.name] ?? 0 : 1); if (!k) continue;
        if (!held.some((h) => h.bone === bone && h.prop === prop)) held.push({ bone, prop, was: bone[prop].clone() });
        const v = at.evaluate(Math.max(0, a.t));
        if (prop === 'quaternion') bone.quaternion.slerp(turn.fromArray(v), k); else bone.position.lerp(spot.fromArray(v), k);
      }
    }
  }
  let airborne = 0, landing = Infinity;      // seconds since touchdown; Infinity = not landing
  let second = false;                        // on his second jump
  const bound = new Map();                   // an attack's animation on his own bones
  const onBones = (clip) => bound.get(clip) ?? bound.set(clip, clip.tracks.map((t) => { const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name); return { bone: scene.getObjectByName(nodeName), prop: propertyName, at: t.createInterpolant() }; }).filter((t) => t.bone)).get(clip);
  let bare = null;
  const api = {
    root, scene, name, mixer, bodies, near: false, down: false,      // down: knocked out
    // The bones alone, for another player.
    rig() {
      if (!bare) { bare = cloneRig(scene); const seen = []; bare.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) seen.push(o); }); seen.forEach((o) => o.removeFromParent()); }
      return cloneRig(bare);
    },
    get clips() { return clips; }, get gender() { return gender; },
    // Fetches what a body needs; setBody then changes to it at once, so that it can happen together with the change of clothes.
    async readyBody(g) {
      if (bodies[g]) return;
      const { scene: own, animations } = await new GLTFLoader().loadAsync('./assets/glb/char/character_female.glb');
      bodies[g] ??= make(animations, own);
    },
    setBody(g) {
      if (g === gender || !bodies[g]) return;
      letGo(); acts.length = 0; emote = null; mixer.stopAllAction();
      gender = g; ({ attacks } = bodies[g]); clips = {}; weight = {}; strides = {};
      pose(g);
      if (!bodies[g].names.has(current)) current = 'idle';
      startAll();
      heard.clip = null; mixer.update(0);
    },
    update(dt, speed, grounded, sprinting = speed > 8.4) {
      // pick a clip from movement state
      if (api.down && has('down')) play('down', 0.1);
      else if (!grounded) {
        airborne += dt; landing = Infinity;
        // a short launch pose, then the falling loop if we stay in the air
        if (second && airborne <= 0.65) play(has('flip') ? 'flip' : 'jump', 0.07);
        else play(airborne > 0.65 && has('fall') ? 'fall' : 'jump', 0.12);
      } else {
        if (airborne > 0.2) { landing = 0; now('land'); }       // ignore tiny drops off steps
        airborne = 0; second = false;
        landing += dt;
        // moving cancels the landing; the grace period covers skidding to a stop
        if ((speed > 3.2 && landing > 0.15) || landing > (clips.land?.getClip().duration ?? 0)) landing = Infinity;
        if (sprinting && speed > 3.2) play(as('sprint'), 0.2);
        else if (speed > 3.2) play(as('run'), 0.2);
        else if (landing < Infinity) play('land', 0.08);
        else if (speed > 0.4) play(as('walk'), 0.2);
        else if (emote && !(current === emote && clips[emote].time >= clips[emote].getClip().duration - 0.05)) play(emote, 0.2);
        else { emote = null; play(as('idle'), 0.25); }
        if (speed > 0.4) emote = null;
      }
      // Clips play at their authored rate; player.js moves at the speeds they were made for.
      const k = 1 - Math.exp(-rate * dt);
      for (const n in clips) {
        const to = n === current ? 1 : 0; weight[n] = Math.abs(to - weight[n]) < 1e-3 ? to : weight[n] + (to - weight[n]) * k;      // all the way, else it is worked out for ever
        clips[n].setEffectiveWeight(weight[n]);
      }
      walkOn(dt); letGo(); mixer.update(dt); overlay(dt);
      const step = grounded && sounds(current.split('_')[0]), t = clips[current]?.time ?? 0;
      if (step && current !== 'land' && weight[current] > 0.3 && heard.clip === current) for (const e of step) if (passed(e.times, heard.time, t)) sound(e.sound);
      heard.clip = current; heard.time = t;
    },
    emote(name) { if (ready('emo_' + name)) { emote = 'emo_' + name; if (current === emote) clips[emote].reset().play(); } },
    jumped() { emote = null; now('jump'); },
    doubleJumped() { now('jump'); second = true; airborne = 0; },
    setStance(kind) { stance = kind; endActs(); },
    stopAttack() { acts.length = 0; },
    // One of the attacks of this kind of weapon, each as likely as the others (their weights in AnimationGroups.xml are equal), or the one asked for.
    // Gives its number, or -1 if one is still going.
    // lead: seconds he takes to raise the gun to the attack's first picture before it starts; its time counts from there.
    attack(kind, lead = 0, n = null) {
      const list = attacks[kind]; if (!list || acts.some((a) => a.cut == null)) return -1;
      emote = null;
      n = (n ?? Math.floor(Math.random() * list.length)) % list.length;
      acts.push({ ...list[n], tracks: onBones(list[n].clip), t: -lead, lead, cut: null, upper: /^(walk|run|sprint)/.test(current), during: current });
      return n;
    },
    addAttacks(list, g = 'male') {
      const { attacks } = bodies[g];
      for (const c of list) (attacks[c.name.split('_')[1]] ??= []).push({ name: c.name, length: c.duration, clip: c });
    },
    get acting() { return acts.map((a) => ({ name: a.name, t: a.t, upper: a.upper, cut: a.cut })); },
    addClips(list, g = 'male') { bodies[g].animations.push(...list); for (const c of list) bodies[g].names.set(c.name, c); if (g === gender) for (const c of list) start(c, 0); },
  };
  return api;
}
