import { MEMBERSHIP, NAME, ROLE } from './me.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyTextures, textureQuality } from './textures.js';
import { buildSky } from './sky.js';
import { createPost, drawLabels, LABELS } from './post.js';
import { Fountain } from './water.js';
import { Octree } from 'three/addons/math/Octree.js';
import { Player } from './player.js';
import { loadCharacter } from './character.js';
import { openStore } from './store.js';
import { HOUSE_PAGE, ask, closeMenu, createHud, howTo, showPrompt } from './hud.js';
import { sayError } from './messages.js';
import { finishStage, gameTitle, launchGroup, openStages, whenStage, finishMission, openMissions, whenMission, backTo, endPlay, finishDuel, openDuelStages, whenDuelStage, finishRace, openRaces, whenRace, finishCards, openCardStages, whenCardStage } from './games.js';
import { readWindows, anyOpen, closeWindow, gameOpen, isOpen, openWindow } from './windows.js';
import { onSetting, settings } from './settings.js';
import { takePortrait } from './portrait.js';
import { attack, blow, ceaseFire, dressAvatar, onLook, readySabers, updateLook } from './looks.js';
import { createChat, heard, heardSoFar, recallAll, stopTyping, typing } from './chat.js';
import { onChange } from './live.js';
import { floorUnder } from './path.js';
import { createBubbles, hush, updateBubbles } from './bubbles.js';
import { LIGHT, setRoomLight } from './roomlight.js';
import { addEffect, clearEffects, updateEffects } from './effects.js';
import { audioRoom, audioState, audioTap, hushRoom, loadingMusic, setVolumes, updateAudio } from './audio.js';
import { sayNow, updateVoices, voicesFor } from './voices.js';
import { TALKS } from './talks.js';
import { settle, whenTitle } from './tournament.js';
import { clearPeople, fillRoom, marker, movingProp, people, playerTag, HIGHER, NAME_AT, NAME_LINE, pushOut, updatePeople, poke } from './people.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { Lift, Lifts } from './lift.js';
import { Flybys } from './flybys.js';
import { breathe, buildOctree, patchTree, warmUp } from './slowly.js';
import { isWorld, openGalaxyMap, talkTo, talkToBreaker, worldHooks } from './worlds.js';
import { boundsOf, clickHouse, crowd, editing, enterHouse, flying, houseHooks, keepIn, leaveHouse, lotOf, lotSky, ownerPanel, updateHouse } from './house.js';
import { createOthers, whenDuel } from './others.js';
import { closeScreens, pauseScreens, updateScreens } from './screens.js';

const qs = new URLSearchParams(location.search);
const FLIP = qs.get('flip') === '1';   // debug only: signs read correctly unmirrored

const hudEl = document.getElementById('hud');
// The game's own loading pictures, with their own bar. Room changes show the next one.
const LOADING = ['01', '02', '03', '04', '05', 'darthmaul'];
const FILL_MS = 1400, FULL_MS = 250, INTRO_MS = 600;     // quickest the bar may fill; how long it stays full; the picture sliding in
let loadingCover = null, loadingReady = null, percent = 0, nextPicture = Math.floor(Math.random() * LOADING.length);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// The picture's own bar is full from the start, under a dark cover that slides off it. The browser's compositor moves the
// cover at the monitor's own rate, also while the room is being built; the picture itself only runs at 24 fps.
// Goes on from wherever it is now, always at the same speed. Returns how long that takes.
function moveBar() {
  if (!loadingCover) return 0;
  const now = new DOMMatrix(getComputedStyle(loadingCover).transform).m41 / loadingCover.offsetWidth * 100;
  const ms = Math.max(0, percent - now) * FILL_MS / 100;
  loadingCover.style.transition = `transform ${ms}ms linear`;
  loadingCover.style.transform = `translateX(${percent}%)`;
  return ms;
}
const setBar = (f) => { percent = Math.min(f * 100, 95); moveBar(); };   // the last bit fills once everything is really ready
function startLoading() {
  if (isOpen('loading')) return loadingReady;
  loadingCover = null; percent = 0; loadingMusic(true);
  return loadingReady = openWindow('loading', { file: `loadingscreen${LOADING[nextPicture++ % LOADING.length]}.swf`, w: 1064, h: 600, size: 'stretch', scaled: 'stretch', kind: 'loading', until: '_root.setLoadingBarPct',
    ready: async (m) => {
      m.set('_root.queue', '_visible', false);            // the caption in the spinner
      const slot = document.createElement('div'); slot.className = 'barcover'; slot.append(document.createElement('i'));
      m.player.parentElement.append(slot); loadingCover = slot.firstChild;
      m.call('setLoadingBarPct', 100);
      await wait(INTRO_MS);                               // building the room would make the picture jerk
    } });
}
async function finishLoading() {
  percent = 100;
  if (loadingCover) await wait(moveBar() + FULL_MS);
}
const stopLoading = () => { loadingCover = null; closeWindow('loading'); loadingMusic(false); };

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.debug.checkShaderErrors = qs.has('shaders');     // asking after every shader makes the page wait for the graphics card
const pixels = () => Math.min(devicePixelRatio, 2) * settings.resolution;
renderer.setPixelRatio(pixels());
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false;                          // it never moves; else everything in it is worked out anew in every frame, also who stands out of sight (people.js)
const camera = new THREE.PerspectiveCamera(60, innerWidth/innerHeight, 0.1, 6000);

// Graphics quality: 0 plain picture, 1 glow, 2 and 3 glow with smoother edges.
const SAMPLES = [0, 0, 2, 4], SHADOWS = [0, 1024, 2048, 4096], LOW = qs.get('quality') === 'low';
let post = null, bloom = 0.28, sky = null, player = null, exposure = 1;
function makePost() {
  post?.renderTarget1.dispose(); post?.renderTarget2.dispose(); for (const p of post?.passes ?? []) p.dispose?.();
  post = LOW || !settings.graphics ? null : createPost(renderer, scene, camera, SAMPLES[settings.graphics]);
  post?.setBloom(bloom);
}
makePost();
const setExposure = () => { renderer.toneMappingExposure = exposure * 2 ** (settings.gamma * 0.8); };
const setDistance = () => { camera.far = 60 * 100 ** (settings.distance / 100); camera.updateProjectionMatrix(); };
setDistance();
onSetting((s, changed) => {
  setVolumes();
  if ('graphics' in changed) makePost();
  if ('resolution' in changed) { renderer.setPixelRatio(pixels()); renderer.setSize(innerWidth, innerHeight); makePost(); }
  if ('shadows' in changed) sky?.setShadows(SHADOWS[s.shadows]);
  if ('texture' in changed) textureQuality(s.texture);
  if ('gamma' in changed) setExposure();
  if ('distance' in changed) setDistance();
  if (player) player.invert = s.invert;
});
textureQuality(settings.texture);

addEventListener('resize', () => {
  post?.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); player?.setAside();
  renderer.setSize(innerWidth, innerHeight);
});

const gltf = new GLTFLoader();
const loadGlb = (url) => new Promise((res, rej) => gltf.load(url, g => { g.scene.userData.clips = g.animations; res(g.scene); }, undefined, rej));

// root that optionally mirrors X to convert ForgeLight's handedness
const world = new THREE.Group();
if (FLIP) world.scale.x = -1;
scene.add(world);

const interactables = [];  // {mesh, action}

function addPiece(root, meta, indoor) {
  if (meta.position) root.position.set(...meta.position);
  if (meta.rotation) root.rotation.set(...meta.rotation);
  if (meta.scale) root.scale.setScalar(meta.scale);
  root.name = meta.name;
  applyTextures(root, { indoor });
  world.add(root);
  return root;
}

// Which Veranda structure pieces are clickable shops -> what the store window shows.
const SHOPS = { LightsaberShop: 'Lightsaber Shop', DroidShop: 'Droid Shop', SpeederbikeShop: 'Speeder Bike Shop', WearablesShop: 'Wearables Shop',
  HousingShop: 'Housing Shop', CustomizeShop: 'Customize', DealBoard: 'Deals' };

// Arcade cabinets in the Lounge and Club -> minigame id in games.js. The one called JediJump shows Crisis on Ziro on its screen.
const ARCADE = { HasbroAttackShip: 1, FleetCommander: 5, ForceConnection: 6, HoloScramble: 8, JediJump: 3, MineBuster: 12, RepublicGunship: 13, StuntGungan: 14 };
const STAR_TYPER = 19;
const ROOM_NAMES = { Veranda: 'Veranda', Hallway: 'Main Hall', Archives: 'Archives', Workshop: 'Workshop', Lounge: 'Lounge', Hangar: 'Hangar',
  WarRoom: 'War Room', TrainingRoom: 'Training Room', LightsaberConstruction: 'Lightsaber Chamber', Club: "Officers' Club" };

let others = null, fountain = null, room = null, battle = null, doors = [], busy = true;

// Repeated props share geometry but not materials (each may be set up differently).
function cloneModel(model) {
  const c = model.userData.clips?.length ? cloneSkinned(model) : model.clone();
  c.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); } });
  return c;
}

const paint = () => new Promise(r => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 50); });   // let the browser show a frame (a hidden tab has none)

// Load a room's models and collision, replacing the current one.
async function buildRoom(id) {
  setBar(0);
  const manifest = await (await fetch(lotOf(id) ? `./assets/housing/${lotOf(id)}.scene.json` : isWorld(id) ? `./assets/worlds/${id}.scene.json` : id === 'Veranda' ? './assets/veranda.scene.json' : `./assets/rooms/${id}.scene.json`)).json();
  const all = manifest.pieces ?? [...manifest.structure, ...manifest.props], { world: planet } = manifest, outdoors = manifest.lot ?? planet;

  battle?.close(); battle = null; leaveHouse(); fountain?.dispose(); fountain = null; room?.flybys?.dispose(); if (room) room.flybys = null;
  interactables.length = 0;
  closeScreens(); ceaseFire(); clearEffects(); clearPeople();
  for (const piece of [...world.children]) {
    piece.traverse(o => { if (o.isMesh) {
      o.geometry.dispose();
      for (const k of ['map', 'aoMap', 'emissiveMap']) o.material[k]?.dispose?.();   // frees GPU memory; re-uploads if used again
      o.material.dispose(); if (o.isInstancedMesh) o.dispose();
    } });
    piece.removeFromParent();
  }

  sky ??= await buildSky(scene, (manifest.sky ?? (await (await fetch('./assets/veranda.scene.json')).json()).sky), renderer);
  sky.setIndoor(manifest.light?.sky); sky.setShadows(SHADOWS[settings.shadows]);
  sky.setAround(outdoors ? lotSky(manifest.light.sky, manifest.light.sky.mesh && await loadGlb('./assets/glb/' + manifest.light.sky.mesh).catch(() => null)) : null);
  exposure = renderer.toneMappingExposure; setExposure();
  bloom = manifest.indoor ? 0.15 + 0.17 * manifest.light.sky.bloom : 0.28; post?.setBloom(bloom);
  await setRoomLight(manifest.light ?? { lamps: await (await fetch('./assets/rooms/veranda.lamps.json')).json() });

  // Read several models at once; repeated props share one model.
  const models = new Map();
  let done = 0;
  const files = [...new Set(all.map(m => m.glb))];
  const next = async () => { for (let g; (g = files.pop());) {
    try { models.set(g, await loadGlb('./assets/glb/' + g)); } catch (e) { console.warn('failed', g, e); }
    setBar(++done / (done + files.length)); await paint();
  } };
  await Promise.all(Array.from({ length: 6 }, next));

  const effects = [];
  let placed = 0;
  const crowds = new Map();                               // on a lot, what stands there often is drawn together
  if (outdoors) for (const m of all) if (m.position && !m.effects && !m.opens && m.name !== outdoors.ship && !models.get(m.glb)?.userData.clips?.length) (crowds.get(m.glb) ?? crowds.set(m.glb, []).get(m.glb)).push(m);
  for (const [g, places] of crowds) if (models.get(g)) { crowd(models.get(g), places, world); if (++placed % 6 === 0) await breathe(); }
  for (const meta of all) {
    if (crowds.get(meta.glb)?.includes(meta)) continue;
    if (++placed % 12 === 0) await breathe();
    const model = models.get(meta.glb);
    if (!model) continue;
    const piece = addPiece(cloneModel(model), meta, !!manifest.indoor);
    if (manifest.indoor) piece.rotation.order = 'YXZ';
    if (model.userData.clips?.length) { movingProp(piece, model.userData.clips); piece.traverse(o => { o.frustumCulled = false; }); }
    for (const e of meta.effects ?? []) effects.push([piece, e]);
    // register shop / arcade interaction
    const shopKey = Object.keys(SHOPS).find(k => meta.name === 'JediTemple_Veranda_' + k);
    const game = meta.game ?? ARCADE[/_Arcade_(\w+)$/.exec(meta.name)?.[1]];
    if (meta.game === STAR_TYPER) { const s = marker('minigame_logo_startyper_128.dds', 0.8); s.position.set(...meta.position); s.position.y += meta.bbox[4] * meta.scale + 0.6; world.add(s); }
    const it = meta.opens ? { label: 'open', title: 'Galaxy Map', run: openGalaxyMap } : manifest.lot && meta.name === manifest.lot.ship ? { label: 'leave', title: 'Leave House', run: () => { if (!editing()) enterRoom('Veranda'); } }      // in Oxide, too, the way out
      : shopKey ? { label: 'open', title: SHOPS[shopKey] === 'Deals' ? 'Daily Deals' : SHOPS[shopKey], run: () => openStore(shopKey && SHOPS[shopKey]) }
      : game ? { label: 'play', title: gameTitle(game), run: () => launchGroup(game) } : null;
    if (it) piece.traverse(o => { if (o.isMesh) interactables.push({ mesh: o, ...it }); });
  }

  await new Promise(r => setTimeout(r, 30));
  // Everything solid collides; skip the distant city, foliage, lights and water.
  const solid = new THREE.Group(), things = [];
  world.updateMatrixWorld(true);
  if (manifest.lot && manifest.light.sky.sun.low) world.traverse((o) => { o.castShadow = false; });
  if (planet) solidWorld(things, all, models);
  else if (manifest.lot) solidLot(solid, all, models, boundsOf(manifest.lot, manifest.spawn.position));
  else for (const piece of world.children) {
    if (/^Coruscant_|Facade|Plants?_?\d|Lights$|Waterfall|LightRay|Glow|Hologram|_Fan$|_Water$|_Buckets$/i.test(piece.name)) continue;
    piece.traverse(o => { if (o.isMesh) {
      const m = new THREE.Mesh(o.geometry); m.applyMatrix4(o.matrixWorld); solid.add(m);
    } });
  }
  if (planet) shadeAround(new THREE.Vector3(...manifest.spawn.position), true);
  else if (manifest.indoor) {                                // shadows span everything but the city
    const box = new THREE.Box3();
    if (manifest.lot) { const { area: [x0, z0, x1, z1], level } = manifest.lot; box.set(new THREE.Vector3(x0 - 10, level - 3, z0 - 10), new THREE.Vector3(x1 + 10, level + 20, z1 + 10)); }
    else for (const p of world.children) if (!/^Coruscant_|Facade|_Buckets$/.test(p.name)) box.expandByObject(p);
    sky.fit(box);
  }
  // Some door leaves only have an outside face; back each with a solid slab.
  for (const { position: [x, y, z], yaw } of manifest.doors ?? []) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5, 0.3)); slab.position.set(x, y + 2.5, z); slab.rotation.y = yaw; slab.updateMatrixWorld();
    const m = new THREE.Mesh(slab.geometry); m.applyMatrix4(slab.matrixWorld); solid.add(m);
  }
  const octree = planet ? await patchTree(things) : await buildOctree(solid);
  if (planet) { const [x, , z] = manifest.spawn.position; for (let n = 0; octree.prepare({ x, z }, 60); n++) await breathe(); }
  // Only now: flames and steam must not end up in the walls.
  for (const [piece, e] of effects) addEffect(piece, e).catch(err => console.warn('effect', e.file, err));
  doors = (manifest.doors ?? []).map(d => placeDoor(d, octree)).filter(Boolean);
  if (id === 'Veranda') fountain = new Fountain(world);
  let lift = null;
  if (manifest.lifts) lift = octree.lift = new Lifts(await Promise.all(manifest.lifts.map(async (l) => new Lift(addPiece(await loadGlb('./assets/glb/' + l.glb), { name: l.name }, true), l))));
  octree.walls = planet ? edges(planet) : id === 'Veranda' ? await (await fetch('./assets/rooms/veranda.walls.json')).json() : manifest.walls;
  const flybys = manifest.flybys ? await Flybys.create(manifest.flybys, async (d) => { const m = await loadGlb('./assets/glb/' + d.glb); m.name = d.name; applyTextures(m, { indoor: true }); m.traverse((o) => { o.frustumCulled = false; }); return m; }, world) : null;
  room = { id, manifest, octree, lift, flybys }; audioRoom(id); voicesFor(id); hush();
  if (manifest.lot) await enterHouse(lotOf(id), manifest, octree, world);
  if (planet) battle = await (await import('./combat/battle.js')).createBattle({ room, scene, player, camera });
  await fillRoom(id, octree, scene);
  // Sends one to the Galaxy Map
  for (const p of people()) if (p.name === 'CaptainBreaker') p.root.traverse((o) => { if (o.isMesh) interactables.push({ mesh: o, label: 'talk', title: 'Captain Breaker', run: () => { hush(); talkToBreaker(); } }); });
  for (const p of people()) if (TALKS[p.name]) p.root.traverse((o) => { if (o.isMesh) interactables.push({ mesh: o, label: 'talk', title: TALKS[p.name].name, run: () => { hush(); talkTo(p, (r) => player.face(r)); } }); });
  for (const p of people()) if (p.name === 'KitFisto') p.root.traverse((o) => { if (o.isMesh) interactables.push({ mesh: o, label: 'talk', title: 'Speeder Bike Racing', run: () => { hush(); sayNow(p, 'Fisto_SB_Intro'); openRaces(); } }); });
  for (const p of people()) if (p.shop) p.root.traverse((o) => { if (o.isMesh) interactables.push({ mesh: o, label: 'open', title: SHOPS[p.shop], run: () => openStore(SHOPS[p.shop]) }); });
}

// What one can stand on or run into on a lot: the ground and everything but plants, as far as one can walk and the view can swing out behind.
function solidLot(solid, all, models, [x0, z0, x1, z1]) {
  const near = new THREE.Box3(new THREE.Vector3(x0 - 12, -1e4, z0 - 12), new THREE.Vector3(x1 + 12, 1e4, z1 + 12)), box = new THREE.Box3(), at = new THREE.Object3D(); at.rotation.order = 'YXZ';
  for (const p of all) {
    const model = models.get(p.glb); if (!model || /Grass|Plant_|Sprout|Foliage|Tentacles|Excis_Shield|_FX$/i.test(p.name)) continue;
    at.position.set(...(p.position ?? [0, 0, 0])); at.rotation.set(...(p.rotation ?? [0, 0, 0]), 'YXZ'); at.scale.setScalar(p.scale ?? 1); at.updateMatrixWorld(true); model.position.set(0, 0, 0); model.updateMatrixWorld(true);
    model.traverse((o) => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry); m.applyMatrix4(o.matrixWorld); m.applyMatrix4(at.matrixWorld); if (box.setFromObject(m).intersectsBox(near)) solid.add(m); });
  }
}

// ---- a planet ---- as above, but everywhere: what is solid is only looked at near the player (slowly.js)
function solidWorld(things, all, models) {
  const at = new THREE.Object3D(); at.rotation.order = 'YXZ';
  for (const p of all) {
    const model = models.get(p.glb); if (!model || /Grass|Plant_|Sprout|Foliage|Tentacles|Hologram|GalaxyMap|_FX$/i.test(p.name)) continue;
    at.position.set(...(p.position ?? [0, 0, 0])); at.rotation.set(...(p.rotation ?? [0, 0, 0]), 'YXZ'); at.scale.setScalar(p.scale ?? 1); at.updateMatrixWorld(true); model.position.set(0, 0, 0); model.updateMatrixWorld(true);
    model.traverse((o) => { if (o.isMesh) things.push({ mesh: o, matrix: at.matrixWorld.clone().multiply(o.matrixWorld) }); });
  }
}
// Nobody walks off its edge.
const edges = ({ x: [x0, x1], z: [z0, z1] }) => [[x0 + 3, z0 + 3, x1 - 3, z0 + 3], [x1 - 3, z0 + 3, x1 - 3, z1 - 3], [x1 - 3, z1 - 3, x0 + 3, z1 - 3], [x0 + 3, z1 - 3, x0 + 3, z0 + 3]].map((w) => [...w, -1e3, 1e3]);
// The shadows go along with him, and what the haze hides is not drawn.
const shaded = new THREE.Vector3(), SHADE = 45; let looked = 0;
function shadeAround(at, now = false) {
  if (!now && at.distanceToSquared(shaded) < 12 * 12) return; shaded.copy(at); sky.fit(new THREE.Box3(at.clone().addScalar(-SHADE), at.clone().addScalar(SHADE)));
}
function updateWorld(dt) {
  const feet = player.feet; shadeAround(feet); room.octree.prepare(feet, 50); if ((looked -= dt) > 0) return; looked = 0.3; const far = scene.fog.far + 20;
  for (const o of world.children) if (o.isInstancedMesh && o.boundingSphere) o.visible = o.boundingSphere.center.distanceTo(camera.position) - o.boundingSphere.radius < far;
}

// Work out which side of a door is the room, and where to stand when arriving through it.
function placeDoor({ to, position, yaw }, octree) {
  const base = new THREE.Vector3(...position), ray = new THREE.Ray(), down = new THREE.Vector3(0, -1, 0);
  let best = null;
  for (const side of [1, -1]) {
    const normal = new THREE.Vector3(Math.sin(yaw) * side, 0, Math.cos(yaw) * side);
    const eye = base.clone().addScaledVector(normal, 0.9); eye.y += 1.5;
    const open = Math.min(octree.rayIntersect(ray.set(eye, normal))?.distance ?? 40, 40);
    const out = Math.min(3.2, Math.max(1.8, open - 0.8));
    const spot = base.clone().addScaledVector(normal, out); spot.y += 1.5;
    const floor = octree.rayIntersect(ray.set(spot, down));
    if (!floor || floor.distance > 4) continue;
    if (!best || open > best.open) best = { to, base, normal, open, feet: [spot.x, spot.y - floor.distance + 0.05, spot.z] };
  }
  if (!best) console.warn('door has no floor in front of it', to);
  return best;
}

// Walking up against a door goes through it.
function doorAt(feet) {
  return doors.find(({ base, normal }) => {
    const dx = feet.x - base.x, dz = feet.z - base.z;
    const front = dx * normal.x + dz * normal.z, along = Math.abs(dx * normal.z - dz * normal.x);
    return front > -1 && front < 1.15 && along < 1.7 && Math.abs(feet.y - base.y) < 2.5;
  });
}

const draw = () => {
  if (post) { camera.layers.disable(LABELS.layer); post.render(); drawLabels(renderer, scene, camera); }
  else { camera.layers.enable(LABELS.layer); renderer.render(scene, camera); }
};
let windowsReady = null, hudReady = null;                                     // the buttons and panels, loaded once behind the first loading screen

// A file changed: says so, waits for the end of a game or a sentence, and comes back to the same spot.
const BACK = 'cwaBack'; let back = null;
try { back = JSON.parse(sessionStorage[BACK] ?? 'null'); delete sessionStorage[BACK]; if (!(Date.now() - back?.at < 60e3)) back = null; } catch { /* starts at the entrance */ }
async function reloading() {
  heard('[Server]', 'File change detected reloading live.');
  do await wait(1500); while (busy || defense || gameOpen() || typing());
  sessionStorage[BACK] = JSON.stringify({ at: Date.now(), room: room.id, feet: player.feet.toArray(), yaw: player.yaw, pitch: player.pitch, zoom: player.zoom, facing: player.avatar.root.rotation.y, log: heardSoFar() });
}
function comeBack() {
  if (!back) return; const b = back; back = null; if (b.room !== room.id) return;
  player.setFeet(new THREE.Vector3(...b.feet)); player.smooth.copy(player.feet); Object.assign(player, { yaw: b.yaw, pitch: b.pitch, zoom: b.zoom, camDist: b.zoom }); player.avatar.root.rotation.y = b.facing;
}

async function enterRoom(id, from = null, nth = 0) {
  others?.leave();
  busy = true; showPrompt('');                            // the loading screen covers the HUD
  await startLoading();
  try {
    await buildRoom(id);
    const back = doors.filter(d => d.to === from), door = back[Math.min(nth, back.length - 1)] ?? (id === 'Veranda' ? null : doors[0]);
    const sp = room.manifest.spawn?.position;
    if (door) player.enter(room.octree, door.feet, Math.atan2(-door.normal.x, -door.normal.z), room.manifest.indoor, Math.min(...doors.map((d) => d.feet[1])));
    else if (battle) { battle.home(); updateWorld(1); }
    else player.enter(room.octree, [sp[0], sp[1] - 1.6, sp[2]], room.manifest.lot ? room.manifest.spawn.yaw : 0, !!room.manifest.lot);
    comeBack();
    if (room.manifest.lot) await hudReady.then(ownerPanel).catch((e) => console.warn('house panel', e));
    sky.update(0, camera);
    await Promise.race([Promise.all([hudReady, windowsReady]), wait(8000)]);           // never stuck on a panel that fails
    await warmUp(renderer, scene, camera, post?.renderTarget1 ?? null);
    draw(); await paint();                                // the slow first frame, still out of sight
    await finishLoading();
  } finally {
    stopLoading(); busy = false;
  }
  others?.enter(lotOf(room.id) ? null : room.id);           // his own house is private
}

// ---- tower defense ---- its own scene (src/td/); the room waits unchanged behind it
let defense = null;
async function openDefense(stage = 0) {
  if (busy || defense) return;
  busy = true; player.enabled = false; player.keys.clear(); showPrompt('');
  await startLoading();
  try {
    const { createDefense } = await import('./td/game.js');
    document.body.classList.add('td');
    defense = await createDefense({ renderer, stage, samples: post ? SAMPLES[settings.graphics] : null, shadows: SHADOWS[settings.shadows], onProgress: setBar, onExit: leaveDefense,
      onEnd: (won, score) => finishStage(stage, won, score, { again: () => defense.act.restart(), leave: leaveDefense }) });
    defense.update(0); await finishLoading();
  } catch (e) { console.error('tower defense failed', e); defense?.dispose(); defense = null; busy = false; document.body.classList.remove('td'); document.querySelectorAll('.tdhud, .tdview').forEach((x) => x.remove()); }
  stopLoading(); if (defense) hushRoom(true);
}
function closeDefense() {
  if (!defense) return;
  defense.dispose(); defense = null; document.body.classList.remove('td'); hushRoom(false); setExposure(); busy = false;
}
const leaveDefense = () => { closeDefense(); closeWindow('gameend'); backTo(openStages); };       // back to the map, as in the original
whenStage(openDefense);

// ---- Starfighter ---- the same way (src/sf/)
async function openFlight(mission = 0, extra = {}) {
  if (busy || defense) return;
  busy = true; player.enabled = false; player.keys.clear(); showPrompt('');
  await startLoading();
  try {
    const { createFlight } = await import('./sf/game.js');
    document.body.classList.add('td');
    defense = await createFlight({ renderer, mission, samples: post ? SAMPLES[settings.graphics] : null, onProgress: setBar, onExit: leaveFlight,
      onEnd: (won, score, more) => finishMission(mission, won, score, more, { again: () => defense.act.restart(), leave: leaveFlight }), ...extra });
    defense.update(0); await finishLoading();
  } catch (e) { console.error('starfighter failed', e); defense?.dispose(); defense = null; busy = false; document.body.classList.remove('td'); document.querySelectorAll('.tdhud, .tdview').forEach((x) => x.remove()); }
  stopLoading(); if (defense) hushRoom(true);
}
const leaveFlight = () => { closeDefense(); closeWindow('gameend'); backTo(openMissions); };
whenMission(openFlight);

// ---- Lightsaber Duel ---- the same way (src/duel/); between two players over the line of others.js
async function openDuel(stage, challenge = null) {
  if (busy || defense) return;
  if (stage.online && !others?.online) { sayError('Duels between players need the connection to the server.'); return void openDuelStages(); }
  busy = true; player.enabled = false; player.keys.clear(); showPrompt('');
  await startLoading();
  const tell = (what, more) => others.tell({ t: 'duel', do: what, ...more }), line = stage.online ? { find: () => tell('find', { stage: stage.short }), ready: () => tell('ready'), key: (k) => tell('key', { k }), leave: () => { whenDuel(() => {}); tell('leave'); }, on: whenDuel } : null;
  try {
    const { createDuel } = await import('./duel/game.js');
    document.body.classList.add('td');
    defense = await createDuel({ renderer, stage, challenge, name: NAME, line, samples: post ? SAMPLES[settings.graphics] : null, shadows: SHADOWS[settings.shadows], gamma: 2 ** (settings.gamma * 0.8), onProgress: setBar, onExit: leaveDuel,
      onEnd: (r) => finishDuel(stage, challenge, r, { again: line ? async () => { await closeDuel(); openDuel(stage); } : () => defense.act.restart(), leave: leaveDuel }),
      onLeft: (name) => { sayError(name ? `${name} has left the duel.` : 'The connection to the duel was lost.'); leaveDuel(); } });
    defense.update(0); await finishLoading();
  } catch (e) { console.error('duel failed', e); line?.leave(); if (defense) await closeDuel(); else { await setRoomLight(await roomLamps()); busy = false; } document.body.classList.remove('td'); document.querySelectorAll('.tdhud, .tdview').forEach((x) => x.remove()); }
  stopLoading(); if (defense) hushRoom(true);
}
const roomLamps = async () => room.manifest.light ?? { lamps: await (await fetch('./assets/rooms/veranda.lamps.json')).json() };
async function closeDuel() { closeDefense(); await setRoomLight(await roomLamps()); }        // the lamps are shared by all that is drawn
async function leaveDuel() { endPlay(); await closeDuel(); closeWindow('gameend'); openDuelStages(); }
whenDuelStage(openDuel);

// ---- Speeder Bike Racing ---- the same way (src/sr/)
async function openRace(stage, challenge = null, extra = {}) {
  if (busy || defense) return;
  busy = true; player.enabled = false; player.keys.clear(); showPrompt('');
  await startLoading();
  try {
    const { createRace } = await import('./sr/game.js');
    document.body.classList.add('td');
    defense = await createRace({ renderer, stage, challenge, name: NAME, samples: post ? SAMPLES[settings.graphics] : null, shadows: SHADOWS[settings.shadows], gamma: 2 ** (settings.gamma * 0.8), onProgress: setBar, onExit: leaveRace,
      onEnd: (r) => finishRace(stage, challenge, r, { again: () => defense.act.restart(), leave: leaveRace }), ...extra });
    defense.update(0); await finishLoading();
  } catch (e) { console.error('race failed', e); if (defense) await closeDuel(); else { await setRoomLight(await roomLamps()); busy = false; } document.body.classList.remove('td'); document.querySelectorAll('.tdhud, .tdview').forEach((x) => x.remove()); }
  stopLoading(); if (defense) hushRoom(true);
}
async function leaveRace() { endPlay(); await closeDuel(); closeWindow('gameend'); openRaces(); }
whenRace(openRace);

// ---- Card Assault ---- flat, over the room (src/cards/)
async function openCardGame(stage) {
  if (busy || defense) return;
  busy = true; player.enabled = false; player.keys.clear(); showPrompt('');
  await startLoading();
  try {
    const { createCards } = await import('./cards/game.js');
    document.body.classList.add('td');
    defense = await createCards({ stage, name: NAME, portrait: fetch('imgps://me').then((r) => r.blob()).then((b) => URL.createObjectURL(b)).catch(() => null), onExit: leaveCards,
      onEnd: (r) => (stage.lesson ? leaveCards() : finishCards(stage, r, { again: () => defense.act.restart(), leave: leaveCards })) });
    await finishLoading();
  } catch (e) { console.error('card game failed', e); defense?.dispose(); defense = null; busy = false; document.body.classList.remove('td'); document.querySelectorAll('.tdhud').forEach((x) => x.remove()); }
  stopLoading(); if (defense) hushRoom(true);
}
const leaveCards = () => { endPlay(); closeDefense(); closeWindow('gameend'); openCardStages(); };
whenCardStage(openCardGame);

// Slot 1: the attack with what is in his hand.
function strike() {
  if (busy || defense || player.fly || battle?.down) return;
  const n = attack(); if (n >= 0) { others.tell({ t: 'attack', n }); battle?.strike(blow()); }
}

async function boot() {
  startLoading();                                       // the loading screen comes up while the first models load
  let avatar = null;
  try { avatar = await loadCharacter(); await dressAvatar(avatar).catch((e) => console.warn('look failed', e)); avatar.update(0, 0, true); takePortrait(avatar); }
  catch (e) { console.warn('character load failed, using placeholder', e); }

  player = new Player(camera, renderer.domElement, scene, new Octree(), { feet: [0, 0, 0], yaw: 0, killY: -1e9, avatar });
  player.invert = settings.invert;
  const NAME_FAR = 5; let nameSize = 1;                 // the distance at which his own name has its true size, and how much larger it is now
  let myName = null;                                    // the name the player panel and the chat use, after a title won in a tournament
  whenTitle((title) => { if (myName) { scene.remove(myName); myName.material.map.dispose(); myName.material.dispose(); } scene.add(myName = playerTag(NAME, title, ROLE, MEMBERSHIP)); nameSize = 1; });
  let hud = null; others = createOthers({ renderer, scene, camera, player, say: sayError });
  onLook(() => takePortrait(avatar).then(() => hud?.send('playerPanel', 'updatePlayerName', NAME)));   // makes the panel fetch the picture again
  const pick = setupPicking(player);
  hudEl.hidden = false;                                   // it has to be laid out to load; the loading screen is over it
  hudReady = loadingReady.then(() => createHud(pick, (view) => player.present(view), (name) => { player.avatar.emote?.(name); others.tell({ t: 'emote', name }); }, (slot) => { if (slot === 0) strike(); })).then((h) => { hud = h; }, (e) => console.warn('HUD failed', e));
  hudReady.then(() => createChat(() => !busy && !anyOpen(), (v) => { v.copy(myName.position).y += (NAME_LINE / 2 + HIGHER(ROLE)) * nameSize; })).then(() => createBubbles(scene)).catch((e) => console.warn('chat failed', e));
  windowsReady = Promise.all([hudReady.then(readWindows), readySabers().then((g) => (renderer.extensions.has('KHR_parallel_shader_compile') ? renderer.compileAsync(g, camera, scene) : void renderer.compile(g, camera, scene)))]).catch((e) => console.warn('getting ready failed', e));
  houseHooks({ load: loadGlb, ask: sayError, settings: () => hud?.openOptions(HOUSE_PAGE), howTo, camera, player, menus: closeMenu, askFirst: (text, yes) => ask(text, { yes }), go: (to) => { if (!busy && !defense) enterRoom(to).catch((e) => { console.error(e); return enterRoom('Veranda'); }); } });
  worldHooks({ room: () => room, go: (to) => { if (!busy && !defense) enterRoom(to).catch((e) => { console.error(e); return enterRoom('Veranda'); }); }, home: () => battle?.home(),
    where: () => ({ x: player.feet.x, z: player.feet.z, heading: player.avatar.root.rotation.y + Math.PI }) });
  if (back) recallAll(back.log);
  const start = back?.room ?? qs.get('room');
  await enterRoom(ROOM_NAMES[start] || isWorld(start) || lotOf(start) ? start : 'Veranda'); hudReady.then(settle);

  window.cwa = { others, audioState, audioTap, player, sky, people, interactables, renderer, scene, camera, draw, THREE, enterRoom, get room() { return room; }, get doors() { return doors; }, get battle() { return battle; }, openGalaxyMap, strike, get hud() { return hud; }, get busy() { return busy; }, openDefense, openFlight, openDuel, openRace, closeDefense, openStages, openMissions, get defense() { return defense; } };  // handy in the dev console

  // His own name keeps still and keeps its size on the screen, however near the camera is: it hangs on the height the view follows, which
  // stairs do not shake, and grows with the distance. Its lower edge stays where it is, just over the head.
  const ahead = new THREE.Vector3();
  function placeMyName() {
    const { root } = player.avatar, at = myName.position.copy(root.position), low = NAME_AT - NAME_LINE / 2;
    at.y = Math.max(player.eye, root.position.y - 0.1) + low;
    const size = Math.max(0.3, camera.getWorldDirection(ahead).dot(at) - ahead.dot(camera.position)) / NAME_FAR;
    myName.scale.multiplyScalar(size / nameSize); nameSize = size; at.y += NAME_LINE / 2 * size;
  }

  onChange(reloading);
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (defense) return defense.update(dt);
    if (busy) return;                                   // between rooms
    const windows = anyOpen(), game = gameOpen();
    player.enabled = !windows && !typing() && !battle?.down; player.fly = flying(); pauseScreens(windows); hushRoom(game);
    if (game) return;                                   // the minigame covers the room
    room.lift?.update(dt, player.feet); room.flybys?.update(dt);
    if (battle) updateWorld(dt);
    player.update(dt); updateLook(dt); battle?.update(dt); pushOut(player); keepIn(player); updateHouse(); others.update(dt, windows);
    sky.update(dt, camera);
    updatePeople(dt, camera, others.list.map((o) => o.at)); updateEffects(dt, camera.position, room?.octree);
    fountain?.update(dt);
    LIGHT.cwaTime.value += dt; updateScreens(dt);
    myName.visible = !windows && player.avatar.root.visible;   // out of the way of windows
    placeMyName();
    updateBubbles(dt, windows); draw(); if (windows) stopTyping(); 
    const feet = player.feet;
    updateAudio(dt, feet, player.yaw); updateVoices(dt, feet, people());
    const door = doorAt(player.feet);
    if (door) {
      const from = room.id, nth = doors.filter(d => d.to === door.to).indexOf(door);
      enterRoom(door.to, from, nth).catch(e => { console.error(e); });
    }
  });
}

// ---- clicking things: shops, arcade machines, and the floor ----
function setupPicking(player) {
  const ray = new THREE.Raycaster(), at = new THREE.Vector2(0, 0), dom = renderer.domElement;
  let over = false, downX = 0, downY = 0, down = false, current = null;
  const point = (e) => at.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  const target = () => {
    ray.setFromCamera(at, camera);
    const hit = ray.intersectObjects(interactables.map((i) => i.mesh), false)[0];
    return hit && hit.point.distanceTo(player.feet) < (room.id === 'Veranda' || room.manifest.lot || battle ? 25 : 7) ? interactables.find((i) => i.mesh === hit.object) : null;
  };
  addEventListener('pointermove', (e) => { over = e.target === dom; if (over) point(e); });
  dom.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; down = e.button === 0; });
  dom.addEventListener('pointerup', (e) => {
    if (e.button !== 0) down = false;                     // the right button came into it: turning, not a click
    if (!down || busy || anyOpen() || player.looked) return;           // looked: the view was turned with the button held
    down = false;
    if (e.pointerType !== 'mouse' && Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 6) return;   // a finger looking around
    point(e);
    if (clickHouse(e)) return;
    const it = target();
    if (it) return void it.run();
    if (battle?.click(ray.ray)) return void strike();
    const met = poke(ray.ray, player.feet, room.octree.rayIntersect(ray.ray)?.distance ?? Infinity); if (met) return void others.tell({ t: 'poke', n: met.slot });
    if (settings.clickToMove) {
      const hit = room.octree.rayIntersect(ray.ray), pad = room.lift?.hit(ray.ray);
      if (pad && (!hit || pad.distanceTo(ray.ray.origin) < hit.distance)) return void player.goTo(pad);
      if (!hit) return;
      let spot = hit.position;
      if (Math.abs(hit.triangle.getNormal(new THREE.Vector3()).y) < 0.6) {    // a wall or the side of something: the floor in front of it
        spot = spot.clone().addScaledVector(ray.ray.direction, -0.5); const f = floorUnder(room.octree, spot.x, spot.y, spot.z); if (!f) return; spot.y = f.y;
      }
      player.goTo(spot, people().filter((p) => !p.prop && !p.stage && !p.walk).map((p) => [p.root.position.x, p.root.position.z]));
    }
  });
  // The game named what you point at in a panel at the bottom; clicking that works too, so it stays while the mouse moves there.
  setInterval(() => {
    if (busy || anyOpen()) { current = null; showPrompt(''); return; }
    if (!over) return;
    current = target(); showPrompt(current?.title ?? '');
  }, 150);
  return () => { if (!busy && !anyOpen()) current?.run(); };
}

boot().catch((e) => console.error(e));
