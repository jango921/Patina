// A ground battle as one sees and hears it. What happens is decided in rules.js, who stands where in places.js; models and clips are the game's (tools/foes.mjs).
// The look follows recordings of the original (see rules.js): a bar over each enemy, green for what is left and red for what is gone, which stays over the fallen; golden numbers for hits, with "!!" for critical ones,
// red ones for what the player takes, green for health and blue for power; the fallen lie there for a while; the compass at the top, "knocked out" with the original's own window.
// Every player fights his own enemies: they are not shared with others on the same planet (in the original they were).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { applyTextures } from '../textures.js';
import { asLabel } from '../post.js';
import { lettered } from '../people.js';
import { readyShot, shoot } from '../effects.js';
import { play, readySounds } from '../audio.js';
import { closeWindow, openWindow, runMovie } from '../windows.js';
import { credits, earn, pay } from '../store.js';
import { gain } from '../classes.js';
import { label } from '../text.js';
import { heard } from '../chat.js';
import { Field, KINDS, VOICES } from './rules.js';
import { PLACES, SAFE } from './places.js';
import { setVitals } from './vitals.js';

const NEAR = 75, FAR = 95, BOLT = 40, REVIVE = 50, XP = 5;         // from where on someone is drawn, until where; metres a second of a shot; credits to go on at once (ours: what the server asked is lost); experience of the battle class for each credit (that fights give some is in the original's guide, how much is ours)
const SHOUTS = [50488, 50489, 50490, 51157, 51158, 51159, 51160, 51161];      // what they call, from the game's texts
const COLORS = { dealt: '#ffc81e', taken: '#ff4a1e', health: '#3dff3d', power: '#3db4ff' };
const loader = new GLTFLoader(), files = new Map(), load = (f) => files.get(f) ?? (files.set(f, loader.loadAsync('./assets/glb/' + f)), files.get(f));

function bar() {
  const left = { value: 1 }, m = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false })); asLabel(m);
  const own = m.material.onBeforeCompile; m.material.onBeforeCompile = (s) => { own(s); s.uniforms.left = left; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vAt;\nvoid main() { vAt = uv;'); s.fragmentShader = 'uniform float left; varying vec2 vAt;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = (vAt.x < left ? vec3(.28, .62, .05) : vec3(.85, .13, .03)) * (.75 + .5 * vAt.y);'); };
  m.material.customProgramCacheKey = () => 'cwaBar'; m.left = left; m.scale.set(1.3, 0.085, 1); return m;
}

export async function createBattle({ room, scene, player, camera }) {
  const { manifest, octree } = room, { world } = manifest, groups = PLACES[room.id] ?? [], start = manifest.spawn.position;
  const [data, raw] = await Promise.all([fetch('./assets/worlds/foes.json').then((r) => r.json()), fetch(`./assets/worlds/${room.id}.heights.bin`).then((r) => r.arrayBuffer())]);
  const H = new Int16Array(raw), [P, Q] = world.wide, at = (p, q) => { const v = H[p * Q + q]; return v === -32768 ? null : v / 100; };
  const terrain = (x, z) => {
    const u = (x - world.x[0]) / world.step, v = (z - world.z[0]) / world.step, p = Math.floor(u), q = Math.floor(v); if (p < 0 || q < 0 || p >= P - 1 || q >= Q - 1) return null;
    const a = at(p, q), b = at(p + 1, q), c = at(p, q + 1), d = at(p + 1, q + 1); if (a === null || b === null || c === null || d === null) return null; const s = u - p, t = v - q; return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
  };
  // What is built on it (the floors of the airfield, the bunkers) lifts them: looked up once for each square metre, as soon as the solid things there are known, which is only so near the player.
  const lifts = new Map(), down = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), LIFT = 2.2;
  const ground = (x, z) => {
    const y = terrain(x, z); if (y === null) return null; const key = Math.floor(x) * 65536 + Math.floor(z); let l = lifts.get(key);
    if (l === undefined && Math.hypot(x - me.x, z - me.z) < 45) {
      const a = Math.floor(x) + 0.5, b = Math.floor(z) + 0.5, t = terrain(a, b); if (t === null) return y; down.origin.set(a, t + LIFT + 0.3, b); const hit = octree.rayIntersect(down);
      if (hit) { l = t + LIFT + 0.3 - hit.distance - t; if (l < 0.12 || l > LIFT) l = 0; lifts.set(key, l); }
    }
    return y + (l ?? 0);
  };
  const ray = new THREE.Ray(), eye = new THREE.Vector3(), way = new THREE.Vector3(), v = new THREE.Vector3(), me = { x: 0, y: 0, z: 0, moving: false, safe: false };
  const open = (from, to) => { way.subVectors(to, from); const d = way.length(); if (d < 0.01) return true; ray.set(from, way.divideScalar(d)); return (octree.rayIntersect(ray)?.distance ?? Infinity) > d - 0.3; };
  const field = new Field(groups, { ground, sees: (f) => open(eye.set(f.x, f.y + f.def.tall * 0.8, f.z), v.set(me.x, me.y + 1.4, me.z)),
    free(f, x, z, y) { return open(eye.set(f.x, f.y + 1.2, f.z), v.set(x + (x - f.x) * 6, y + 1.2, z + (z - f.z) * 6)); } });
  const kinds = [...new Set(field.foes.map((f) => f.kind))], guns = [...new Set(kinds.map((k) => KINDS[k].gun).filter(Boolean))], FX = (f) => data.guns[f.def.gun ?? 'b1'];
  await Promise.all([...kinds.map((k) => load(`actors/Foe_${k}.glb`)), ...guns.map((g) => load(data.guns[g].glb)), ...Object.values(data.drops).map((d) => load(d.glb))]);
  for (const g of Object.values(data.guns)) { readyShot(g.fx).catch(() => {}); readySounds(g.sounds); }

  let gone = false, compass = null, quiet = 0, wasHealth = -1, shouted = -99, called = -99, clock = 0;
  const bodies = new Map(), texts = [], drops = new Map(), later = [];
  const box = document.createElement('div'); box.id = 'compass'; box.className = 'win'; Object.assign(box.style, { left: '50%', top: '2px', width: '182px', height: '36px', marginLeft: '-91px', pointerEvents: 'none' }); document.getElementById('hud').append(box);
  runMovie(box, 'CompassWindow.swf', { scaled: false }).then(async (m) => { if (gone) return m.remove(); if (await m.until('_root.setDirection')) compass = m; }).catch((e) => console.warn('no compass', e));

  // ---- bodies ----
  async function body(f) {
    const b = { f, root: null, mixer: null, now: '', acts: {}, bar: null }; bodies.set(f.id, b);
    const g = await load(`actors/Foe_${f.kind}.glb`), gun = f.def.gun && await load(data.guns[f.def.gun].glb); if (gone || bodies.get(f.id) !== b) return;
    const root = clone(g.scene); root.name = 'Foe_' + f.kind; root.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    let hand = null, head = null; root.traverse((o) => { if (!o.isBone) return; if (/^r_wield$/i.test(o.name)) hand = o; if (/^head$/i.test(o.name)) head = o; if (!hand && /^r_(wrist|hand|forearm)$/i.test(o.name)) b.wrist = o; });
    if (hand) b.wrist = hand; if (gun && hand && !f.def.armed) { const it = gun.scene.clone(); it.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); hand.add(it); b.gun = it; }
    applyTextures(root, { indoor: true }); root.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.isSkinnedMesh) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3); } } });
    root.scale.setScalar(f.def.size ?? 1); b.root = root; b.head = head; b.mixer = new THREE.AnimationMixer(root);
    for (const c of g.animations) { const a = b.acts[c.name] = b.mixer.clipAction(c); if (!/^(idle|walk|run)$/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = /^death/.test(c.name); } }
    b.mixer.addEventListener('finished', ({ action }) => { if (b.now === action.getClip().name && !/^death/.test(b.now)) { b.now = ''; } });
    b.bar = bar(); scene.add(root, b.bar); pose(b, 0); if (f.state === 'dead') { enact(b, b.fell ?? 'death1', 0); b.acts[b.now].time = b.acts[b.now].getClip().duration; }
  }
  function enact(b, name, fade = 0.15) { const a = b.acts[name]; if (!a) return false; const old = b.acts[b.now]; a.reset().setEffectiveWeight(1).play(); if (old && old !== a) fade ? a.crossFadeFrom(old, fade) : old.stop(); b.now = name; return true; }
  function drop(id) { const b = bodies.get(id); bodies.delete(id); if (!b?.root) return; b.mixer.stopAllAction(); b.root.removeFromParent(); b.bar.removeFromParent(); b.bar.material.dispose(); b.root.traverse((o) => { if (o.isMesh) o.material.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
  function pose(b, dt) {
    const { f, root } = b; if (!root) return; root.position.set(f.x, f.y, f.z); root.rotation.y = f.yaw;
    const busy = /^(attack|recoil|death)/.test(b.now);
    if (f.state !== 'dead' && (!busy || (f.moving && b.now !== 'attack'))) { const want = f.moving ? 'run' : 'idle'; if (b.now !== want) enact(b, want); }
    b.mixer.update(dt); b.bar.position.set(f.x, f.y + (f.state === 'dead' ? 0.9 : f.def.tall * 1 + 0.35), f.z); b.bar.left.value = f.health / f.def.health;
  }

  // ---- numbers that rise ----
  function number(text, color, x, y, z, size = 0.34) {
    const c = lettered(text, color), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const s = asLabel(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, depthTest: false })));
    s.position.set(x + (Math.random() - 0.5) * 0.7, y, z + (Math.random() - 0.5) * 0.7); s.size = [size * c.width / c.height, size]; s.age = 0; scene.add(s); texts.push(s);
  }
  // Who is hit lights up red for a moment, as in the recordings.
  const lit = new Map();
  function flash(root) { let l = lit.get(root); if (!l) { l = { list: [] }; root.traverse((o) => { for (const m of o.isMesh ? [o.material].flat() : []) if (m.emissive && !l.list.some(([x]) => x === m)) { l.list.push([m, m.emissive.clone(), m.emissiveIntensity]); } }); lit.set(root, l); } l.till = clock + 0.22; for (const [m] of l.list) { m.emissive.setRGB(0.3, 0.02, 0.01); m.emissiveIntensity = 1; } }
  function unlit(all = false) { for (const [root, l] of lit) if (all || clock > l.till) { for (const [m, c, i] of l.list) { m.emissive.copy(c); m.emissiveIntensity = i; } lit.delete(root); } }
  const overMe = (text, color) => { const p = player.feet; number(text, color, p.x, p.y + 2.3, p.z); };
  const shout = (kind, what, f) => { const l = VOICES[kind]?.[what]; if (l) play(l[Math.floor(Math.random() * l.length)], f && { at: () => [f.x, f.y + f.def.tall * 0.8, f.z] }); };
  const after = (t, f) => later.push({ at: clock + t, f });

  // ---- shots of the enemies ----
  const reachOf = (b) => (b.f.def.armed ? 0.6 : 0.2);                 // from the hand to the end of the gun in it, metres
  const muzzle = (b, to) => (out, turn) => {
    if (b.gun) { b.gun.updateWorldMatrix(true, false); out.set(...FX(b.f).from).applyMatrix4(b.gun.matrixWorld); } else if (b.wrist) { b.wrist.getWorldPosition(out); out.addScaledVector(way.subVectors(to, out).normalize(), reachOf(b)); } else out.set(b.f.x, b.f.y + 1.3, b.f.z);
    turn.setFromUnitVectors(v.set(0, 0, 1), way.subVectors(to, out).normalize()); return 1;
  };
  function attacked({ foe: f, hits, n, far }) {
    const b = bodies.get(f.id); if (b?.root) enact(b, 'attack', 0.08);
    const shot = f.def.range > 5, wait = shot ? 0.1 + far / BOLT : 0.45;
    if (shot && b?.root) {
      const p = player.feet, to = new THREE.Vector3(p.x, p.y + 1.2, p.z); if (!hits) to.add(new THREE.Vector3(Math.random() * 3 - 1.5, Math.random() * 1.6 - 0.2, Math.random() * 3 - 1.5));
      after(0.1, () => { if (!b.root?.parent) return; const fixed = muzzle(b, to); let once = null; shoot(scene, FX(f).fx, (o, t) => { if (!once) { fixed(o, t); once = [o.clone(), t.clone()]; } o.copy(once[0]); t.copy(once[1]); return 1; }).catch(() => {}); for (const id of FX(f).sounds) play(id, { at: () => [f.x, f.y + 1.2, f.z] }); });
    }
    if (hits) after(wait, () => { if (field.me.down || (!shot && Math.hypot(me.x - f.x, me.z - f.z) > f.def.range + 1.5)) return; overMe('-' + n, COLORS.taken); flash(player.avatar.root); if (field.hurt(n)) fallen(); });
  }

  // ---- the player's own attacks ----
  // Called right after an attack has begun with what is in his hand: { kind, shot } (looks.js). Turns him to whoever he means, as his shots fly the way he looks.
  const MELEE = /^(standard|double|reverse|dual|polearm)$/;
  let meant = null;
  function strike(x) {
    const near = MELEE.test(x.kind), him = player.feet, moving = Math.hypot(player.vel.x, player.vel.z) > 0.4, face = meant && meant.state !== 'dead' ? Math.atan2(meant.x - him.x, meant.z - him.z) : player.yaw + Math.PI;
    const list = field.ahead(him, face, near ? 5 : 32, near ? 1.1 : 0.5), first = list.find((f) => open(eye.set(him.x, him.y + 1.4, him.z), v.set(f.x, f.y + f.def.tall * 0.6, f.z))); meant = null;
    if (!first) return; if (!moving) player.avatar.root.rotation.y = Math.atan2(first.x - him.x, first.z - him.z) + Math.PI;
    const d = Math.hypot(first.x - him.x, first.z - him.z); if (near && d > 3.2 + (first.def.size ?? 1) * 0.5) return;
    const from = x.shot?.at ?? 0, many = !near && x.shot?.to != null ? 3 : 1, lead = near ? 0.35 : (x.shot?.lead ?? 0) + from + d / BOLT;
    for (let i = 0; i < many; i++) after(lead + i * 0.25, () => wound(first, 1 / Math.sqrt(many)));
    if (near) for (const f of list.slice(1, 3)) if (Math.hypot(f.x - him.x, f.z - him.z) < 2.8) after(0.4, () => wound(f, 0.6));        // whoever else the blade meets
  }
  function wound(f, share) {
    const r = field.hit(f, share); if (!r) return; const b = bodies.get(f.id); number(`-${r.n}${r.critical ? '!!' : ''}`, COLORS.dealt, f.x, f.y + f.def.tall + 0.5, f.z, r.critical ? 0.46 : 0.34);
    if (b?.root) flash(b.root);
    if (!r.dead) { if (b?.root && b.now !== 'attack' && Math.random() < 0.5) enact(b, 'recoil', 0.08); return; }
    if (b?.root) { const deaths = Object.keys(b.acts).filter((n) => /^death/.test(n)); b.fell = deaths[Math.floor(Math.random() * deaths.length)]; enact(b, b.fell, 0.1); }
    shout(f.kind, 'down', f); earn(r.pays); gain(r.pays * XP); if (r.drop) lay(r.drop);
  }
  async function lay(d) {
    const g = (await load(data.drops[d.kind].glb)).scene.clone(); if (gone || !field.drops.includes(d)) return; g.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); applyTextures(g, { indoor: true }); g.position.set(d.x, d.y + 0.1, d.z); scene.add(g); drops.set(d, g);
  }
  const pickUp = (d) => { const g = drops.get(d); drops.delete(d); if (g) { g.removeFromParent(); g.traverse((o) => { if (o.isMesh) o.material.dispose(); }); } };

  // ---- knocked out ---- ReviveWindow.swf reads two rows: back at the outpost for nothing, or here for credits
  function fallen() {
    shout('player', 'down');
    setVitals(field.me); player.avatar.down = true; player.keys.clear(); player.goal = player.search = null;
    const rows = [{ ReviveType: 0, ReviveCost: 0 }, { ReviveType: 1, ReviveCost: REVIVE }];
    const up = (here) => { if (gone || !field.me.down) return; if (here && !pay(REVIVE)) return; field.revive(); setVitals(field.me); player.avatar.down = false; closeWindow('revive'); if (!here) home(); };
    after(1.8, () => { if (!gone) openWindow('revive', { file: 'ReviveWindow.swf', w: 441, h: 466, kind: 'dialog', modal: true, closed: () => up(false), on(kind, a, b, c) {
      if (kind === 'rows') return a === 'BaseClient.CombatRevive' ? 2 : 1; if (kind === 'data') return a === 'BaseClient.CombatRevive' ? String(rows[Number(b)]?.[c] ?? '') : c === 'NumCoins' ? String(credits()) : null;
      if (kind === 'lua' && a === 'CombatHandler:handleRevive') setTimeout(() => up(Number(b) === 1)); return null;
    } }); });
  }
  function home() { player.enter(octree, [start[0], start[1] - 1.6, start[2]], manifest.spawn.yaw, true, world.low); }

  const sphere = new THREE.Sphere();
  return {
    field, bodies, strike, home,
    get down() { return field.me.down; },
    // A click on an enemy: attack that one. True if there is one under the pointer.
    click(r) { let best = null, far = 60; for (const b of bodies.values()) { const { f } = b; if (f.state === 'dead') continue; sphere.set(v.set(f.x, f.y + f.def.tall / 2, f.z), Math.max(0.7, f.def.tall / 2)); const p = r.intersectSphere(sphere, way); const d = p?.distanceTo(r.origin); if (d < far) { far = d; best = f; } } if (!best || (octree.rayIntersect(r)?.distance ?? Infinity) < far - 1) return false; meant = best; return true; },
    update(dt) {
      clock += dt; const p = player.feet; Object.assign(me, { x: p.x, y: p.y, z: p.z, moving: Math.hypot(player.vel.x, player.vel.z) > 2, safe: Math.hypot(p.x - start[0], p.z - start[2]) < SAFE });
      for (const f of field.foes) if (bodies.has(f.id) && !f.gone) { const y = ground(f.x, f.z); if (y !== null && y > f.y + 0.05) f.y = Math.min(y, f.y + dt * 6); }
      for (const e of field.step(dt, me)) {
        if (e.what === 'attack') attacked(e); else if (e.what === 'back' || e.what === 'gone') drop(e.foe.id); else if (e.what === 'faded') pickUp(e.drop);
        else if (e.what === 'taken') { pickUp(e.drop); overMe('+' + e.n, COLORS[e.kind]); }
        else if (e.what === 'noticed' && clock - called > 4 && VOICES[e.foe.kind]) { called = clock; shout(e.foe.kind, 'attack', e.foe); }
        if (e.what === 'noticed' && clock - shouted > 8 && e.foe.def.gun) { shouted = clock; heard(label(e.foe.def.name), label(SHOUTS[Math.floor(Math.random() * SHOUTS.length)])); }
      }
      for (const x of [...later]) if (clock >= x.at) { later.splice(later.indexOf(x), 1); x.f(); }
      unlit(); let fresh = 1;
      for (const f of field.foes) { const d = Math.hypot(f.x - p.x, f.z - p.z), b = bodies.get(f.id); if (b && (d > FAR || f.gone)) drop(f.id); else if (!b && d < NEAR && !f.gone && fresh-- > 0) body(f).catch((e) => console.warn('no body', f.kind, e)); else if (b) pose(b, dt); }
      for (const s of [...texts]) { s.age += dt; const far = Math.max(1, s.position.distanceTo(camera.position) / 9); s.position.y += dt * 1.1; s.scale.set(s.size[0] * far, s.size[1] * far, 1); s.material.opacity = Math.min(1, (1.3 - s.age) * 2.5); if (s.age > 1.3) { texts.splice(texts.indexOf(s), 1); s.removeFromParent(); s.material.map.dispose(); s.material.dispose(); } }
      for (const g of drops.values()) { g.rotation.y += dt * 1.5; }
      if ((quiet -= dt) <= 0) { quiet = 0.1; const now = Math.round(field.me.health) + field.me.power / 1000; if (now !== wasHealth) { wasHealth = now; setVitals(field.me); } compass?.call('setDirection', Math.atan2(Math.sin(player.yaw), Math.cos(player.yaw)) * 180 / Math.PI); }
      box.style.visibility = document.body.classList.contains('alone') ? 'hidden' : '';
    },
    close() { gone = true; unlit(true); closeWindow('revive'); for (const id of [...bodies.keys()]) drop(id); for (const d of [...drops.keys()]) pickUp(d); for (const s of texts) { s.removeFromParent(); s.material.map.dispose(); s.material.dispose(); } compass?.remove(); box.remove(); player.avatar.down = false; setVitals(null); },
  };
}
