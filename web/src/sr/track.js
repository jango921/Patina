// One of the six original tracks as it stands in the game's files (tools/build-sr.mjs): scenery, skies, effects, and the collision to ride on.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyTextures } from '../textures.js';
import { buildSky } from '../sky.js';
import { lotSky } from '../house.js';
import { setRoomLight } from '../roomlight.js';
import { breathe } from '../slowly.js';
import { looseEffect } from '../effects.js';
import { Walls } from './walls.js';

const json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error('missing ' + f); return r.json(); }), gltf = new GLTFLoader();
const CAVE = 1181, HANGAR = 1116;                          // the sounds of Orto Plutonia's caves and halls: their skies begin where these do
const SHADE = 70;                                         // m around the eye that throw shadows

const inBall = ([x, y, z, r], p) => (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < r * r, inBox = ([x0, y0, z0, x1, y1, z1], p) => p.x > Math.min(x0, x1) && p.x < Math.max(x0, x1) && p.y > Math.min(y0, y1) && p.y < Math.max(y0, y1) && p.z > Math.min(z0, z1) && p.z < Math.max(z0, z1);
const volume = (a) => (a.ball ? a.ball[3] ** 3 * 4.19 : Math.abs((a.box[3] - a.box[0]) * (a.box[4] - a.box[1]) * (a.box[5] - a.box[2])));

export async function loadTrack({ renderer, scene, id, shadows = 2048, onProgress = () => {} }) {
  const [place, walls] = await Promise.all([json(`./assets/sr/${id}.scene.json`), fetch(`./assets/sr/${id}.walls.bin`).then((r) => r.arrayBuffer()).then((b) => new Walls(b))]);
  const models = [...new Set(place.pieces.map((p) => p.glb))], got = new Map(), around = [], movers = []; let done = 0, dead = false, skyNow = null;
  const next = async () => { for (let g; (g = models.pop());) { try { got.set(g, await gltf.loadAsync('./assets/glb/' + g)); } catch (e) { console.warn('failed', g, e); } onProgress(++done / (done + models.length)); } }; await Promise.all(Array.from({ length: 6 }, next));
  const sky = await buildSky(scene, (await json('./assets/veranda.scene.json')).sky, renderer); sky.setShadows(shadows); const domes = {};
  for (const [k, s] of Object.entries(place.skies)) domes[k] = lotSky(s, null);

  const world = new THREE.Group(); scene.add(world); let n = 0;
  for (const p of place.pieces) {
    const g = got.get(p.glb); if (!g) continue; if (++n % 6 === 0) await breathe();
    const it = g.scene.clone(); it.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
    it.position.set(...p.position); it.rotation.set(...p.rotation, 'YXZ'); it.scale.setScalar(p.scale ?? 1); it.name = 'SR ' + p.name; applyTextures(it, { indoor: true }); world.add(it); it.updateMatrixWorld(true);
    if (g.animations.length) { const m = new THREE.AnimationMixer(it); m.clipAction(g.animations[0]).play(); movers.push(m); it.traverse((o) => { o.frustumCulled = false; }); }
    for (const e of p.effects ?? []) looseEffect(e.file, { lit: true }).then((fx) => { if (dead) return fx.dispose(); const holder = new THREE.Group(); holder.position.set(...e.position); holder.rotation.set(e.pitch, e.yaw, e.roll, 'YXZ'); (it.getObjectByName(e.bone) ?? it).add(holder); holder.add(fx.group); around.push(fx); }).catch((x) => console.warn('effect', e.file, x));
  }
  world.traverse((o) => { o.matrixAutoUpdate = false; }); for (const m of movers) m.getRoot().traverse((o) => { o.matrixAutoUpdate = true; });

  const byId = new Map(place.areas.map((a) => [a.id, a])), small = [...place.areas].sort((a, b) => volume(a) - volume(b));
  // The innermost area one is in that says this; what an area does not say itself it takes from its parent.
  function areaOf(p, what) { for (const a of small) if (a.box ? inBox(a.box, p) : inBall(a.ball, p)) for (let b = a; b; b = byId.get(b.parent)) if (b[what] !== undefined) return b[what]; return null; }
  const skyFor = (p) => { const s = areaOf(p, 'sound'); return place.skies.cave ? (s === CAVE ? 'cave' : s === HANGAR ? 'inside' : 'open') : place.skies.city && s === 1178 ? 'city' : 'open'; };
  async function setSky(k) { if (skyNow === k) return; skyNow = k; const s = place.skies[k]; sky.setIndoor(s); sky.setAround(null); scene.add(domes[k]); sky.setAround(domes[k]); await setRoomLight({ sky: s }); }
  const shaded = new THREE.Vector3(1e9, 0, 0), box = new THREE.Box3();
  return {
    place, walls, world, areaOf, skyFor, setSky, get sky() { return skyNow; },
    update(dt, eye, at = eye) {
      const k = skyFor(at); if (k !== skyNow) setSky(k); sky.update(dt, { position: eye }); for (const m of movers) m.update(dt); for (const fx of around) fx.update(dt);
      if (at.distanceToSquared(shaded) > 100) { shaded.copy(at); sky.fit(box.set(at.clone().subScalar(SHADE), at.clone().addScalar(SHADE))); }
    },
    close() { dead = true; for (const fx of around) fx.dispose(); for (const d of Object.values(domes)) d.removeFromParent(); world.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); world.removeFromParent(); },
  };
}
