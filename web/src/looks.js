// What the player's character looks like: species, features, clothes, weapons and lightsabers, as chosen in the My Character window and the shops.
// Choices and models: tools/build-custom.mjs. Remembered (saves.js: with the account).
import { saves } from './saves.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { applyTextures, loadDDS } from './textures.js';
import { bladeEffect, readyShot, shoot } from './effects.js';
import { play, readySounds } from './audio.js';
import { GENDER, keepGender } from './me.js';

export const SLOT = { head: 1, hands: 2, body: 3, feet: 4, hilt: 7, hilt2: 8, shape: 10, gem: 11, shape2: 12, gem2: 13, face: 15, style: 16, skin: 17, beard: 18, hair: 21, eyes: 22 };
const CLOTHES = [1, 2, 3, 4];
// Each item of clothing lists the regions of the body it covers (`hides`, from the game's object files), and every piece of a model knows its own.
// Sleeves and trouser legs come long, middle and short: gloves and boots hide the lengths that do not suit them. Of what is left the longest is worn.
const BEAM = /LightRay/i;                                // lamp beams keep their own picture in every colour of the armour or gun
const LENGTHS = [[12, 13, 20], [14, 15, 21]];
// A piece of a sleeve or leg can belong to two lengths: it goes only when both do.
const LONG = LENGTHS.flat().reduce((n, b) => n | 1 << b, 0), gone = (region, hide) => (region & hide & ~LONG) || ((region & LONG) && !(region & LONG & ~hide));
function covered(clothes) {
  let hide = clothes.reduce((n, x) => n | x.hides, 0);
  for (const list of LENGTHS) { const on = list.find((b) => !(hide >>> b & 1)); for (const b of list) if (b !== on) hide |= 1 << b; }
  return hide;
}

export let custom = null;                                 // custom.json
let items = null, avatar = null, look = null, worn = [], turn = 0, saber = null, onShow = false, stances = null;
const trial = {};                                         // slot -> item being tried on, not bought yet
let trialRace = null, trialGender = null, bare = false, dirty = false;
const changed = [];
export const onLook = (f) => { changed.push(f); };
export const itemOf = (id) => items?.get(Number(id));
export const wearing = () => look;

// Women have species, heads, features and cuts of clothes of their own (custom.women, `her`).
const speciesOf = (gender) => (gender === 'female' ? custom.women : custom.races), BOTH = [SLOT.hair, SLOT.eyes];      // colours are the same for both
const fits = (x, race, gender) => !x.race || (x.race === race && (BOTH.includes(x.slot) || (x.gender ?? 'male') === gender));
export const species = () => Object.values(speciesOf(look.gender));
// The same features for someone of the other gender, as far as there are any: colours, skin and designs of the same name. The rest starts as a new character's.
function carry(features, race, gender) {
  const to = { ...speciesOf(gender)[race].start };
  for (const [slot, id] of Object.entries(features)) { const same = counterpart(id, race, gender); if (same && slot in to) to[slot] = same.id; }
  return to;
}
// The same feature for that gender, if there is one.
export function counterpart(id, race, gender) {
  const x = items.get(Number(id)); if (!x || x.race !== race) return null;
  return fits(x, race, gender) ? x : [...items.values()].find((y) => y.slot === x.slot && y.race === race && y.gender === (gender === 'female' ? 'female' : undefined) && (x.key ? y.key === x.key : y.name === x.name)) ?? null;
}

const read = () => { try { return JSON.parse(saves.cwaLook || '{}') ?? {}; } catch { return {}; } };
// With an account the gender is kept there (me.js), not with the look.
const save = () => { const { gender, ...rest } = look; saves.cwaLook = JSON.stringify(GENDER ? rest : look); };
export async function loadChoices() {
  if (custom) return custom;
  const data = await (await fetch('./assets/ui/custom.json')).json();
  items = new Map(data.items.map((x) => [x.id, x]));
  const old = read();
  custom = data;
  look = lookOf(old, GENDER ?? (old.gender === 'female' ? 'female' : 'male'));
  if (GENDER && !old.race) save();                         // a new character: the padawan's clothes, first entry in the database
  if (old.saber && !old.saber[7] && 'held' in old) delete look.saber[7];   // older saves lost their hilt just by opening the page
  return custom;
}
// Complete and valid looks out of whatever was kept, or came from another player.
function lookOf(old, gender) {
  const data = custom, race = Object.hasOwn(data.races, old.race ?? '') ? old.race : 'Human', { hilt, gem, shape } = data.start;
  const good = (list, fallback) => ({ ...fallback, ...Object.fromEntries(Object.entries(list ?? {}).filter(([slot, id]) => items.get(id)?.slot === [7, 11, 10][[8, 13, 12].indexOf(+slot)] || items.get(id)?.slot === +slot)) });
  // The gender is the account's; these looks may have been left in this browser by someone else, or before a change on another computer.
  const was = old.features && Object.values(old.features).some((id) => items.get(id)?.gender === 'female') ? 'female' : 'male', first = speciesOf(was)[race].start;
  let features = good(old.features, first);
  for (const s in features) if (!fits(items.get(features[s]), race, was)) features[s] = first[s];
  if (was !== gender) features = carry(features, race, gender);
  // older saves only knew whether the helmet was on. 0: nothing there
  const wear = old.wear ?? { ...data.start.clothes, ...(old.helmet === false && { 1: 0 }) }, clothes = Object.fromEntries(CLOTHES.map((s) => [s, items.get(wear[s])?.slot === s ? wear[s] : 0]));
  return { race, gender, features, wear: { ...clothes, 3: clothes[3] || data.start.clothes[3] }, saber: good(old.saber, { 7: hilt, 11: gem, 10: shape }), held: old.held === 'saber' || items.get(old.held)?.weapon ? old.held : null };   // held: 'saber', a weapon's number, or nothing
}

// ---- body, head and features ----
const files = new Map(), loader = new GLTFLoader();
const model = (glb) => files.get(glb) ?? (files.set(glb, loader.loadAsync('./assets/glb/' + glb).catch((e) => { files.delete(glb); throw e; })), files.get(glb));

// One part as a mesh on the player's own bones.
async function part(glb, slot, change, on) {
  const { scene } = await model(glb), out = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const m = new THREE.SkinnedMesh(o.geometry, o.material.clone());
    m.material.side = THREE.FrontSide; m.material.userData = { ...o.material.userData, ...(!BEAM.test(o.material.userData.dds) && change) };
    m.name = 'look_' + slot; m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
    m.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => on.getObjectByName(b.name)), o.skeleton.boneInverses), new THREE.Matrix4());
    out.push(m);
  });
  return out;
}
const now = () => {
  const race = trialRace ?? look.race, gender = trialGender ?? look.gender, worn = { ...(trialRace ? speciesOf(gender)[race].start : look.features), ...trial }, on = gender !== look.gender ? carry(worn, race, gender) : worn, get = (s) => itemOf(on[s]);
  return { race, gender, get, clothes: CLOTHES.filter((s) => !(bare && s === SLOT.head)).map((s) => itemOf(look.wear[s])).filter(Boolean) };
};
// Tells the rest once he looks the way he will be seen outside the window.
function settled() { if (dirty && !bare && !trialRace && !trialGender && !Object.keys(trial).length) { dirty = false; for (const f of changed) f(); } }
// All that is seen of someone with these looks, as meshes on the bones of `on`.
async function dressed({ race, gender, get, clothes }, on) {
  const r = speciesOf(gender)[race], cut = (x) => (gender === 'female' ? x.her : x), piece = (glb, slot, change) => part(glb, slot, change, on);
  const skin = get(SLOT.skin), style = get(SLOT.style), hair = get(SLOT.hair)?.tint, eyes = get(SLOT.eyes)?.tint, mark = get(SLOT.face)?.overlay, beard = get(SLOT.beard);
  const onTails = race === 'Twilek', tint = hair && { tint: [...hair, 1] };
  const parts = [piece(r.body, 'body', { dds: skin.body }), piece(r.head, 'head', { dds: skin.head, face: { eyes, overlay: onTails ? null : mark } })];
  if (style?.glb) {
    const tex = style.bySkin?.[skin.key] ?? style.tex ?? Object.values(style.bySkin ?? {})[0];
    parts.push(piece(style.glb, 'style', { dds: tex, ...(tint && { set: tint }), ...(onTails && { face: { overlay: mark } }) }));
  }
  if (beard?.glb) parts.push(piece(beard.glb, 'beard', { dds: beard.tex, ...(tint && { set: tint }) }));
  for (const x of clothes.map((x) => ({ slot: x.slot, ...cut(x) }))) parts.push(piece(x.fit?.[race] ?? x.glb, 'wear' + x.slot, x.tex && { dds: x.tex }));
  const hide = covered(clothes.map(cut)), list = (await Promise.all(parts)).flat().filter((m) => !gone(m.material.userData.region, hide)), group = new THREE.Group();
  list.forEach((m) => group.add(m)); applyTextures(group);
  await Promise.all(list.map((m) => m.material.map?.ready));
  return list;
}
async function dress() {
  if (!avatar || !custom) return;
  const mine = ++turn, who = now(), [list] = await Promise.all([dressed(who, avatar.scene), avatar.readyBody(who.gender), stances && ways(who.gender)]);
  if (mine !== turn) { list.forEach((m) => m.material.dispose()); return; }   // something else was picked meanwhile
  for (const m of worn) { m.removeFromParent(); m.material.dispose(); m.skeleton.dispose(); }
  avatar.scene.children.filter((o) => o.isMesh && /^(body|head|helmet|tunic|boots)(_\d+)?$/.test(o.name)).forEach((o) => o.removeFromParent());   // what character.glb came with
  for (const m of worn = list) avatar.scene.add(m);
  avatar.setBody(who.gender);
  settled();
}

// ---- weapons put away ---- for the figure in the profile. The game had no such places: its "holster" animation only puts the blade out. So these are ours.
// Directions as he was made: x to his left, y up, z the way he faces. long/thin: where the weapon's length and its flat side go; for guns the length runs along z, for all others along y.
const tilt = (a) => [-Math.sin(a), Math.cos(a), 0], BACK = { bone: 'spineUpper', at: [0, 0.06, 0], out: [0, 0, -1] };
const PLACES = {
  belt: (left) => ({ bone: 'pelvis', at: [left ? 0.13 : -0.13, -0.1, 0.03], out: [left ? 1 : -1, 0, 0.25], y: [0, 1, 0] }),
  double: () => ({ bone: 'pelvis', at: [0, -0.02, 0], out: [0, 0, -1], y: [0.98, 0.17, 0] }),
  pistol: () => ({ bone: 'R_hip', at: [-0.09, -0.14, 0], out: [-1, 0, 0], z: [0, -1, 0] }),
  gun: (long) => ({ ...BACK, z: tilt(long > 1.2 ? 0.3 : 0.6) }), pole: () => ({ ...BACK, y: tilt(0.35) }),
};
const ray = new THREE.Raycaster(), ARM = /clav|shoulder|elbow|forearm|wrist|wield|thumb|flipper|index/i;
function putAway(x, second, scene, list) {
  for (const b of x.blades) { b.removeFromParent(); b.traverse((o) => { if (o.isMesh) { o.material.dispose(); if (o.userData.effect) o.geometry.dispose(); } }); }
  x.blades = []; if (x.kind !== 'bow') x.moving = [];
  const box = new THREE.Box3(), part = new THREE.Box3(); x.it.updateMatrixWorld(true);
  x.it.traverse((o) => { if (o.isMesh && !BEAM.test(o.material.userData.dds)) { o.geometry.computeBoundingBox(); box.union(part.copy(o.geometry.boundingBox).applyMatrix4(o.isSkinnedMesh ? new THREE.Matrix4() : o.matrixWorld)); } });
  const size = box.getSize(new THREE.Vector3()), V = (a) => new THREE.Vector3(...a).normalize();
  const how = x.kind === 'double' ? PLACES.double() : x.kind === 'pistol' ? PLACES.pistol() : /gun|rifle/.test(x.kind) ? PLACES.gun(size.z) : /polearm|bow/.test(x.kind) ? PLACES.pole() : PLACES.belt(second || x.kind === 'onehandgadget');
  const out = V(how.out), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  if (how.bone === 'spineUpper') { X.copy(out); if (how.z) { Z.copy(V(how.z)); Y.crossVectors(Z, X); } else { Y.copy(V(how.y)); Z.crossVectors(X, Y); } }
  else if (how.z) { Z.copy(V(how.z)); X.copy(out).negate(); Y.crossVectors(Z, X); }
  else { Y.copy(V(how.y)); Z.copy(out).addScaledVector(Y, -out.dot(Y)).normalize(); X.crossVectors(Y, Z); }
  const place = new THREE.Matrix4().makeBasis(X, Y, Z), { bones, boneInverses } = list[0].skeleton, i = bones.findIndex((b) => b.name === how.bone), bone = bones[i];
  // How far out his clothes are there: from outside toward him, past the arms.
  const rest = new THREE.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert()), at = rest.add(new THREE.Vector3(...how.at)), now = new THREE.Matrix4().multiplyMatrices(bone.matrixWorld, boneInverses[i]);
  const from = at.clone().addScaledVector(out, 1), body = list.filter((m) => /^look_(body|wear[34])$/.test(m.name)), W = new THREE.Vector4(), I = new THREE.Vector4(); let far = 0;
  for (const up of [-0.06, 0, 0.06]) {
    ray.set(from.clone().addScaledVector(Y, how.z ? 0 : up).addScaledVector(Z, how.z ? up : 0).applyMatrix4(now), out.clone().negate().transformDirection(now));
    const hit = ray.intersectObjects(body, false).find((h) => { const g = h.object.geometry.attributes; W.fromBufferAttribute(g.skinWeight, h.face.a); I.fromBufferAttribute(g.skinIndex, h.face.a); const most = [0, 1, 2, 3].reduce((a, b) => (W.getComponent(b) > W.getComponent(a) ? b : a)); return !ARM.test(h.object.skeleton.bones[I.getComponent(most)].name); });
    if (hit) far = Math.max(far, 1 - hit.distance);
  }
  part.copy(box).applyMatrix4(place); const mid = part.getCenter(new THREE.Vector3()); let near = Infinity;
  for (let c = 0; c < 8; c++) near = Math.min(near, new THREE.Vector3(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z).applyMatrix4(place).dot(out));
  mid.addScaledVector(out, near - mid.dot(out)); place.setPosition(at.addScaledVector(out, far).sub(mid));
  place.premultiply(boneInverses[i]).decompose(x.it.position, x.it.quaternion, x.it.scale); bone.add(x.it);
}
// What he carries, as the profile's Gear page lists it.
const carried = () => {
  const s = look.saber; if (look.held !== 'saber') { const x = itemOf(look.held); return x ? [makeWeapon(x)] : []; }
  return [[7, 11, 10], [8, 13, 12]].map(([h, g, b]) => [itemOf(s[h]), g, b]).filter(([x], i, all) => x && !(i && all[0][0]?.kind === 'double')).map(([x, g, b]) => makeSaber(x, itemOf(s[g]) ?? itemOf(custom.start.gem), itemOf(s[b]) ?? itemOf(custom.start.shape)).then((m) => ({ ...m, kind: x.kind })));
};

// Someone who looks like the player, at ease with his arms down: { root, move, close }. ids: he wears and holds just these things, for the shop's picture of a set
// (without an outfit among them the plain tunic); none: what the player has on, for the profile, with his weapons put away.
// blades: { hilt: [shape, crystal] }, the blade a set's lightsaber came with.
export async function mannequin(ids = null, blades = {}) {
  await loadChoices(); if (!avatar) return null;
  const has = (ids ?? []).map(itemOf).filter((x) => x?.wear), clothes = !ids ? now().clothes : CLOTHES.map((s) => has.find((x) => x.slot === s) ?? (s === SLOT.body ? itemOf(custom.start.clothes[s]) : null)).filter(Boolean);
  if (ids && !has.length) return null;
  const root = new THREE.Group(), scene = cloneRig(avatar.scene), meshes = []; root.add(scene);
  scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) meshes.push(o); }); meshes.forEach((o) => o.removeFromParent());
  const list = await dressed({ ...now(), clothes }, scene); list.forEach((m) => scene.add(m));
  // The set's weapon; a lightsaber with the blade it came with, not his own. Two hilts: one in each hand.
  const saberOf = (x) => { const [shape, gem] = blades[x.id] ?? cameWith(x.id); return makeSaber(x, itemOf(gem), itemOf(shape)); };
  const arms = (ids ?? []).map(itemOf).filter((x) => x && !x.wear && (x.weapon || x.slot === SLOT.hilt)); if (arms.length) await ways();
  const made = await Promise.all(arms.map((x, i) => (x.weapon ? makeWeapon(x) : saberOf(x).then((s) => ({ ...s, bone: i ? 'L_wield' : 'R_wield', kind: x.kind })))));
  for (const x of made) scene.getObjectByName(x.bone).add(x.it);
  const away = ids ? [] : await Promise.all(carried());
  const mixer = new THREE.AnimationMixer(scene); mixer.clipAction((avatar.clips['idle_' + stanceOf(made)] ?? avatar.clips.idle).getClip()).play(); mixer.update(0); root.updateMatrixWorld(true);
  away.forEach((x, i) => putAway(x, i > 0, scene, list)); made.push(...away);       // not the stance he has with his own weapon
  return { root, move(dt) { mixer.update(dt); for (const x of made) for (const e of x.moving) e.update(dt); }, close() { mixer.stopAllAction(); for (const x of made) x.it.traverse((o) => { if (o.isMesh) { o.material.dispose(); if (o.userData.effect) o.geometry.dispose(); } }); for (const m of list) { m.material.dispose(); m.skeleton.dispose(); } } };
}

// ---- for the duels (src/duel/) ----
const unarm = (made) => { for (const x of made) { x.it.removeFromParent(); x.it.traverse((o) => { if (o.isMesh) { o.material.dispose(); if (o.userData.effect) o.geometry.dispose(); } }); } };
// Somebody with these looks and his lightsaber, on bones of his own; without looks the player himself. Who has no lightsaber gets the training one with a green blade, as in Oxide.
const TRAINING = { 7: 236, 11: 950234, 10: 950244 };
export async function duelist(kept, sex) {
  await loadChoices(); const who = kept ? lookOf(kept, sex) : look, gender = who.gender ?? sex ?? 'male', get = (s) => itemOf(who.features[s]), clothes = CLOTHES.map((s) => itemOf(who.wear[s])).filter(Boolean); await avatar.readyBody(gender);
  const root = new THREE.Group(), scene = cloneRig(avatar.scene), old = []; root.add(scene); scene.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) old.push(o); }); old.forEach((o) => o.removeFromParent());
  for (const [name, p, q, s] of avatar.bodies[gender].rest) { const b = scene.getObjectByName(name); if (b) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); } }
  scene.getObjectByName('CharacterRoot')?.quaternion.identity();          // the half turn he has for walking about: the duels' animations are without it
  const s = who.saber ?? {}, saber = itemOf(s[7]) ? s : itemOf(s[8]) ? { 7: s[8], 11: s[13], 10: s[12] } : TRAINING, [meshes, made] = await Promise.all([dressed({ race: who.race, gender, get, clothes }, scene), armsOf({ saber }, 'saber')]);
  meshes.forEach((m) => scene.add(m)); for (const x of made) scene.getObjectByName(x.bone).add(x.it);
  return { root, scene, gender, kind: stanceOf(made), move(dt) { for (const x of made) for (const e of x.moving) e.update(dt); }, close() { unarm(made); for (const m of meshes) { m.material.dispose(); m.skeleton.dispose(); } } };
}
// A master's lightsabers: one in the right hand, a second in the left.
export async function armMaster(scene, sabers) {
  await loadChoices(); const made = await Promise.all(sabers.map(({ hilt, gem, shape }) => makeSaber(typeof hilt === 'object' ? hilt : itemOf(hilt), itemOf(gem), itemOf(shape))));
  made.forEach((x, i) => { let b = null; scene.traverse((o) => { if (o.name.toLowerCase() === (i ? 'l_wield' : 'r_wield')) b = o; }); (b ?? scene).add(x.it); });
  return { move(dt) { for (const x of made) for (const e of x.moving) e.update(dt); }, close() { unarm(made); } };
}

// ---- lightsabers ----
const shade = (c) => new THREE.Color().setRGB(...c, THREE.SRGBColorSpace);
// The game's own blade shaders are not in the packs. This follows its pictures of lit sabers: a white-hot core in a bright, soft glow.
// The glow adds light but also covers a little, so its colour holds against a bright sky without a dark rim.
const glowShader = (tint, { gain, soft, cover }) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { tint: { value: shade(tint) } },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 tint; varying vec3 vN, vV;
    void main(){ vec3 n = vN / max(length(vN), 1e-6), v = vV / max(length(vV), 1e-6);
      float a = pow(clamp(abs(dot(n, v)), 1e-3, 1.), ${soft.toFixed(1)});
      gl_FragColor = vec4(tint * a * ${gain.toFixed(2)}, a * ${cover.toFixed(2)});
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
// The blade models are three shells: a wide and a narrow glow, and the core. The Darksabers have materials of their own, with a black core.
const WIDE = ['80f96d9a', '32b3872f'], CORE = 'db0da58d', BLACK = 'e5ab2e5c';
async function makeSaber(hilt, gem, shape) {
  const [h, b] = await Promise.all([model(hilt.glb), model(shape.glb)]), it = new THREE.Group(), moving = [], blades = [];
  const body = h.scene.clone(); body.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.userData = { ...o.material.userData, dds: hilt.tex }; o.castShadow = true; } });
  applyTextures(body); it.add(body);
  const tint = gem.tint, hot = new THREE.Color(1, 1, 1).lerp(shade(tint), 0.12).multiplyScalar(2.2), black = new THREE.Color(0.004, 0.004, 0.006);
  for (const [y, flip] of hilt.kind === 'double' ? [[0.289, 0], [-0.289, Math.PI]] : [[0.075, 0]]) {   // bladeAttach in the hilts' rig
    const blade = b.scene.clone(); blade.position.y = y; blade.rotation.z = flip;
    let length = 0.9;
    blade.traverse((o) => {
      if (!o.isMesh) return;
      const { def, dds } = o.material.userData, wide = WIDE.includes(def), core = def === CORE || def === BLACK;
      if (core) {
        const skin = shape.tex ?? dds, own = def === CORE && skin && !/^white_square/i.test(skin) ? loadDDS(skin) : null;      // the Zebra blade's stripes, the Gungan blade's water
        o.geometry.computeBoundingBox(); length = o.geometry.boundingBox.max.y;
        o.material = new THREE.MeshBasicMaterial({ color: gem.dark || def === BLACK ? black : hot, map: own, transparent: true, depthWrite: false });   // over the glow
      } else o.material = glowShader(tint, wide ? { gain: 0.75, soft: 2.2, cover: 0.6 } : { gain: 1.15, soft: 0.8, cover: 0.95 });
      o.material.userData = { blade: { kind: core ? 0 : wide ? 2 : 1, color: core ? o.material.color : shade(tint) } };      // for troupe.js
      o.renderOrder = wide ? 1 : core ? 3 : 2; o.castShadow = o.receiveShadow = false; o.frustumCulled = false;
    });
    if (shape.effect) { const fx = await bladeEffect(shape.effect, tint, length); blade.add(fx.group); moving.push(fx); }
    blades.push(blade); it.add(blade);
  }
  return { it, moving, blades };
}
// Any other weapon: one model in the hand it is made for, held the way its kind is held. The bows have moving parts: a string to draw and an arrow.
async function makeWeapon(x) {
  const { scene, animations } = await model(x.glb), it = cloneRig(scene), moving = []; let fire = null;
  if (animations.length) {
    const mixer = new THREE.AnimationMixer(it), [idle, shot] = ['idle', 'attack'].map((n) => mixer.clipAction(animations.find((c) => c.name === n)));
    idle.play(); mixer.update(0); shot.setLoop(THREE.LoopOnce); moving.push(mixer);
    fire = () => shot.reset().setEffectiveWeight(1).crossFadeFrom(idle.reset().play(), 0.2);
    mixer.addEventListener('finished', () => { idle.reset().play(); });
  }
  it.traverse((o) => { if (o.isMesh) { o.frustumCulled = !o.isSkinnedMesh; o.material = o.material.clone(); if (x.tex && !BEAM.test(o.material.userData.dds)) o.material.userData = { ...o.material.userData, dds: x.tex }; o.castShadow = true; } });
  applyTextures(it);
  return { it, moving, blades: [], bone: x.bone ?? 'R_wield', kind: x.kind, attack: x.attack ?? x.kind, fire, shot: x.shot };
}
// Something from the shop in the hand of anyone else: a weapon's or a hilt's number, and a crystal's for a lightsaber.
export async function arm3rd(root, { item, gem }) {
  await loadChoices();
  const x = itemOf(item), made = await (x.weapon ? makeWeapon(x) : makeSaber(x, itemOf(gem ?? custom.start.gem), itemOf(custom.start.shape)));
  root.getObjectByName(made.bone ?? 'R_wield')?.add(made.it);
}
// How he stands with these in his hands: the name of the stance, or null for none.
const stanceOf = (made) => { const [one] = made; return !one ? null : made.length > 1 ? 'dual' : one.attack || one.bone === 'R_wield' ? one.kind : 'standard'; };
let sabers = 0, attackAs = null;
async function arm() {
  const mine = ++sabers, made = await (avatar && custom ? armsOf(look, onShow ? 'saber' : look?.held) : []);
  if (mine !== sabers) return;
  dropArms(saber ?? []);
  for (const x of made) avatar.scene.getObjectByName(x.bone).add(x.it);
  saber = made;
  const [one] = made, kind = stanceOf(made);
  stopFiring(me); avatar.setStance(kind); attackAs = one?.attack ?? kind;
  if (one?.shot) { readyShot(one.shot.fx).catch(() => {}); readySounds(one.shot.sounds.map((s) => s.id)); }
}
const dropArms = (made) => { for (const x of made) { x.it.removeFromParent(); x.it.traverse((o) => { if (o.isMesh) { o.material.dispose(); if (o.userData.effect) o.geometry.dispose(); } }); } };
// What someone with these looks has in his hands.
function armsOf({ saber: s }, held) {
  const list = [];
  if (held && held !== 'saber') list.push(makeWeapon(itemOf(held)));
  else if (held) {
    for (const [h, g, b, bone] of [[7, 11, 10, 'R_wield'], [8, 13, 12, 'L_wield']]) {
      const hilt = itemOf(s[h]); if (!hilt || (h === 8 && itemOf(s[7])?.kind === 'double')) continue;
      list.push(makeSaber(hilt, itemOf(s[g]) ?? itemOf(custom.start.gem), itemOf(s[b]) ?? itemOf(custom.start.shape)).then((x) => ({ ...x, bone, kind: hilt.kind })));
    }
  }
  return Promise.all(list);
}
const ways = (gender = avatar?.gender ?? 'male') => (stances ??= {})[gender] ??= (async () => {
  const end = gender === 'female' ? '_female' : '', [s, a] = await Promise.all([model(`cust/stances${end}.glb`), model(`cust/attacks${end}.glb`), avatar?.readyBody(gender)]);
  avatar?.addClips(s.animations, gender); avatar?.addAttacks(a.animations, gender);
})().catch((e) => { delete stances[gender]; throw e; });
async function draw() {
  if (avatar && (onShow || look?.held)) await ways();
  await arm();
}
// The Lightsabers page shows the sabers whatever is in his hands. If his hands were empty, he keeps them.
export function showSabers(on) {
  if (onShow === on) return;
  onShow = on;
  if (!on && !look.held && (look.saber[7] || look.saber[8])) { look.held = 'saber'; tell(); }
  return guard(draw());
}
// What the first action slot holds: the weapon in his hand (the gadgets are no weapons: nothing in the files is an attack for them), or null.
export function inHand() {
  const id = look?.held === 'saber' ? look.saber[7] ?? look.saber[8] : look?.held, x = itemOf(id);
  return x && x.kind !== 'onehandgadget' ? x : null;
}
// How the attack going on hurts: how the weapon is held, and its shot with its moments (tools/shots.mjs).
export const blow = () => ({ kind: attackAs, shot: saber?.[0]?.shot ?? null });
// The basic attack with what is in his hand. Gives its number, for the other players, or -1.
export function attack() {
  const n = rest.left > 0 || !inHand() || !avatar ? -1 : avatar.attack(attackAs, saber?.[0]?.shot?.lead); if (n < 0) return n;
  pull(me, saber ?? []);
  if (me.firing?.shot.rest) { rest.left = rest.total = me.firing.shot.rest; for (const f of rested) f(); }
  return n;
}
// ---- shots ---- What leaves the gun, when, and how it sounds: tools/shots.mjs. It flies the way the barrel points; bows are held at a slant, their arrow flies straight ahead.
// A shooter: { avatar, firing, at }. at: where his shots are heard from; none for the player himself.
const me = { get avatar() { return avatar; }, firing: null };
function pull(who, arms) { for (const x of arms) { x.fire?.(); if (x.shot) who.firing = { x, shot: x.shot, t: -(x.shot.lead ?? 0), name: who.avatar.acting.at(-1).name, open: null, voices: [] }; } }
const rest = { left: 0, total: 0 }, rested = [];
export const resting = () => rest;
export const onRest = (f) => { rested.push(f); };
const MUZZLE = new THREE.Vector3(), GRIP = new THREE.Vector3(), SIZE = new THREE.Vector3(), ABOUT = new THREE.Quaternion(0, 1, 0, 0);          // his model looks the other way than the guns' barrels point
function stopFiring(who) { const { firing } = who; if (!firing) return; firing.over = true; firing.open?.close(); for (const v of firing.voices) if (v.loop) v.voice?.then((q) => q?.stop()); who.firing = null; }
export function ceaseFire() { stopFiring(me); avatar?.stopAttack(); }          // on leaving a room
function fireOn(dt, who) {
  if (!who.firing) return;
  const { avatar, firing: f } = who, { x, shot } = f, from = f.t, act = avatar.acting.find((a) => a.name === f.name && a.cut == null); f.t += dt;
  if (!act) return stopFiring(who);
  const now = (t) => (t ? t > from && t <= f.t : from <= 0 && f.t > 0);
  for (const s of shot.sounds) {
    if (now(s.at)) f.voices.push({ s, loop: s.to != null, voice: play(s.id, who.at && { at: who.at }) });
    if (s.to != null && now(s.to)) for (const v of f.voices) if (v.s === s) v.voice.then((q) => q?.stop());
  }
  if (now(shot.at)) {
    const on = 'to' in shot, place = (at, turn) => {
      x.it.updateWorldMatrix(true, false); x.it.matrixWorld.decompose(GRIP, turn, SIZE); at.copy(MUZZLE.set(...shot.from)).applyMatrix4(x.it.matrixWorld);
      if (x.kind === 'bow') avatar.root.getWorldQuaternion(turn).multiply(ABOUT);
    };
    shoot(avatar.root.parent, shot.fx, place, { on }).then((q) => { if (!on || !q) return; if (f.over) q.close(); else f.open = q; }).catch((e) => console.warn('shot failed', e));
  }
  if (shot.to != null && now(shot.to)) f.open?.close();
}
export function updateLook(dt) { for (const x of saber ?? []) for (const e of x.moving) e.update(dt); if (rest.left > 0 && (rest.left -= dt) <= 0) { rest.left = 0; for (const f of rested) f(); } fireOn(dt, me); }

// ---- another player ---- on bones of his own (character.js): dressed and armed after the looks the server sent. Drawn together with all others (troupe.js).
export function person(av, troupe) {
  const who = { avatar: av, firing: null, at: () => { const { x, y, z } = av.root.position; return [x, y + 1.2, z]; } }; let place = null, arms = [], turn = 0, as = null;
  const undress = (meshes) => { for (const m of meshes) { m.material.dispose(); m.skeleton.dispose(); } };
  return {
    // Resolves when he is to be seen; false if something newer came in between.
    async wear(kept, gender) {
      const mine = ++turn; await loadChoices();
      const look = lookOf(kept ?? {}, gender), get = (s) => itemOf(look.features[s]), clothes = CLOTHES.map((s) => itemOf(look.wear[s])).filter(Boolean);
      const [meshes, made] = await Promise.all([dressed({ race: look.race, gender, get, clothes }, av.scene), armsOf(look, look.held), av.readyBody(gender), look.held && ways(gender)]);
      const next = mine === turn && await troupe.add(meshes, made); undress(meshes);
      if (mine !== turn) { troupe.remove(next); dropArms(made); return false; }
      stopFiring(who); troupe.remove(place); place = next; dropArms(arms); av.setBody(gender);
      for (const x of arms = made) av.scene.getObjectByName(x.bone).add(x.it);
      const kind = stanceOf(made); av.setStance(kind); as = made[0]?.attack ?? kind;
      if (made[0]?.shot) readyShot(made[0].shot.fx).catch(() => {});
      return true;
    },
    attack(n) { if (as && av.attack(as, arms[0]?.shot?.lead, n) >= 0) pull(who, arms); },
    update(dt) { for (const x of arms) for (const e of x.moving) e.update(dt); fireOn(dt, who); },
    get place() { return place; },
    close() { turn++; stopFiring(who); troupe.remove(place); place = null; dropArms(arms); arms = []; av.mixer.stopAllAction(); av.mixer.uncacheRoot(av.scene); av.root.removeFromParent(); },
  };
}

// ---- changes, from the window ----
const guard = (p) => p.catch((e) => { console.warn('look failed', e); });
const tell = () => { save(); dirty = true; settled(); };
// Has the sabers and the ways of holding them ready before they are first shown. Gives a group to have the graphics card prepare.
export async function readySabers() {
  await loadChoices(); const s = look.saber, g = new THREE.Group();
  const [made] = await Promise.all([makeSaber(itemOf(s[7]) ?? itemOf(custom.start.hilt), itemOf(s[11]) ?? itemOf(custom.start.gem), itemOf(s[10]) ?? itemOf(custom.start.shape)),
    ways()]);
  g.add(made.it); return g;
}
export async function dressAvatar(a) { avatar = a; await loadChoices(); await dress(); await guard(draw()); }
// The heads of men and women are in one row: with a head of the other gender he becomes a woman, or she a man.
const otherGender = (x) => { const g = x?.slot === SLOT.style && x.race === look.race ? x.gender ?? 'male' : look.gender; return g === look.gender ? null : g; };
export function tryOn(slot, id) { trial[slot] = Number(id); if (slot === SLOT.style) trialGender = otherGender(itemOf(id)); return guard(dress()); }
export function trySpecies(id) { const x = itemOf(id); trialRace = x?.race ?? null; trialGender = null; return guard(dress()); }
export function putBack(slot) {
  const had = slot == null ? Object.keys(trial).length || trialRace || trialGender : trial[slot] !== undefined;
  if (slot == null) { trialRace = trialGender = null; for (const s in trial) delete trial[s]; } else { delete trial[slot]; if (slot === SLOT.style) trialGender = null; }
  if (had) guard(dress());
}
export const showBare = (on) => { if (bare !== on) { bare = on; guard(dress()); } };
export async function keep(ids) {
  const list = ids.map(itemOf), sex = list.map(otherGender).find(Boolean);
  if (sex) { await keepGender(sex); look.features = carry({ ...look.features, ...Object.fromEntries(list.filter((x) => x.race === look.race && !x.species).map((x) => [x.slot, x.id])) }, look.race, sex); look.gender = sex; }     // first of all: if the server says no, nothing changes
  for (const x of list) {
    if (x.species) { look.race = x.race; look.features = { ...speciesOf(look.gender)[x.race].start }; } else if (fits(x, look.race, look.gender)) look.features[x.slot] = x.id;
  }
  trialRace = trialGender = null; for (const s in trial) delete trial[s];
  await guard(dress()); tell();
}
// Puts on a piece of clothing; 0 takes off what is in that slot. Nobody goes without an outfit: he gets the plain tunic back, as the game's slot table says.
export async function setClothes(slot, id) {
  look.wear[slot] = itemOf(id)?.slot === slot ? Number(id) : slot === SLOT.body ? custom.start.clothes[slot] : 0;
  await guard(dress()); tell();
}
// For the shops: anything he can wear or hold.
export const canEquip = (id) => { const x = itemOf(id); return !!x && !!(x.wear || x.weapon || x.slot === SLOT.hilt); };
export function isEquipped(id) {
  const x = itemOf(id); if (!x) return false;
  return x.wear ? look.wear[x.slot] === x.id : x.weapon ? look.held === x.id : look.held === 'saber' && (look.saber[7] === x.id || look.saber[8] === x.id);
}
export function equip(id, on = true, blade = null) {
  const x = itemOf(id); if (!canEquip(id)) return Promise.resolve();
  if (x.wear) return setClothes(x.slot, on ? x.id : 0);
  if (!x.weapon && !on && look.saber[8] === x.id && look.saber[7] !== x.id) return setSaber(SLOT.hilt2, 0);
  return hold(on ? x.id : 0, on && (blade ?? cameWith(x.id)));
}
// The blade a lightsaber came with: [shape, crystal]
const cameWith = (id) => itemOf(id)?.blade ?? [custom.start.shape, custom.start.gem];
// A newly taken hilt has the blade it came with; what the player changes about it comes after. blade: put this one on even if he had the hilt already.
export async function setSaber(slot, id, changed = id > 0 && look.saber[slot] !== Number(id), blade = null) {
  const s = look.saber;
  if (id > 0 && (slot === SLOT.hilt || slot === SLOT.hilt2) && (blade || s[slot] !== Number(id))) [s[slot === SLOT.hilt ? SLOT.shape : SLOT.shape2], s[slot === SLOT.hilt ? SLOT.gem : SLOT.gem2]] = blade ?? cameWith(id);
  if (id > 0) s[slot] = Number(id); else delete s[slot];
  if (itemOf(s[7])?.kind === 'double') delete s[8];      // it takes both hands; the page's greyed-out arrows would still put one there
  if (s[8]) { s[13] ??= s[11] ?? custom.start.gem; s[12] ??= s[10] ?? custom.start.shape; }
  if (s[7]) { s[11] ??= custom.start.gem; s[10] ??= custom.start.shape; }
  if (!s[7] && !s[8]) { if (look.held === 'saber') look.held = null; } else if (changed) look.held = 'saber';
  tell(); await guard(draw());
}
// Takes a weapon or his lightsaber in hand; 0 puts it away.
// A lightsaber he takes up is the only one: the other hand is empty until he puts one there. The one he already had stays as he left it, unless its blade is given.
export async function hold(id, blade = null) {
  const x = itemOf(id);
  if (x && !x.weapon) {
    if (blade || look.saber[7] !== x.id) for (const s of [SLOT.hilt2, SLOT.shape2, SLOT.gem2]) delete look.saber[s];
    return setSaber(SLOT.hilt, x.id, true, blade || null);
  }
  look.held = x?.id ?? null; tell(); await guard(draw());
}
