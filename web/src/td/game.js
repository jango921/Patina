// Shows a Battle (battle.js) on one of the original Republic Defender stages: its own scene and camera, the original HUD (hud.js).
import { saves } from '../saves.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { AO_CHUNK, CUT, loadDDS } from '../textures.js';
import { createPost } from '../post.js';
import { pacer, warmUp } from '../slowly.js';
import { addSounds, allGameSounds, gameSound } from '../audio.js';
import { Battle } from './battle.js';
import { CAMERAS, FOV, DEATH, DROIDS, FX, kindsOf, modelOf, modelRank, POWERUPS, RANK_COUNT, SCRIPT, SIGNS, SPECIALS, STAGES, TANK_DEATH, TOWERS, VOICE } from './stage.js';
import { createHud } from './hud.js';

const UP = new THREE.Vector3(0, 1, 0), BASE = 0.2, BASE_TOP = 3.65 * BASE - 0.4, WIDE = { 1: 1.25, 3: 1.5, 5: 1.75 };   // half the room a turret has on its base
const WALKED = /road|street|bridge|ramp|floor|destroyer|walk|path|landing|overpass|deck/i;                    // scenery droids walk on
const GLOW = { Green: 0x30ff50, Blue: 0x2f7dff, Red: 0xff4030, Purple: 0xb050ff, Thick_Green: 0x30ff50 };
const LOOK = { blast: 0xffa04a, beam: 0x58ff3c, slow: 0x8fe4ff, stun: 0x9ad8ff, saber: 0x60b0ff };

const LIGHTS = { cee5dc19: 0.05, a17e5987: 0.35, ff9530df: 0.6 };                 // light shafts, force fields, screens: only add light

// Turrets are painted in the colour of their rank where the picture's alpha says so.
const TINTED = '0ada8d49', INK = [0x84d87a, 0x4fa8e8, 0xffdf00, 0xa060e0, 0xe44959];        // ranks 1, 3 and 5 as in the models; 2 and 4, which share their models, in the colour of their base
function tinted(mat, color) {
  mat.userData.ink = { value: color };
  mat.onBeforeCompile = (s) => { s.uniforms.ink = mat.userData.ink; s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 ink;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * ink, sampledDiffuseColor.a); diffuseColor.a = 1.0;'); };
}

const gltf = new GLTFLoader();
const pictures = new Set();
function picture(name) { const t = loadDDS(name); pictures.add(t); return t; }
async function model(path) {
  const g = await gltf.loadAsync(path);
  g.scene.traverse((o) => { if (!o.isMesh) return;
    const { dds, def, ao } = o.material.userData; o.castShadow = o.receiveShadow = true; o.material.metalness = 0; o.material.roughness = 0.9;
    if (dds && !/\.swf$/i.test(dds)) o.material.map = picture(dds);
    if (ao && o.geometry.attributes.uv1 && /ShipDroid/i.test(ao)) { o.material.aoMap = loadDDS(ao, { color: false }); pictures.add(o.material.aoMap); o.material.aoMap.channel = 1; o.material.onBeforeCompile = (x) => { x.fragmentShader = x.fragmentShader.replace('#include <aomap_fragment>', AO_CHUNK); }; }
    if (CUT.includes(def) || def !== 'c60ee033' && /tree|plant|leaf|fern|grass|bush|foliage|vine/i.test(dds ?? '')) { o.material.alphaTest = 0.5; o.material.side = THREE.DoubleSide; }
    if (o.material.alphaTest && !o.isSkinnedMesh && /tree|plant|leaf|fern|grass|bush|foliage|vine/i.test(dds ?? '')) { const nr = o.geometry.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0); o.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); }; }   // leaves are lit like the ground they stand on
    if (/TrainingRoom_LightRay|Felucia_LightBeam/i.test(dds ?? '')) o.visible = false;           // neither the platforms' lamps nor Felucia's shafts show as shapes in the recordings
    if (TINTED === def) tinted(o.material, new THREE.Color(1, 1, 1));
    if (LIGHTS[def]) { o.castShadow = o.receiveShadow = false; o.material = new THREE.MeshBasicMaterial({ map: o.material.map, transparent: true, opacity: LIGHTS[def], blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); }
    if (/\.swf$/i.test(dds ?? '')) { o.material.color.set(0x1d3f4c); o.material.roughness = 1; o.castShadow = false; }                       // the sea was a Flash film
    if (o.isSkinnedMesh) o.frustumCulled = false; });
  return { scene: g.scene, clips: Object.fromEntries(g.animations.map((c) => [c.name, c])) };
}
const unit = (name) => model(`./assets/glb/td/${name}.glb`);

const saved = () => { try { return JSON.parse(saves.cwaTdDeck || '{}'); } catch { return {}; } };

export async function createDefense({ renderer, stage: n = 0, samples = 0, shadows = 2048, bloom = 0.25, onProgress = () => {}, onEnd = () => {}, onExit }) {
  const stage = STAGES[n], script = SCRIPT[n] ?? null;
  // ---- files ----
  await addSounds('./assets/audio-td.json').catch((e) => console.warn('no tower defense sounds', e));
  const place = await (await fetch(`./assets/td/${stage.zone}.json`)).json(), sky = place.sky, lines = await (await fetch('./assets/td/lines.json')).json();
  const open = Object.values(TOWERS).filter((t) => t.from <= n), kinds = kindsOf(n);
  const bolts = [...new Set(open.map((t) => t.bolt).filter(Boolean))];
  const wanted = new Set([...Object.keys(place.scenery), 'Tower_Range_Ring', 'SeismicCharge', 'ThermalDetonator_Med', 'Missile_TD_01', ...[0, 1, 2, 3, 4, 5].map((i) => 'Tower_Base_' + i), ...bolts.flatMap((c) => [2, 3, 4, 5].map((r) => `BlasterTracer_Pill_TD_${c}_R${r}`)),
    ...kinds.map(modelOf), ...(stage.ship ? [stage.ship.model] : []), ...open.flatMap((t) => [1, 3, 5].map((r) => `Tower_${t.key}_Rank${r}`)), ...SPECIALS.filter((s) => s.from <= n && s.model).map((s) => s.model)]);
  const models = new Map(); let done = 0;
  const [ground] = await Promise.all([model(`./assets/td/${stage.zone}.glb`), ...[...wanted].map(async (name) => { try { models.set(name, await unit(name)); } catch (e) { console.warn('no model', name, e.message); } onProgress(++done / wanted.size); })]);
  ground.scene.traverse((o) => { if (o.isMesh) { const t = picture(`./assets/td/${o.material.name}.dds`); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; o.material = new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }); o.castShadow = false; } });
  const fire = picture('Fire_Explosion_anim.dds'), soft = picture('glow_02.dds'), arrow = picture('Arrow_TD.dds'), flash = Object.fromEntries(['blue', 'green', 'orange'].map((c) => [c, picture(`bbe_flash_${c}.dds`)]));      // the game's own: eight frames of an explosion, a glow, flashes
  await Promise.race([Promise.all([...pictures].map((t) => t.ready)), new Promise((r) => setTimeout(r, 20000))]);

  // ---- the place ----
  const before = { mapping: renderer.toneMapping, exposure: renderer.toneMappingExposure };
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
  const own = [], keep = (x) => { own.push(x); return x; };           // geometry and materials made here, freed at the end
  const rgb = ([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const scene = new THREE.Scene(), haze = rgb(sky.fog.color), [cx, cz] = place.middle; scene.background = haze; scene.fog = new THREE.Fog(haze, Math.max(70, sky.fog.near), Math.max(230, sky.fog.far));
  const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 1, 600);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8078, sky.ambient > 2 ? 0.85 : 1.4));
  // light from the zone's own sky; very dark suns are lifted so that the droids stay visible
  const tone = rgb(sky.sun.color), m = Math.max(tone.r, tone.g, tone.b) || 1, sun = new THREE.DirectionalLight(tone.multiplyScalar(1 / m), 3), turnTo = THREE.MathUtils.degToRad(sky.sun.heading), high = THREE.MathUtils.degToRad(Math.max(35, sky.sun.pitch));
  sun.target.position.set(cx, 0, cz); sun.position.set(cx + Math.sin(turnTo) * Math.cos(high) * 150, Math.sin(high) * 150, cz + Math.cos(turnTo) * Math.cos(high) * 150); sun.castShadow = shadows > 0;
  sun.shadow.mapSize.set(shadows || 1, shadows || 1); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.1; Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 420 });
  scene.add(sun, sun.target, ground.scene);
  const walk = [], pose = new THREE.Matrix4(), at4 = new THREE.Matrix4(), spin = new THREE.Quaternion(), tilt = new THREE.Euler();
  for (const [name, list] of Object.entries(place.scenery)) {
    const src = models.get(name)?.scene; if (!src) continue; src.updateMatrixWorld(true);
    src.traverse((o) => { if (!o.isMesh || !o.visible) return;
      const inst = new THREE.InstancedMesh(o.geometry, o.material, list.length); inst.receiveShadow = true; inst.castShadow = false;      // in the recordings the scenery throws no shadows
      inst.name = name;
      list.forEach(([x, y, z, yaw, pitch, roll, size], i) => { pose.compose(new THREE.Vector3(x, y, z), spin.setFromEuler(tilt.set(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(size, size, size)); inst.setMatrixAt(i, at4.multiplyMatrices(pose, o.matrixWorld)); });
      inst.computeBoundingSphere(); scene.add(inst); if (WALKED.test(name)) walk.push(inst); });
  }
  // the lander the droids come out of, with the green arrows on its ramp (Arrow_TD_flat.xml: four in a row, lighting up one after the other)
  const arrows = [];
  if (stage.ship && models.get(stage.ship.model)) {
    const o = models.get(stage.ship.model).scene, [x, z] = stage.ship.at, { yaw } = stage.ship;
    o.updateMatrixWorld(true); const ground0 = new THREE.Raycaster(new THREE.Vector3(x + Math.sin(yaw) * 14, 400, z + Math.cos(yaw) * 14), new THREE.Vector3(0, -1, 0)); scene.updateMatrixWorld(true);
    o.position.set(x, stage.ship.y ?? ground0.intersectObjects([ground.scene, ...walk], true)[0]?.point.y ?? 0, z); o.rotation.y = yaw + Math.PI / 2;      // it stands on the ground its ramp comes down to
    scene.add(o); o.updateMatrixWorld(true); o.traverse((k) => { if (k.isMesh) { k.castShadow = false; walk.push(k); if (/Interior/i.test(k.material.userData.dds)) k.material.color.setScalar(0.4); } });      // its inside lies in the dark
  }
  // arrows on the ground: green where the droids set off (Arrow_TD.xml on the lander's ramp, Arrow_TD_flat.xml elsewhere: four in three seconds), red where they get through (Arrow_TD_End.xml: five in two)
  const flat4 = keep(new THREE.PlaneGeometry(1.5, 1.5));
  function pointer(hue, i, count, time) { const a = new THREE.Mesh(flat4, keep(new THREE.MeshBasicMaterial({ map: arrow, color: new THREE.Color().setHSL(hue / 360, 1, 0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); a.order = i / count; a.time = time; arrows.push(a); scene.add(a); return a; }
  scene.updateMatrixWorld(true);

  // ---- how high the way is ---- one look straight down per metre; where the way crosses over itself the floor nearest to the last one counts
  const down = new THREE.Raycaster(), foot = Math.min(...place.slots.map((s) => s[1])) - 2, rules = new Battle(n, place);
  const heights = [], pace = pacer();
  for (const [i, r] of rules.routes.entries()) {
    const out = []; let last = foot;
    for (let d = 0; d <= Math.ceil(r.length); d++) {
      if (pace.due()) await pace.rest();
      const p = rules.along(i, d); down.set(new THREE.Vector3(p.x, 400, p.z), new THREE.Vector3(0, -1, 0));
      const all = down.intersectObjects([ground.scene, ...walk], true), pad = all.find((h) => /Road_Dome/.test(h.object.name)), hits = (pad ? [pad] : all).map((h) => h.point.y);       // a round pad has an underside: only its top counts
      if (hits.length) last = hits.reduce((a, b) => (Math.abs(b - last) < Math.abs(a - last) ? b : a)); out.push(last);
    }
    heights.push(out.map((_, k) => { const near = out.slice(Math.max(0, k - 2), k + 3); return near.reduce((a, b) => a + b) / near.length; }));
  }
  const floor = (route, d) => { const h = heights[route], k = Math.min(h.length - 1, Math.max(0, d)), i = Math.floor(k); return h[i] + ((h[i + 1] ?? h[i]) - h[i]) * (k - i); };
  const floorAt = (x, z) => { let best = foot, near = Infinity; rules.routes.forEach((r, i) => { for (let d = 0; d < r.length; d += 2) { const p = rules.along(i, d), q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < near) { near = q; best = floor(i, d); } } }); return best; };

  const lay = (a, r, d) => {                                         // along the way r, d metres from its start, sloping with it
    const e = Math.min(d, rules.routes[r].length - 0.5), p = rules.along(r, e), dir = new THREE.Vector3(p.dx, floor(r, e + 0.5) - floor(r, e - 0.5), p.dz).normalize(), side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    a.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, dir, new THREE.Vector3().crossVectors(side, dir))); a.position.set(p.x + p.dx * (d - e), floor(r, e) + 0.15, p.z + p.dz * (d - e));
  };
  const [greens, before0] = SIGNS[n] ?? [[], 0], seenEnds = new Set(), once = (k) => !seenEnds.has(k) && !!seenEnds.add(k);
  place.routes.forEach((r, i) => {
    if (once('from ' + r[0])) for (const at of [stage.ship ? stage.ship.ramp - 9.5 : null, greens[i] ?? (stage.ship ? null : 0)]) if (at !== null) for (let k = 0; k < 4; k++) lay(pointer(99, k, 4, 3), i, at + (stage.ship && at < 20 ? 0 : 0.5) + k * 2.025);
    if (once('to ' + r.at(-1))) for (let k = 0; k < 5; k++) lay(pointer(0, k, 5, 2), i, rules.routes[i].length - before0 - 10 + k * 2.2);
  });

  // the game's own turret base fills each opening; its colour shows the rank
  // Timed as in the recording: its four leaves draw back onto a dark hole, the turret comes up through it, the leaves close around it. Before an upgrade the old turret
  // sinks into the hole first and the hatch is shut for a moment; selling ends there.
  const bases = place.slots.map(() => null), HOLE = [0.4, 0.4], RISE = HOLE[1], DOWN = 0.8, SINK = 1.8, SHUT = 2.5;      // seconds: the hole stays open [from, for]; the turret starts to unfold; its lift goes down; hatch shut; hatch opens again
  function setBase(slot, rank, how = rank ? 'open' : 'idle') {
    bases[slot]?.o.removeFromParent(); const [x, y, z, yaw] = place.slots[slot], m = models.get('Tower_Base_' + rank), o = clone(m.scene), mixer = new THREE.AnimationMixer(o);
    o.scale.setScalar(BASE); o.position.set(x, y - BASE_TOP, z); o.rotation.y = yaw; scene.add(o);
    const c = m.clips[how] ?? m.clips.idle, a = mixer.clipAction(c); if (how !== 'idle') { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } a.play();
    let lift = null; o.traverse((k) => { if (k.isMesh) k.castShadow = false; if (k.isBone && k.name === 'Base') lift = k; }); mixer.update(0); bases[slot] = { o, mixer, lift, age: 0, open: how === 'open' };
  }
  function moveBase(b, dt) { const at = (t) => (b.open ? t - Math.min(HOLE[1], Math.max(0, t - HOLE[0])) : t), from = at(b.age); b.age += dt; b.mixer.update(at(b.age) - from); }
  // the turret stands on the lift in the base, and goes up and down with it
  const top = models.get('Tower_Base_1').clips.open.tracks.find((k) => k.name === 'Base.position').values.at(-2), height = (slot) => (bases[slot]?.lift ? (bases[slot].lift.position.y - top) * BASE : 0);
  // what a place still has to go through: [seconds left, what then]
  const plans = new Map();
  function later(slot, seconds, then) { plans.set(slot, [seconds, then]); }
  function movePlans(dt) { for (const [slot, p] of plans) if ((p[0] -= dt) <= 0) { plans.delete(slot); p[1](); } }

  // ---- markers ----
  const disc = models.get('Tower_Range_Ring').scene;                 // the game's range ring, one metre across its radius
  const ring = (color, opacity) => { const o = disc.clone(); o.traverse((k) => { if (k.isMesh) { k.castShadow = k.receiveShadow = false; k.renderOrder = 3; k.material = keep(new THREE.MeshBasicMaterial({ map: k.material.map, color, opacity, transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide })); } }); o.visible = false; scene.add(o); return o; };
  const range = ring(0xffffff, 0.45);
  range.traverse((k) => { if (k.isMesh) k.material.onBeforeCompile = (x) => { x.fragmentShader = x.fragmentShader.replace('void main() {', 'void main() {\n if (mod(gl_FragCoord.y, 4.0) > 2.0) discard;'); }; });      // drawn in thin lines, like a hologram
  const aim = ring(0x50ff60, 1);

  // ---- turrets ----
  const turretViews = new Map(), box3 = new THREE.Box3();
  const start = (mixer, clip, once) => { const a = mixer.clipAction(clip).reset(); if (once) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } a.play(); return a; };
  const turn = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3();
  const widths = new Map();
  function sizeOf(name, m, rank) {                                  // some turrets were made at twice the size
    if (!widths.has(name)) { const o = clone(m.scene); if (m.clips.idle) { const x = new THREE.AnimationMixer(o); x.clipAction(m.clips.idle).play(); x.update(0.01); } o.updateMatrixWorld(true); box3.makeEmpty(); o.traverse((k) => { if (!k.isMesh) return; if (k.isSkinnedMesh) { k.computeBoundingBox(); box3.union(k.boundingBox.clone().applyMatrix4(k.matrixWorld)); } else box3.expandByObject(k, true); }); widths.set(name, Math.min(1, WIDE[rank] / Math.max(0.1, Math.min(box3.max.x, 9), -Math.max(box3.min.x, -9)))); }
    return widths.get(name);
  }
  const sinking = [];
  function sink(slot, rank, v) {                                    // down into its hole, which shuts over it
    turretViews.delete(v.of); moveBeam(v.of, v, false); if (!v.root.visible) { v.root.removeFromParent(); return void setBase(slot, 0); }
    if (v.m.clips.shut) { v.mixer.stopAllAction(); start(v.mixer, v.m.clips.shut, true); } sinking.push({ v, slot, rank, age: 0, shut: false });
  }
  const lifted = (slot) => { for (let i = sinking.length; i--;) if (sinking[i].slot === slot) sinking.splice(i, 1)[0].v.root.removeFromParent(); };
  function moveSinking(dt) {
    for (const x of [...sinking]) {
      const { v } = x; x.age += dt; if (x.age >= DOWN && !x.shut) { x.shut = true; setBase(x.slot, x.rank, 'shut'); }
      if (v.heading) v.heading.quaternion.copy(v.rest); v.mixer.update(dt); if (v.heading) { v.rest.copy(v.heading.quaternion); v.heading.quaternion.premultiply(turn.setFromAxisAngle(v.axis, v.yaw)); }
      v.root.position.y = v.of.y + (x.shut ? height(x.slot) : 0); if (x.age >= SINK) { lifted(x.slot); setBase(x.slot, 0); }
    }
  }
  function changeTurret(t) {
    const v = turretViews.get(t); if (!v) return later(t.slot, plans.get(t.slot)?.[0] ?? 0, () => showTurret(t));      // upgraded again while it was still changing
    sink(t.slot, Math.max(1, t.rank - 1), v); later(t.slot, SHUT, () => showTurret(t));
  }
  function showTurret(t) {
    const old = turretViews.get(t); old?.root.removeFromParent(); lifted(t.slot); plans.delete(t.slot); setBase(t.slot, t.rank);
    const rank = modelRank(t.rank), name = `Tower_${t.key}_Rank${rank}`, m = models.get(name), root = clone(m.scene);
    root.traverse((o) => { if (o.isMesh && o.material.userData.ink) { const src = o.material; o.material = src.clone(); o.material.userData = { ...src.userData }; tinted(o.material, new THREE.Color().setHex(INK[t.rank - 1], THREE.LinearSRGBColorSpace)); o.material.map = src.map; } });
    root.scale.setScalar(sizeOf(name, m, rank)); root.position.set(t.x, t.y, t.z); scene.add(root); root.updateMatrixWorld(true);
    const bone = (re) => { let b = null; root.traverse((o) => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
    const heading = bone(/^heading$/i), mixer = new THREE.AnimationMixer(root);
    const axis = heading ? UP.clone().applyQuaternion(heading.parent.getWorldQuaternion(new THREE.Quaternion()).invert()) : null;
    if (m.clips.idle) start(mixer, m.clips.idle); if (m.clips.open) start(mixer, m.clips.open, true); root.visible = false;      // still below, until the hatch is open
    mixer.addEventListener('finished', (e) => { e.action.fadeOut(0.1); });
    turretViews.set(t, { root, heading, axis, rest: heading?.quaternion.clone(), muzzle: bone(/^muzzle/i) ?? bone(/^gun/i), mixer, m, yaw: old?.yaw ?? 0, wait: RISE, of: t });
  }
  function moveTurret(t, v, dt) {
    v.root.position.y = t.y + height(t.slot); if (v.wait > 0) { v.wait -= dt; if (v.wait > 0) return; dt = -v.wait; v.root.visible = true; }
    if (v.heading) v.heading.quaternion.copy(v.rest);
    v.mixer.update(dt); if (!v.heading) return; v.rest.copy(v.heading.quaternion);
    if (t.target) { let d = Math.atan2(t.target.x - t.x, t.target.z - t.z) - v.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); v.yaw += d * Math.min(1, dt * 12); }
    v.heading.quaternion.premultiply(turn.setFromAxisAngle(v.axis, v.yaw));
  }

  // ---- droids ----
  const droidViews = new Map(), fallen = [];
  const sprite = (color) => keep(new THREE.SpriteMaterial({ color, fog: false, depthTest: false })), barBack = sprite(0x1a0d08), barFront = [0x6fe36f, 0xf0c040, 0xf05038].map(sprite), barShield = sprite(0x5fb8ff);
  const domeShape = keep(new THREE.SphereGeometry(1, 24, 12)), domeLook = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying float rim; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float rim; void main(){ gl_FragColor = vec4(vec3(.25, .6, 1.) * (.06 + pow(rim, 3.) * .9), 1.); }' }));
  function showDroid(d) {
    const def = DROIDS[d.kind], m = models.get(modelOf(d.kind)), root = clone(m.scene); root.scale.setScalar(def.scale); root.visible = d.d >= 0; scene.add(root);
    const mixer = new THREE.AnimationMixer(root), clip = m.clips.walk ?? m.clips.idle, step = clip ? start(mixer, clip) : null; if (step) step.time = def.row > 1 ? battle.clock % clip.duration : Math.random() * clip.duration;       // a formation marches in step
    const bar = (look, order) => { const s = new THREE.Sprite(look); s.renderOrder = order; s.visible = false; if (order > 5) s.center.set(0, 0.5); scene.add(s); return s; };
    let dome = null; if (def.aura || d.maxShield) { dome = new THREE.Mesh(domeShape, domeLook); dome.scale.setScalar(def.aura ?? def.height * 0.75); scene.add(dome); }
    droidViews.set(d, { root, mixer, step, m, dome, back: bar(barBack, 5), front: bar(barFront[0], 6), blue: bar(barShield, 6), side: d.side, yaw: Math.atan2(d.dx, d.dz) });
  }
  const right = new THREE.Vector3(); let bars = false;
  function moveDroid(d, v, dt) {
    const def = DROIDS[d.kind];
    if (v.step) { if (v.m.clips.walk) v.step.timeScale = (d.pace ?? d.speed) / (def.stride * def.scale); v.mixer.update(dt); }
    let k = Math.atan2(d.dx, d.dz) - v.yaw; k = Math.atan2(Math.sin(k), Math.cos(k)); v.yaw += k * Math.min(1, dt * 7);
    v.root.visible = d.d >= 0;                                       // the rows behind are still inside
    v.root.position.set(d.x + Math.cos(v.yaw) * v.side, floor(d.route, d.d) + (def.fly ?? 0), d.z - Math.sin(v.yaw) * v.side); v.root.rotation.y = v.yaw;
    if (v.dome) { v.dome.position.copy(v.root.position).y += def.aura ? 0 : def.height * 0.5; v.dome.visible = !!def.aura || d.shield > 0; }
    const w = def.big ? 3.4 : 1.7, f = Math.max(0, d.hp / d.max), s = d.maxShield ? d.shield / d.maxShield : 0, show = v.root.visible && (bars || d === target);
    v.back.visible = v.front.visible = show; v.blue.visible = show && s > 0; if (!show) return;
    v.back.scale.set(w + 0.14, 0.34, 1); v.front.scale.set(Math.max(0.01, w * f), 0.2, 1); v.front.material = barFront[f > 0.6 ? 0 : f > 0.3 ? 1 : 2]; v.blue.scale.set(Math.max(0.01, w * s), 0.14, 1);
    v.back.position.copy(v.root.position).y += def.height + 0.6; v.front.position.copy(v.back.position).addScaledVector(right, -w / 2); v.blue.position.copy(v.front.position).y += 0.3;
  }
  function dropDroid(d, fell) {
    const v = droidViews.get(d); if (!v) return; droidViews.delete(d); for (const x of [v.back, v.front, v.blue, v.dome]) x?.removeFromParent(); if (target === d) target = null;
    if (!fell || !v.m.clips.death) return void v.root.removeFromParent();
    v.step?.stop(); v.mixer.timeScale = 1.6; start(v.mixer, v.m.clips.death, true); fallen.push({ ...v, age: 0, sink: DROIDS[d.kind].fly ?? 0 });
  }

  // ---- shots, blasts and what flies in ----
  for (const c of bolts) for (const r of [2, 3, 4, 5]) models.get(`BlasterTracer_Pill_TD_${c}_R${r}`)?.scene.traverse((k) => { if (!k.isMesh) return;
    const core = k.material.userData.def === 'dc5f9791'; k.castShadow = k.receiveShadow = false;
    k.material = keep(new THREE.MeshBasicMaterial({ map: core ? null : k.material.map, color: new THREE.Color(GLOW[c]).multiplyScalar(2), transparent: !core, blending: core ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: core, fog: false })); });
  const rod = keep(new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5));
  const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const shotViews = new Map(), blasts = [], visitors = [], dropViews = new Map(), saber = keep(glow(LOOK.saber));
  const FIRE = 0xffa04a, sheet = fire.userData, frames = Array.from({ length: 8 }, (_, i) => { fire.userData = {}; const m = keep(fire.clone()); m.userData = fire.userData = sheet;    // copying what it carries is slow
     m.repeat.set(1 / 8, 1); m.offset.x = i / 8; m.needsUpdate = true; return keep(new THREE.SpriteMaterial({ map: m, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); });
  // what a droid leaves behind, in the violet of the original
  const notes = new Map(), floats = [];
  function note(text) { if (!notes.has(text)) { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.font = '600 40px "CWA Numbers", "Eurostile", "Bank Gothic", "Segoe UI", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = 'rgba(30,20,60,.55)'; g.strokeText(text, 64, 32); g.fillStyle = '#8f86f2'; g.fillText(text, 64, 32); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; notes.set(text, t); } return notes.get(text); }
  function float(at, text) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: note(text), transparent: true, depthTest: false, fog: false })); o.scale.set(3.4, 1.7, 1); o.renderOrder = 8; o.position.copy(at); scene.add(o); floats.push({ o, age: 0 }); }
  function blast(at, size, color, time) {
    const o = new THREE.Sprite(color === FIRE ? frames[0] : new THREE.SpriteMaterial({ map: size < 1 && color !== GLOW.Red ? flash[color === GLOW.Green ? 'green' : color === GLOW.Blue ? 'blue' : 'orange'] : soft, color: size < 1 && color !== GLOW.Red ? 0xffffff : color, rotation: Math.random() * 6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    o.position.copy(at); scene.add(o); blasts.push({ m: o, size: size * (color === FIRE ? 2.6 : 2.2), time: color === FIRE ? Math.max(0.45, time * 1.4) : time, age: 0, fire: color === FIRE });
  }
  function beam(from, to, color, wide, time) { const o = new THREE.Mesh(rod, glow(color)); o.position.copy(from); o.lookAt(to); o.scale.set(wide, wide, from.distanceTo(to)); scene.add(o); blasts.push({ m: o, size: 0, time, age: 0 }); }
  // the particle beam: a thin green line that stays on its droid, with a glow where it hits
  const beams = new Map();
  function moveBeam(t, v, on) {
    let b = beams.get(t); if (!on) { if (b) { b.line.removeFromParent(); b.end.removeFromParent(); b.line.material.dispose(); b.end.material.dispose(); beams.delete(t); } return; }
    if (!b) { b = { line: new THREE.Mesh(rod, new THREE.MeshBasicMaterial({ color: LOOK.beam, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), end: new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: new THREE.Color(LOOK.beam).multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, fog: false })) }; scene.add(b.line, b.end); beams.set(t, b); }
    v.root.updateMatrixWorld(true); if (v.muzzle) v.muzzle.getWorldPosition(A); else A.set(t.x, t.y + 2, t.z); aimAt({ target: t.target }, B);
    b.line.position.copy(A); b.line.lookAt(B); const wide = 0.05 + t.rank * 0.015; b.line.scale.set(wide, wide, A.distanceTo(B)); b.end.position.copy(B); b.end.scale.setScalar(1.5 + Math.sin(performance.now() / 40) * 0.25 + Math.min(1, t.held * 0.2));
  }
  const colorOf = (key) => { const t = TOWERS[key]; return t.slow ? LOOK.slow : GLOW[t.bolt] ?? LOOK[t.kind] ?? 0xffffff; };
  const aimAt = (s, out) => { if (s.spot) return out.set(s.spot.x, floorAt(s.spot.x, s.spot.z) + 0.5, s.spot.z); const v = droidViews.get(s.target); return v ? out.copy(v.root.position).setY(v.root.position.y + DROIDS[s.target.kind].height * 0.5) : out.set(s.target.x, floor(s.target.route, s.target.d) + (DROIDS[s.target.kind].fly ?? 0) + 1, s.target.z); };
  function showShot(s) {
    const def = TOWERS[s.key], v = turretViews.get(s.from), from = new THREE.Vector3(s.from.x, s.from.y + 2, s.from.z);
    if (v) { v.root.updateMatrixWorld(true); v.muzzle?.getWorldPosition(from); if (v.m.clips.attack) start(v.mixer, v.m.clips.attack, true).setEffectiveWeight(1); }
    let o;
    if (def.kind === 'saber') { o = new THREE.Mesh(rod, saber); o.scale.set(0.07, 0.07, 1.2); }
    else o = models.get(def.shot ?? `BlasterTracer_Pill_TD_${def.bolt}_R${Math.max(2, s.rank)}`).scene.clone();
    if (def.shot === 'ThermalDetonator_Med') o.scale.setScalar(1.6);
    o.position.copy(from); scene.add(o); shotViews.set(s, { o, from, arc: def.arc ?? 0, spin: def.kind === 'saber' }); blast(from, def.bolt === 'Red' ? 0.8 : 0.45, colorOf(s.key), 0.12);
  }
  function moveShot(s, v) {
    const spot = (k, out) => { aimAt(s, B); out.lerpVectors(v.from, B, k); out.y += Math.sin(k * Math.PI) * v.arc; return out; }, k = Math.min(1, s.t / s.time);
    spot(k, v.o.position); if (v.spin) v.o.rotation.y += 0.7; else v.o.lookAt(spot(Math.min(1.02, k + 0.02), A));
  }
  function visit(s) {                                                // the special, or the thrown power-up, on its way
    const y = floorAt(s.x, s.z), name = s.model ?? (s.kind === 'seismic' ? 'SeismicCharge' : s.kind ? 'ThermalDetonator_Med' : null);
    if (!name || !models.get(name)) return void visitors.push({ s, o: null, y });
    const o = clone(models.get(name).scene); o.position.set(s.x, y, s.z); scene.add(o); visitors.push({ s, o, y });
  }
  function moveVisitor(v) {
    const { s, o, y } = v, k = Math.min(1, s.t / s.time); if (!o) return;
    if (s.model === 'Ship_YWing_NPC') { o.position.set(s.x - (1 - k) * 90, y + 16, s.z); o.rotation.y = Math.PI / 2; }
    else if (s.model === 'Furniture_Speeder_Barc_01') { o.position.set(s.x - (1 - k) * 40, y + 0.3, s.z); o.rotation.y = Math.PI / 2; }
    else if (s.kind) { o.position.set(s.x, y + (1 - k) * 14, s.z); o.scale.setScalar(s.kind === 'seismic' ? 0.7 : 2); }
  }
  function showDrop(p) {                                             // the original picture of the power-up, floating over the way
    const look = new THREE.SpriteMaterial({ map: picture(POWERUPS[p.kind].icon + '.dds'), fog: false, depthTest: false }), o = new THREE.Sprite(look); o.scale.setScalar(3); o.renderOrder = 7; o.position.set(p.x, floorAt(p.x, p.z) + 2, p.z); scene.add(o); dropViews.set(p, o);
  }
  const hideDrop = (p) => { const o = dropViews.get(p); o?.removeFromParent(); o?.material.dispose(); dropViews.delete(p); };

  // ---- sounds and voices ----
  const last = new Map(), sound = (id) => { const now = performance.now(); if (!id || now - (last.get(id) ?? 0) < 80) return; last.set(id, now); gameSound('play', id)?.catch?.(() => {}); };
  // voices: one after the other, each with its original speech box
  const queue = []; let said = 0;
  const any = (list) => list[Math.floor(Math.random() * list.length)], told = new Set(); let quietUntil = 0, music = 0;
  const speak = ({ id, then }) => { const [who, text] = lines[id] ?? [], time = text ? Math.max(3.5, 2.2 + text.split(' ').length * 0.27) : 5; quietUntil = performance.now() + time * 1000 + 700; if (said) gameSound('stop', said); said = id; sound(id); if (who) hud?.talk(who, text, time); then?.(); };
  const say = (id, over = false) => { if (!id) return; if (over) { queue.length = 0; speak({ id }); } else if (performance.now() >= quietUntil && !queue.length) speak({ id }); };
  const line = (id, then) => { if (id) queue.push({ id, then }); };
  const play = (id) => { if (music === id) return; if (music) gameSound('stop', music); music = id; gameSound('play', id)?.catch?.(() => {}); };

  // ---- what happens in the battle ----
  const happen = {
    build(t) { showTurret(t); sound(FX.deploy); if (t.key === 'ParticleBeam') cue('beam'); }, upgrade(t) { changeTurret(t); sound(FX.upgrade); cue('upgrade'); },
    begin() { hud.waves(); play(stage.music[1]); queue.length = 0; if (script) say(script.start, true); }, lock(t) { sound(TOWERS[t.key].sounds?.[(modelRank(t.rank) - 1) / 2]); },
    sell(t) { const v = turretViews.get(t); plans.delete(t.slot); if (v) sink(t.slot, t.rank, v); else setBase(t.slot, 0); sound(FX.coins); if (menuOf === t.slot) close(); },
    spawn(d) { showDroid(d); const def = DROIDS[d.kind]; if (!script && def.tip && !told.has(d.kind)) { told.add(d.kind); say(def.tip); } },
    shoot(s) { showShot(s); sound(TOWERS[s.key].sounds?.[(modelRank(s.rank) - 1) / 2]); },
    hit(s) { const def = TOWERS[s.key]; blast(aimAt(s, A), s.splash ? s.splash * 0.75 : 0.6, colorOf(s.key), s.splash ? 0.35 : 0.1); sound(def.hit); },
    stun(t) { blast(A.set(t.x, t.y + 1, t.z), battle.stats(t).range, LOOK.stun, 0.5); sound(TOWERS[t.key].sounds[(modelRank(t.rank) - 1) / 2]); },
    income(t) { blast(A.set(t.x, t.y + 2, t.z), 1.6, 0xffe060, 0.4); },
    death(d) { const v = droidViews.get(d), big = DROIDS[d.kind].big; if (v) blast(A.copy(v.root.position).setY(v.root.position.y + 1), big ? 4 : 1.6, 0xffa04a, big ? 0.5 : 0.25); if (v?.root.visible) float(A.setY(A.y + 1.6), '+' + d.pay); dropDroid(d, true); sound(big ? TANK_DEATH : DEATH); if (battle.kills === 2) cue('kills 2'); },
    leak(d) { const v = droidViews.get(d); if (v) blast(v.root.position, 4, 0xff5030, 0.5); dropDroid(d, false); sound(FX.leak); if (script && !told.has('leak')) { told.add('leak'); line(script.leak); } },
    wave(w) { hud.waves(); if (script) return; const final = w === battle.waves.length; if (final && stage.boss) { play(stage.music[2]); if (stage.taunt.length) say(any(stage.taunt), true); } else say(any(final ? VOICE.last : stage.taunt.length && w % 3 === 2 ? stage.taunt : VOICE.incoming)); },
    drop(p) { showDrop(p); sound(FX.spawnPower); cue('drop'); }, gone: hideDrop, take(p) { hideDrop(p); sound(FX.takePower); cue('take'); }, throw() { cue('throw'); },
    strike(s) { visit(s); if (s.say) say(s.say, true); if (s.id === 4) sound(FX.strike); },
    boom(s) { const y = floorAt(s.x, s.z); if (s.id === 4) beam(B.set(s.x, y + 120, s.z), A.set(s.x, y, s.z), 0x80ff90, 2.2, 0.9); blast(A.set(s.x, y + 1, s.z), s.splash, s.stun ? LOOK.stun : 0xffa04a, 0.7); sound(s.boom); const i = visitors.findIndex((v) => v.s === s); if (i >= 0) visitors.splice(i, 1)[0].o?.removeFromParent(); },
    end(won) { allGameSounds('stop'); music = 0; play(stage.music[3]); close(); say(won && script ? script.won : any(won ? [...VOICE.won, ...VOICE.cleared] : VOICE.lost), true); setTimeout(() => { if (!dead) onEnd(won, battle.score, battle); }, 3600); },
  };

  // ---- the deck ---- the six turrets the menu on a place offers, and a special for the bar
  const usable = SPECIALS.filter((s) => s.from <= n), kept = saved();
  let special = usable.find((s) => s.id === kept.special) ?? null, deck = (kept.towers ?? []).filter((k) => TOWERS[k]?.from <= n);
  const room = () => 6; deck = deck.slice(0, room()); if (!deck.length) deck = [open[0], ...open.slice(1).slice(1 - room())].map((t) => t.key);      // the blaster and the newest five
  for (const t of open) if (t.from > (kept.seen ?? n) && deck.length < room() && !deck.includes(t.key)) deck.push(t.key);      // new since the last battle
  const store = () => { saves.cwaTdDeck = JSON.stringify({ towers: deck, special: special?.id ?? 0, seen: Math.max(n, kept.seen ?? 0) }); };

  // menuOf: place the menu is open on; card: what the panel at the right shows; pocket: collected power-ups; aiming: the special or { pocket, kind } to be placed by the next click
  let battle, hud = null, menuOf = -1, card = null, hover = null, pocket = [], aiming = null, target = null, over = -1, paused = false, running = false, speed = 1, dead = false, shown = 0, cues = [], stage1 = null;
  // the first stage's script: the lines by the clock, and those that wait for something to happen. It also opens up the turrets one after the other, as in the recording.
  const cue = (what) => { const now = cues.filter(([when]) => when === what); if (!now.length) return; cues = cues.filter((c) => !now.includes(c)); for (const [, id] of now) line(id); if (what === 'beam') stage1 = null; };
  const follow = () => { if (battle.over) return; for (let i = 0; i < cues.length; i++) { const [when, id, gift] = cues[i]; if (typeof when !== 'number' || when > battle.clock) continue; cues.splice(i--, 1); line(id); if (gift) { battle.gain(gift); stage1 = ['ParticleBeam']; } } };
  const close = () => { menuOf = -1; card = hover = null; hud?.menu(null); };
  const price = (title, cost) => { const s = `${title} (<font color="#4fd0ff">${cost}</font>)`; return title.length > 14 ? `<font size="${title.length > 16 ? 14 : 15}">${s}</font>` : s; };      // the buttons have room for one line
  function openMenu(slot) {
    const t = battle.at(slot), next = t && battle.better(t), [x, y, z] = place.slots[slot], list = []; menuOf = slot; card = hover = null; aiming = null; sound(FX.choose);
    const over = (show, range) => (on) => { card = on ? show : null; hover = on ? [x, y, z, range] : null; }, done = (ok) => { if (ok === null || ok === false) sound(FX.bad); else close(); };
    if (!t) for (const k of stage1 ?? deck) list.push({ icon: TOWERS[k].icon, label: price(TOWERS[k].title, battle.price(k)), over: over([1, k, 1], TOWERS[k].range), act: () => done(battle.build(k, slot)) });
    if (next) list.push({ icon: 36, label: price('Upgrade', next.cost), over: over([3, t.key, t.rank], next.range), act: () => done(battle.upgrade(t)) });
    if (t && n) list.push({ icon: 2, label: price('Sell', battle.worth(t)), over: over([2, t.key, t.rank], battle.stats(t).range), act: () => { battle.sell(t); close(); } });      // selling is explained on the second stage; the first has no button for it
    if (!list.length) return void close();
    hud.menu(list);
  }
  function restart() {
    close(); for (const [t, v] of turretViews) { moveBeam(t, v, false); v.root.removeFromParent(); } turretViews.clear(); plans.clear(); for (const x of sinking.splice(0)) x.v.root.removeFromParent(); place.slots.forEach((_, i) => setBase(i, 0));
    for (const d of [...droidViews.keys()]) dropDroid(d, false); for (const v of shotViews.values()) v.o.removeFromParent(); shotViews.clear();
    for (const p of [...dropViews.keys()]) hideDrop(p); for (const v of visitors.splice(0)) v.o?.removeFromParent();
    battle = new Battle(n, place, (what, x) => { if (battle) happen[what]?.(x); }, special); aiming = target = null; pocket = []; paused = running = false; speed = 1; shown = battle.score; told.clear(); queue.length = 0; quietUntil = 0; hud?.hush();
    cues = script ? [...script.lines] : []; stage1 = n ? null : ['BlasterTurret']; allGameSounds('stop'); music = 0;
  }
  const act = {
    start() { if (!deck.length) deck = open.slice(0, 6).map((t) => t.key); store(); battle.special = special; running = true; if (script) for (const id of script.before) line(id); else say(stage.say[1], true); },
    deck(key, add) { if (!key) return; if (!add) deck = deck.filter((k) => k !== key); else if (!deck.includes(key) && deck.length < room()) deck.push(key); },
    special(s, add) { special = add ? s : null; if (deck.length > room()) deck.length = room(); },
    slot(i) {                                                        // the bar: collected power-ups, and the special in the green place
      if (!running || battle.over) return; close();
      if (special && i === 5) { if (battle.specialWait <= 0) { aiming = aiming === special ? null : special; sound(FX.choose); } }
      else if (pocket[i]) { aiming = aiming?.pocket === i ? null : { pocket: i, kind: pocket[i], splash: POWERUPS[pocket[i]].splash }; sound(FX.choose); }
    },
    skip: () => { if (running) { battle.skip(); hud.waves(true); } }, close, zoom(k) { far = Math.min(130, Math.max(28, far * (1 + k * 0.15))); }, pan(x, y) { shift(-x * far * 0.03, -y * far * 0.03); }, bars(on = !bars) { bars = on; },
    pause(on = !paused) { if (!running) return; paused = on; hud.pause(paused); }, speed() { speed = speed === 1 ? 2 : 1; },
    restart() { restart(); open.length > 6 || usable.length ? hud.choose() : (hud.begin(), act.start()); play(stage.music[0]); if (!script) say(stage.say[0], true); }, exit: () => onExit(),
  };

  // ---- camera and mouse ---- drag or WASD moves the view, the wheel zooms
  const view = document.createElement('div'); view.className = 'tdview'; document.body.append(view);
  const span = Math.max(...[0, 1].map((k) => { const v = place.routes.flat().map((p) => p[k]); return Math.max(...v) - Math.min(...v); }));
  const [seenAt, side0, leaning, away] = CAMERAS[n], look = new THREE.Vector3(...seenAt), facing = THREE.MathUtils.degToRad(side0), ray = new THREE.Raycaster(), at = new THREE.Vector2(), keys = new Set(), plane = new THREE.Plane(UP, 0);
  const lean = THREE.MathUtils.degToRad(leaning), flatly = Math.cos(lean), high2 = Math.sin(lean), back = new THREE.Vector3();
  let far = away, drag = null; const quit = new AbortController(), on = { signal: quit.signal };
  const shift = (x, z) => { look.x += x * Math.cos(facing) + z * Math.sin(facing); look.z += z * Math.cos(facing) - x * Math.sin(facing); };
  const point = (e, y, out) => { ray.setFromCamera(at.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera); plane.constant = -y; return ray.ray.intersectPlane(plane, out); };
  const slotAt = (e) => { let best = -1, near = 2.6; place.slots.forEach(([x, y, z], i) => { if (!point(e, y, A)) return; const d = Math.hypot(x - A.x, z - A.z); if (d < near) { near = d; best = i; } }); return best; };
  const onScreen = (o, up = 0) => { const v = new THREE.Vector3(o.x, o.y + up, o.z).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  const under = (e, list, spot, reach) => { let best = null, near = reach; for (const [k, v] of list) { const [x, y] = onScreen(...spot(v, k)), d = Math.hypot(x - e.clientX, y - e.clientY); if (d < near) { near = d; best = k; } } return best; };
  view.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; view.setPointerCapture(e.pointerId); }, on);
  view.addEventListener('pointermove', (e) => {
    over = slotAt(e); if (aiming && point(e, foot, A)) aim.position.set(A.x, floorAt(A.x, A.z) + 0.3, A.z);
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) { const k = far * 0.77 / innerHeight; shift(-dx * k, -dy * k * 1.2); }
  }, on);
  view.addEventListener('pointerup', (e) => {
    const click = drag && drag.moved <= 6; drag = null;
    if (!click || !running || battle.over) return;
    if (e.button === 2) { aiming = null; return close(); }
    if (aiming) { point(e, foot, A); if (aiming === special) battle.useSpecial(A.x, A.z); else { battle.throwPower(aiming.kind, A.x, A.z); pocket.splice(aiming.pocket, 1); } aiming = null; return; }
    const p = under(e, dropViews, (o) => [o.position], 45); if (p) { if (POWERUPS[p.kind].damage && pocket.length >= 5) return say(VOICE.full); const bomb = battle.take(p); if (bomb) pocket.push(bomb); return; }
    const slot = slotAt(e); if (slot >= 0) return openMenu(slot);
    close(); target = under(e, droidViews, (v, d) => [v.root.position, DROIDS[d.kind].height * 0.5], 34);
  }, on);
  view.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  view.addEventListener('wheel', (e) => { e.preventDefault(); act.zoom(Math.sign(e.deltaY) * 0.5); }, { ...on, passive: false });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#windows .game, #windows .dialog')) return;
    e.stopPropagation(); keys.add(e.code); if (e.repeat) return;     // the hub's own keys stay out of it
    const k = /^Digit([1-6])$/.exec(e.code); if (k) act.slot(k[1] - 1);
    if (e.code === 'Space') { e.preventDefault(); act.bars(true); } if (e.code === 'KeyP') act.pause(); if (e.code === 'KeyF') act.speed(); if (e.code === 'KeyN') act.skip();
    if (e.code === 'Escape') { if (menuOf >= 0 || aiming) { aiming = null; close(); } else { act.pause(true); act.exit(); } }
  }, { ...on, capture: true });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') act.bars(false); }, { ...on, capture: true }); addEventListener('blur', () => keys.clear(), on);

  let post = samples === null ? null : createPost(renderer, scene, camera, samples); post?.setBloom(bloom);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post?.setSize(innerWidth, innerHeight); }, on);

  const clock = { t: 0 };
  function update(dt) {
    if (dead) return;
    const held = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0), go = dt * far * 0.6, wide = span / 2 + 15;
    shift((held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft')) * go, (held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp')) * go);
    look.x = Math.min(cx + wide, Math.max(cx - wide, look.x)); look.z = Math.min(cz + wide, Math.max(cz - wide, look.z));
    camera.position.copy(look).add(back.set(Math.sin(facing) * flatly, high2, Math.cos(facing) * flatly).multiplyScalar(far)); camera.lookAt(look); camera.updateMatrixWorld(); right.setFromMatrixColumn(camera.matrixWorld, 0);

    const run = paused || !running ? 0 : dt * speed;
    if (run) { battle.update(run); if (dead) return; follow(); }
    if (queue.length && !paused && performance.now() >= quietUntil) speak(queue.shift());
    if (shown < battle.score) shown = Math.min(battle.score, shown + Math.max(15, (battle.score - shown) * 0.8) * dt);      // counts up, as in the recording
    arrows.forEach((a) => { const k = (clock.t / a.time + 1 - a.order) % 1; a.material.opacity = k < 0.15 ? k / 0.15 : Math.max(0, 1 - (k - 0.15) / 0.425); }); clock.t += dt;
    movePlans(run); for (const b of bases) if (b) moveBase(b, run); moveSinking(run);
    for (const [t, v] of turretViews) { moveTurret(t, v, run); if (TOWERS[t.key].kind === 'beam') moveBeam(t, v, !!t.held && !!t.target && !t.target.dead && !battle.over); }
    for (const [d, v] of droidViews) moveDroid(d, v, battle.over ? 0 : run);
    for (const [s, v] of shotViews) if (s.done) { v.o.removeFromParent(); shotViews.delete(s); } else moveShot(s, v);
    for (const v of visitors) moveVisitor(v);
    for (const [p, o] of dropViews) o.material.opacity = p.t < 4 ? 0.5 + 0.5 * Math.sin(p.t * 10) : 1;
    for (let i = fallen.length; i--;) { const f = fallen[i]; f.age += run; f.mixer.update(run); if (f.sink > 0) { const k = Math.min(f.sink, run * 9); f.sink -= k; f.root.position.y -= k; } if (f.age > 2) f.root.position.y -= run * 1.5; if (f.age > 4) { f.root.removeFromParent(); fallen.splice(i, 1); } }
    for (let i = blasts.length; i--;) { const b = blasts[i], k = (b.age += run) / b.time; if (k >= 1) { b.m.removeFromParent(); if (!b.fire) b.m.material.dispose(); blasts.splice(i, 1); } else if (b.fire) { b.m.material = frames[Math.floor(k * 8)]; b.m.scale.setScalar(b.size); } else { if (b.size) b.m.scale.setScalar(b.size * (0.3 + 0.7 * Math.sqrt(k))); b.m.material.opacity = 0.7 * (1 - k); } }

    for (let i = floats.length; i--;) { const f = floats[i]; f.age += run; f.o.position.y += run * 1.1; f.o.material.opacity = Math.min(1, (2.6 - f.age) * 1.5); if (f.age > 2.6) { f.o.removeFromParent(); f.o.material.dispose(); floats.splice(i, 1); } }
    const show = hover; if (menuOf >= 0) { const [x, y, z] = place.slots[menuOf], [px, py] = onScreen({ x, y, z }); hud.menuAt(px - 62, py + 10); }
    range.visible = !!show; if (show) { range.position.set(show[0], show[1] + 0.15, show[2]); range.scale.setScalar(show[3]); }
    aim.visible = !!aiming; if (aiming) aim.scale.setScalar(aiming.splash || 5);
    hud.update(dt); post ? post.render() : renderer.render(scene, camera);
  }
  function dispose() {
    dead = true; quit.abort(); hud.remove(); view.remove(); allGameSounds('stop');
    for (const m of [...models.values(), ground]) m.scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const x of own) x.dispose(); for (const t of pictures) t.dispose(); pictures.clear();   // the loader keeps the files; they go back to the GPU if used again
    sun.shadow.map?.dispose(); post?.renderTarget1.dispose(); post?.renderTarget2.dispose(); for (const p of post?.passes ?? []) p.dispose?.(); post = null;
    renderer.toneMapping = before.mapping; renderer.toneMappingExposure = before.exposure;
  }
  restart();
  const boss = () => battle.droids.find((d) => DROIDS[d.kind].boss) ?? null;
  hud = await createHud({ act, state: () => ({ battle, deck, special, pocket, card, picked: menuOf >= 0 ? battle.at(menuOf) : null, aiming, paused, stage: n, score: Math.round(shown), target: target ?? boss() }) });
  act.restart(); await warmUp(renderer, scene, camera, post?.renderTarget1 ?? null);
  return { stage, update, openMenu, dispose, act, camera, scene, look, hud, heights, get battle() { return battle; }, get deck() { return deck; }, get running() { return running; }, get lines() { return queue.map((q) => q.id); }, get facing() { return facing; }, setFar(v) { far = v; }, screen: (i) => onScreen(new THREE.Vector3(...place.slots[i])), RANK_COUNT };
}
