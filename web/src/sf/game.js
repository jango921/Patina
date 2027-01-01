// Shows a Battle (battle.js) on one of the original Starfighter missions: its own scene and camera, the game's own effects, the original HUD (hud.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CUT, loadDDS } from '../textures.js';
import { createPost } from '../post.js';
import { breathe, warmUp } from '../slowly.js';
import { clone as cloneBones } from 'three/addons/utils/SkeletonUtils.js';
import { looseEffect } from '../effects.js';
import { addSounds, allGameSounds, gameSound } from '../audio.js';
import { lie, Battle, KINDS, POWERS, WORDS, RULES } from './battle.js';
import { toWorld } from './flight.js';
import { FACES, FILM, GONE, SCRIPTS } from './script.js';
import { createHud, createCheer } from './hud.js';

const V = THREE.Vector3, json = (f) => fetch(f).then((r) => { if (!r.ok) throw new Error('missing ' + f); return r.json(); });
const gltf = new GLTFLoader(), rad = THREE.MathUtils.degToRad;
const lettering = await (await fetch('./assets/ui/namefont.json')).json();
export const VIEW = { fov: 40, high: 0 };                       // measured by laying our view over the recordings
// where things sit on the player's ship (xml/ActorSockets.xml)
const SOCKETS = { ENGINE1: [-0.625, -0.2, -1.95], ENGINE2: [0.625, -0.2, -1.95], MUZZLE: [0.575, 0.104, 1.153], MUZZLE2: [-0.575, 0.104, 1.153], COG: [0, 0, 0] };

// when the shield of the invulnerability goes out for a moment towards its end (PFX_Shield_StarFighter)
const BLINK = [[9.65, 9.75], [10.1, 10.2], [10.3, 10.4], [10.5, 10.65], [10.75, 10.9]];
// engines of the ships on our side
const TRAILS = { Ship_JediStarfighter_NPC: 1991, Ship_YWing_NPC: 1199, Ship_TorrentV19: 1257, Ship_LAATGunship: 1916 };

const pictures = new Set(), picture = (n, o) => { const t = loadDDS(n, o); pictures.add(t); return t; };
// Light as the game reckoned it: in display brightness, the place's own light picture (Ambient_*.tga, looked up by which way a surface faces) plus the sun, times the colour picture.
// Ships have their soot (1 - alpha of the _AO picture) and lit windows (alpha of a _CG picture), which the film shows shining in the shade and out in the sun; the ground a detail picture laid over it, where middle grey changes nothing.
const LIGHT = { skyLight: { value: null }, skyAmount: { value: 1 }, sunInk: { value: new THREE.Color(0) }, sunWay: { value: new THREE.Vector3(0, 1, 0) } }, FLUSH = { ink: { value: 0 } };
const HULL = ({ soot, lit, extra = '', flush }) => (s) => {
  Object.assign(s.uniforms, LIGHT); if (flush) s.uniforms.flush = FLUSH.ink;
  let f = 'uniform sampler2D skyLight; uniform float skyAmount; uniform vec3 sunInk, sunWay;' + (flush ? 'uniform float flush;' : '') + '\n' + s.fragmentShader;
  if (lit) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n float window = sampledDiffuseColor.a; vec3 windowColor = sampledDiffuseColor.rgb;');
  f = f.replace('#include <aomap_fragment>', `float shade = ${soot ? 'max(.1, 1. - texture2D(aoMap, vAoMapUv).a)' : '1.'}; vec3 face = inverseTransformDirection(normal, viewMatrix);
    vec3 glow = texture2D(skyLight, vec2(atan(face.x, face.z + 1e-4) / 6.2831853 + .5, asin(clamp(face.y, -1., 1.)) / 3.1415927 + .5)).rgb * skyAmount * shade + sunInk * max(dot(face, sunWay), 0.); glow = min(glow, vec3(1.));
    reflectedLight.directDiffuse = reflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3(0.); reflectedLight.indirectDiffuse = diffuseColor.rgb * pow(glow, vec3(2.2));${lit ? ` totalEmissiveRadiance += windowColor * window * ${lit.toFixed(2)} * clamp(1. - 2. * max(dot(face, sunWay), 0.) * max(sunInk.r, max(sunInk.g, sunInk.b)), 0., 1.);` : ''}${extra}`);
  // the player's own ship is lit alike in every place, as filmed
  if (flush) f = f.replace('pow(glow, vec3(2.2))', 'pow(vec3(.95 + .25 * face.y) * shade, vec3(2.2))').replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, vec3(1., .214, 0.), flush);\n#include <opaque_fragment>');
  s.fragmentShader = f;
};
async function load(path) {
  const g = await gltf.loadAsync(path);
  g.scene.traverse((o) => { if (!o.isMesh) return;
    const { dds, def, ao, set } = o.material.userData, leaf = /plant|leaf|fern|grass|bush|foliage|vine|mushroom|sprout|facade/i.test(dds ?? '');
    o.material.metalness = 0; o.material.roughness = 0.85; if (dds && !/\.swf$/i.test(dds)) o.material.map = picture(dds);
    if (CUT.includes(def) || leaf && def !== 'c60ee033') { o.material.alphaTest = 0.5; o.material.side = THREE.DoubleSide; }
    const lit = /_CG\.dds$/i.test(dds ?? '') ? Math.min(2, Math.max(0.8, set?.glowPower ?? 1)) : 0, soot = ao && o.geometry.attributes.uv1;
    if (soot) { o.material.aoMap = picture(ao, { color: false }); o.material.aoMap.channel = 1; }
    { const flush = /Ship_JediStarfighter\.glb/.test(path); o.material.onBeforeCompile = HULL({ soot, lit, flush }); o.material.customProgramCacheKey = () => 'hull' + !!soot + lit + flush; }
    if (/LightRay|LightBeam/i.test(dds ?? '')) o.visible = false; });
  g.scene.updateMatrixWorld(true); g.scene.idle = g.animations.find((c) => c.name === 'idle'); g.scene.walk = g.animations.find((c) => /walk/i.test(c.name)) ?? g.animations[0]; return g.scene;
}

// the detail picture of each ground, its mean colour and how often it repeats on one piece (gzne/<zone>.gzne). Of the several layers, which look nearly alike, the main one; laid over the piece's own picture so that its mean changes nothing. Quell's repeats once: that is what the piece's own picture is made of
// how much brighter the film shows a ground than its picture under the zone's light: over Quell twice
const BRIGHT = { SF_Quell: 2 };
const GROUND = { SF_Mustafar_Ground: { file: 'TD_Mustafar_Rock.dds', repeat: 10, mean: [86, 56, 44] }, SF_Felucia_Ground: { file: 'TD_Felucia_Dirt.dds', repeat: 16, mean: [51, 31, 24] }, SF_OrtoPlutonia_Ground: { file: 'OrtoPlutonia_TerrainSnow_bbe.dds', repeat: 16, mean: [184, 196, 200] } };
const LEVEL = THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/, '1.0');             // the pieces are wound the other way round; their normals are right as they are
// the lava shines by itself: what is bright and orange in the ground's picture
const LAVA = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'vec3 hot = texture2D(map, vMapUv).rgb; totalEmissiveRadiance += hot * vec3(3., 2.7, .8) * smoothstep(.08, .35, hot.r - hot.b);'); };

export async function createFlight({ renderer, mission: n = 0, samples = 0, onProgress = () => {}, onEnd = () => {}, onExit = () => {}, mute = false }) {
  const missions = await json('./assets/sf/missions.json'), mission = missions[n];
  const [place, patterns, ships, fxTable, info] = await Promise.all([mission.id + '.json', 'rails.json', 'ships.json', 'effects.json', 'models.json'].map((f) => json('./assets/sf/' + f)));
  for (const [name, x, z] of GONE[mission.id] ?? []) place.scenery[name] = place.scenery[name].filter((p) => Math.hypot(p[0] - x, p[2] - z) > 5);
  await addSounds('./assets/audio-sf.json').catch((e) => console.warn('no starfighter sounds', e));
  const script = SCRIPTS[mission.id], own = [], keep = (x) => { own.push(x); return x; }, sky = place.sky;

  // ---- files ----
  const kinds = new Set([...script.waves.map((w) => w.kind), ...(place.guns ?? []).map((g) => g.kind), ...(script.waves.some((w) => w.armed) ? ['turret', 'ceiling', 'cannon'] : []), ...(script.waves.some((w) => w.deck) ? ['deck'] : [])].filter(Boolean));
  const wanted = new Set([...Object.keys(place.scenery), ...sky.meshes, 'Ship_JediStarfighter', 'Ship_JediStarfighterShield', 'BonusRing_01', ...[1, 2, 3, 4, 5].flatMap((r) => ['BlasterTracer_Pill_SF_Green_R' + r, 'MissileCone_SF_R' + r]), ...[...kinds].filter((k) => KINDS[k].bolt).map((k) => 'BlasterTracer_Pill_' + KINDS[k].bolt), ...script.waves.filter((w) => w.kind && w.skin).map((w) => KINDS[w.kind].model + '@' + w.skin),
    ...[...kinds].flatMap((k) => [KINDS[k].model, KINDS[k].dead]).filter(Boolean), ...script.waves.filter((w) => w.ship).map((w) => w.ship)]);
  const models = new Map(), LIVE = new Set(Object.values(KINDS).filter((k) => k.live).map((k) => k.model)); let done = 0;          // those that move their legs: the same files as in Republic Defender
  await Promise.all([...wanted].map(async (name) => { try { models.set(name, await load(`./assets/glb/${LIVE.has(name) ? 'td' : 'sf'}/${name}.glb`)); } catch (e) { console.warn('no model', name, e.message); } onProgress(++done / wanted.size); }));
  const ground = /_Ground$|Quell/.test(mission.zone) ? await load(`./assets/sf/${mission.zone}.glb`) : null;

  // ---- the place ----
  const before = { mapping: renderer.toneMapping, exposure: renderer.toneMappingExposure }; renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
  const rgb = ([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEW.fov, innerWidth / innerHeight, 0.8, 30000); scene.add(camera);
  const haze = rgb(mission.zone === 'SF_Felucia_Ground' ? [143, 128, 43] : sky.fog.color);                    // Felucia's as filmed: the file says 115, 106, 47
  if (sky.fog.near < 20000) scene.fog = new THREE.Fog(haze, sky.fog.near, sky.fog.far); scene.background = ground || !sky.cube ? haze : new THREE.Color(0);                         // the ring around the horizon lies half in that haze
  // the game reads this cube as it lies in the world; three.js would mirror one that was loaded, unless it takes it for drawn by itself. Austan's purple cloud then stands where the film has it
  if (sky.cube) { const t = scene.background = keep(new THREE.CubeTextureLoader().load([0, 1, 2, 3, 4, 5].map((k) => `./assets/sf/stars_${k}.jpg`))); t.colorSpace = THREE.SRGBColorSpace; t.isRenderTargetTexture = true; }
  const around = new THREE.Group(); scene.add(around);                     // what stays as far away as the sky
  const far = (o, order) => { if (o.material.transparent) { o.material.transparent = false; if (o.material.blending !== THREE.AdditiveBlending) o.material.blending = THREE.CustomBlending; }                 // drawn before all that is solid
    o.material.fog = false; o.material.depthWrite = false; o.material.depthTest = false; o.renderOrder = order; o.frustumCulled = false; };
  // planets are solid and shine 1.7 times as bright as their pictures, up to white, as filmed
  const planet = (m) => { m.blending = THREE.NormalBlending; m.userData.solid = true; m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight * 3.2, vec3(1.));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'planet'; return m; };
  for (const name of sky.meshes) { const m = models.get(name); if (!m) continue; m.scale.setScalar(20); let k = -20; m.traverse((o) => { if (o.isMesh) { const kind = o.material.userData.dds ?? '', add = /glow|flare|sun|star|nebula|cloud/i.test(kind); o.material = keep(new THREE.MeshBasicMaterial({ map: o.material.map, transparent: true, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending })); if (/^(Planet|Moon)_/i.test(o.userData.dds = kind)) planet(o.material); far(o, k++); o.userData.add = add; } }); around.add(m); }
  // The dome takes the colour of the place's light and the picture around the horizon is laid over it as light: that gives Quell's sky as filmed.
  const lit = /Default_Dome/i.test(sky.dome ?? '') && mission.zone === 'SF_Quell' ? [0.1, 0.4, 0.5] : null;          // its light's colour is .06 .25 .52: red and blue are that, the green is as measured on the film
  if (sky.dome) { const map = /tga$/i.test(sky.dome) ? new TGALoader().load('/packs/tga/' + sky.dome) : picture(sky.dome); map.colorSpace = THREE.SRGBColorSpace; const ball = keep(new THREE.SphereGeometry(900, 32, 16)), d = new THREE.Mesh(ball, keep(new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, toneMapped: false }))); if (lit) d.material.color.setRGB(...lit, THREE.SRGBColorSpace); if (!/tga$/i.test(sky.dome)) { const uv = ball.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); } far(d, -30); around.add(d); }
  if (sky.horizon?.file) { const map = picture(sky.horizon.file); const own = sky.horizon.top - sky.horizon.bottom, rise = lit ? 1500 : 0, sink = lit ? 60 : 0, tall = own + rise + sink, r = 50,          // over Quell the uppermost row goes on to the top of the sky, the lowest downwards
    cyl = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, tall, 48, 1, true)), keep(new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, opacity: lit ? 1 : 0.7 * (sky.horizon.opacity ?? 1), toneMapped: false }))); cyl.scale.set(6, 6, 6); cyl.position.y = ((sky.horizon.top + rise + sky.horizon.bottom - sink) / 2 + (lit ? 2 : 0)) * 6; if (lit) map.wrapT = THREE.ClampToEdgeWrapping; far(cyl, -25); if (lit) Object.assign(cyl.material, { blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }); { const uv = cyl.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 + sink / own - uv.getY(i) * tall / own); } around.add(cyl); }
  { const t = new TGALoader().load('/packs/tga/' + sky.ambientMap, (t) => { const { data, width: w, height: h } = t.image, was = data.slice();          // towards its poles a row shrinks to a point: the pixels there are one direction, so they are evened out
      for (let y = 0; y < h; y++) { const reach = Math.min(w / 2, Math.round(w * 0.06 / Math.max(0.02, Math.cos(((y + 0.5) / h - 0.5) * Math.PI)))); for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) { let sum = 0; for (let d = -reach; d <= reach; d++) sum += was[(y * w + (x + d + w * 2) % w) * 4 + k]; data[(y * w + x) * 4 + k] = sum / (2 * reach + 1); } } t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; }); pictures.add(t); const a = rad(sky.sun.heading), h = rad(sky.sun.pitch);
    LIGHT.skyLight.value = t; LIGHT.skyAmount.value = sky.ambient * 1.1; LIGHT.sunInk.value.setRGB(...sky.sun.color.map((v) => v / 255 * sky.sun.brightness * (mission.zone === 'SF_Mustafar_Ground' ? 0.2 : 1)), THREE.LinearSRGBColorSpace); LIGHT.sunWay.value.set(Math.sin(a) * Math.cos(h), Math.sin(Math.abs(h)), Math.cos(a) * Math.cos(h)); }
  // a sun written with a negative pitch stands above as well: so the decks over Christophsis and of the Malevolence are lit on the film. Mustafar's blue sun hardly shows there
  // ground lost in Felucia's haze is not drawn (560 m): on the film plants alone stand against the sky; over Quell it ends where the zone's FadeRange does
  if (ground) { const D = GROUND[mission.zone], detail = D && picture(D.file, { color: false }); if (D) detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
    ground.traverse((o) => { if (!o.isMesh) return; const t = picture(`./assets/sf/${o.material.name}.dds`); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; o.material = keep(new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }));
      const make = HULL({ extra: BRIGHT[mission.zone] ? ` reflectedLight.indirectDiffuse *= ${(BRIGHT[mission.zone] ** 2.2).toFixed(3)};` : '' }); o.material.onBeforeCompile = (s) => { make(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', LEVEL); { const end = { SF_Felucia_Ground: 560, SF_Quell: 4500 }[mission.zone]; if (end) s.fragmentShader = s.fragmentShader.replace('void main() {', `void main() {\n if (vFogDepth > ${end}.) discard;`); } if (/Mustafar/.test(mission.zone)) LAVA(s); if (!D) return; s.uniforms.detail = { value: detail };
        s.fragmentShader = 'uniform sampler2D detail;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= pow(texture2D(detail, vMapUv * ${D.repeat.toFixed(1)}).rgb / vec3(${D.mean.map((v) => (v / 255).toFixed(4))}), vec3(2.2));`); }; o.material.customProgramCacheKey = () => 'ground' + mission.zone; }); scene.add(ground); }
  const pose = new THREE.Matrix4(), at4 = new THREE.Matrix4(), spin = new THREE.Quaternion(), tilt = new THREE.Euler(), CELL = ground ? 900 : 1e9;
  for (const [name, all] of Object.entries(place.scenery)) {
    const src = models.get(name); if (!src) continue; const cells = new Map();                 // in squares, so that what is behind is not drawn
    for (const p of all) { const k = Math.floor(p[0] / CELL) + ' ' + Math.floor(p[2] / CELL); (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
    src.traverse((o) => { if (!o.isMesh || !o.visible) return; for (const list of cells.values()) {
      const inst = new THREE.InstancedMesh(o.geometry, o.material, list.length); inst.name = name;
      list.forEach(([x, y, z, yaw, pitch, roll, size], i) => { pose.compose(new V(x, y, z), spin.setFromEuler(tilt.set(pitch, yaw, roll, 'YXZ')), new V(size, size, size)); inst.setMatrixAt(i, at4.multiplyMatrices(pose, o.matrixWorld)); });
      inst.computeBoundingSphere(); scene.add(inst); } });
  }

  const friends = []; { const got = new Map(); for (const [path, x, y, z, yaw] of place.friends ?? []) { if (!got.has(path)) got.set(path, load(`./assets/glb/${path}.glb`)); const src = await got.get(path); models.set(path, src); const o = cloneBones(src); o.position.set(x, y, z); o.rotation.y = yaw; if (src.idle) { o.mixer = new THREE.AnimationMixer(o); o.mixer.clipAction(src.idle).play(); o.mixer.update(Math.random()); } scene.add(o); friends.push(o); } }

  // ---- effects ---- the game's composite effects: particles, sounds, lights and meshes, each at its own time
  const idle = new Map(), running = new Set(), waiting = []; let dead = false, time = 0;
  const sound = (id, volume = 1) => { if (!mute) gameSound('play', id, volume); }, hush = (id) => gameSound('stop', id);
  // a particle file at a place; way: how fast the world goes past it, for what is left behind in the world
  function particles(file, { parent = scene, at = [0, 0, 0], turn = [0, 0, 0], scale = 1, once = true, seen = Infinity } = {}) {
    const h = { file, fx: null, gone: false, once, seen, holder: new THREE.Group() }; h.holder.position.set(...at); h.holder.rotation.set(turn[1], turn[0], turn[2], 'YXZ'); h.holder.scale.setScalar(scale); parent.add(h.holder); running.add(h);
    const put = (fx) => { if (h.gone || dead) { once ? idle.get(file)?.push(fx) : fx.dispose(); return; } h.fx = fx; h.holder.add(fx.group); };
    const free = once && idle.get(file)?.pop(); if (free) { free.restart(); put(free); } else { if (once && !idle.has(file)) idle.set(file, []); looseEffect(file, { once, lit: true }).then(put, (e) => { console.warn('effect', file, e.message); stop(h); }); }
    return h;
  }
  function stop(h) { if (!h || h.gone) return; h.gone = true; running.delete(h); h.holder.removeFromParent(); if (h.fx) { h.fx.group.removeFromParent(); if (h.once) idle.get(h.file ?? h.fx.file)?.push(h.fx); else h.fx.dispose(); } }
  function play(id, { parent = scene, at = [0, 0, 0], turn, scale = 1, once = true, sockets = null, quiet = false, volume = 1, seen } = {}) {
    const def = fxTable[id], made = []; if (!def) return { stop() {} }; let over = false; const sounds = [];
    for (const e of def.list) for (const [when, slot] of e.times) {
      const go = () => { if (over || dead || slot) return;
        if (e.kind === 'particle') { const off = ((sockets === true ? SOCKETS : sockets)?.[e.bone]) ?? [0, 0, 0]; made.push(particles(e.file, { parent, at: [0, 1, 2].map((k) => at[k] + off[k] + e.at[k]), turn, scale: scale * e.scale, once, seen })); }
        else if (e.kind === 'sound' && !quiet) { sound(e.id, volume); sounds.push(e.id); } };
      when > 0.02 ? waiting.push({ at: time + when, go }) : go();
    }
    return { stop() { over = true; made.forEach(stop); if (!once) sounds.forEach(hush); } };
  }
  function step(dt) {
    time += dt; for (let i = waiting.length; i--;) if (waiting[i].at <= time) waiting.splice(i, 1)[0].go();
    for (const h of [...running]) { if (!h.fx) continue; if (h.seen < 1e8) { h.holder.getWorldPosition(tmp); { const far = tmp.distanceTo(camera.position); h.holder.visible = far < h.seen && far > (/Cloud/.test(h.file) ? 260 : 0); } if (!h.holder.visible) continue; } h.fx.update(dt); if (h.once && h.fx.over) stop(h); }
  }
  const tmp = new V(), tmp2 = new V(), tmp3 = new V();
  const glows = (name, holder, loud) => { return (info[name]?.fx ?? []).map((f) => particles(f.file, { parent: holder, at: f.position ?? [0, 0, 0], turn: [f.yaw ?? 0, f.pitch ?? 0, f.roll ?? 0], once: false, seen: 6000 })); };
  // no more is born, what is behind it in the world fades by itself
  const leave = (h) => { if (!h.fx) return stop(h); scene.attach(h.holder); h.fx.close(); waiting.push({ at: time + 3, go: () => stop(h) }); };
  // what the makers placed in this zone: burning wrecks, guns firing, clouds, lava, snow
  const placed = [];
  for (const q of place.areas) { if (!fxTable[q.fx]) continue;
    const opt = { at: q.at, turn: q.turn, scale: q.scale, quiet: true, seen: Math.max(q.seen, 1500) };
    if (q.every) placed.push({ q, opt, wait: q.every[0] + Math.random() * (q.every[1] - q.every[0]) }); else play(q.fx, { ...opt, once: false }); }
  for (const [name, all] of Object.entries(place.scenery)) if (/^Ship_/.test(name)) for (const p of all) { const o = new THREE.Group(); o.position.set(p[0], p[1], p[2]); o.rotation.set(p[4], p[3], p[5], 'YXZ'); o.scale.setScalar(p[6]); scene.add(o); glows(name, o); }

  // ---- the player's ship ----
  const ship = new THREE.Group(), hull = models.get('Ship_JediStarfighter'), shell = models.get('Ship_JediStarfighterShield'); ship.add(hull); scene.add(ship); 
  if (shell) { shell.traverse((o) => { if (o.isMesh) o.material = keep(new THREE.MeshBasicMaterial({ map: o.material.map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); }); shell.visible = false; ship.add(shell); }
  // what flies past him: chips and streaks in space, dust near the ground, sparks over the lava (PFX_Debris_Space, _Atmosphere, _Atmosphere_Mustafar), 20 m ahead of the ship
  const PASSING = mission.zone === 'SF_Mustafar_Ground' ? 1741 : /_Ground$/.test(mission.zone) ? 1740 : 1032;
  let engine = null, boostFx = null, hurtFx = null, dustFx = null, hurtAt = 0, rankNow = 0;

  // ---- things in flight ----
  const views = new Map();
  // a bolt is a solid core with a glow of its own colour over it, in the tints of the model itself; the two add up to one flat colour, as filmed
  const RED = [0.6471 + 1, 0.0039 + 0.0627, 0.0039 + 0.0627];
  for (const [name, m] of models) if (/^BlasterTracer/.test(name)) { const sum = [0, 0, 0]; let own2 = 0; m.traverse((o) => { if (!o.isMesh) return; const { def, set } = o.material.userData; if (set?.tint && !(own2 & (def === 'dc5f9791' ? 1 : 2))) { own2 |= def === 'dc5f9791' ? 1 : 2; for (let k = 0; k < 3; k++) sum[k] += set.tint[k]; } });
    const c = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(...(own2 === 3 ? sum : RED).map((v) => Math.min(1, v)), THREE.SRGBColorSpace), fog: false, toneMapped: false })); m.traverse((o) => { if (!o.isMesh) return; if (o.material.userData.def === 'dc5f9791') o.material = c; else o.visible = false; }); }
  const bolt = (name) => { const m = models.get('BlasterTracer_Pill_' + name)?.clone() ?? new THREE.Group(); scene.add(m); return m; };
  const lookAlong = (o, way, up = UP) => { o.up.copy(up); tmp2.copy(o.position).add(way); o.lookAt(tmp2); };                       // models look along +z
  const UP = new V(0, 1, 0);
  function enemyView(e) {
    const src = models.get(e.skin ? e.def.model + '@' + e.skin : e.def.model) ?? models.get(e.def.model), g = new THREE.Group(); if (src) { const c = e.def.live ? cloneBones(src) : src.clone(); if (e.def.live && src.walk) { g.mixer = new THREE.AnimationMixer(c); const w = g.mixer.clipAction(src.walk); w.play(); w.time = Math.random() * 0.1; } c.position.set(0, 0, 0); g.add(c); g.body = c; } g.scale.setScalar(e.def.scale ?? 1); scene.add(g); if (e.kind === 'hanging') { g.turned = new THREE.Group(); g.turned.rotation.z = Math.PI; g.turned.add(g.body); g.add(g.turned); }
    if (e.def.trail) g.glow = play(e.def.trail, { parent: g, once: false, quiet: true }); else if (e.kind === 'transport') g.marks = glows(e.def.model, g);
    return g;
  }
  const drop = (v) => { v.removeFromParent(); v.glow?.stop(); v.marks?.forEach(leave); };
  const world = (r) => tmp.fromArray(toWorld(battle.f, r)).clone();

  // ---- words over the battle ---- the points in green or gold, GOOD and the like
  // they stay where they appeared on the screen, as filmed
  const floats = [], prints = new Map(); let cheer = null, cheerAt = null;
  // the letters are the game's own $MainFont (tools/build-namefont.mjs), with the dark edge of their colour, as filmed
  function print(text, ink) {
    const key = text + ink; if (prints.has(key)) return prints.get(key);
    const c = document.createElement('canvas'), x = c.getContext('2d'), size = 80, letters = [...text].map((ch) => lettering.glyphs[ch] ?? lettering.glyphs[' '] ?? [0.3, '']), wide = letters.reduce((w, [a]) => w + a, 0) * size; c.width = 512; c.height = 96;
    const each = (draw) => { x.setTransform(size, 0, 0, size, 256 - wide / 2, 74); for (const [a, d] of letters) { draw(new Path2D(d)); x.translate(a, 0); } };
    x.lineJoin = 'round'; x.strokeStyle = '#' + new THREE.Color(ink).multiplyScalar(0.07).getHexString(); x.lineWidth = 13 / size; each((q) => x.stroke(q)); x.fillStyle = ink; each((q) => x.fill(q, 'evenodd'));
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; const m = keep(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); prints.set(key, m); return m;
  }
  function float(text, ink, p, tall, life = 1.4, rise = 0) { const s = new THREE.Sprite(print(text, ink).clone()); s.position.copy(p); s.renderOrder = 20; scene.add(s); floats.push({ s, age: 0, life, tall, rise, on: s.position.clone().project(camera) }); }

  // ---- what happens ----
  let battle, hud = null, shown = 0, talking = 0, said = 0, paused = false, ended = false, endAt = 0;
  const tell = (what, x) => {
    if (what === 'shot') { if (x.side < 0 || x.rank > 2) play(ships.ranks.find((r) => r[0] === 1 && r[1] === x.rank)[x.side < 0 ? 3 : 4], { parent: ship, sockets: true, quiet: x.side > 0 }); }
    else if (what === 'missile') play(1133);
    else if (what === 'bolt') { const { def } = x.from, v = views.get(x.from), near = x.p[0] < 260; if (def.flash && v) play(def.flash, { parent: v, sockets: { MUZZLE: def.muzzle, MUZZLE_MIDDLE: def.muzzle }, quiet: !near, volume: 0.5 }); else if (near) sound(1078, 0.5); }
    else if (what === 'hit') { const p = world(x.p); play(1093, { at: p.toArray(), scale: 1.5, quiet: true }); }
    else if (what === 'blast') play([1962, 1963, 1964, 1965, 1966][x.rank - 1], { at: world(x.p).toArray() });
    else if (what === 'kill') { const p = world(x.p), v = views.get(x); if (x.def.still) p.fromArray(x.world); play(x.def.end, { at: p.toArray(), scale: 1 }); if (x.def.still && x.def.dead && v) { v.remove(v.body); const c = models.get(x.def.dead)?.clone(); if (c) v.add(v.body = c); } }
    else if (what === 'pay') float(String(x.pay), x.pay >= 500 && (!x.e || x.e.def.points >= 500) ? '#ffc814' : '#0ad228', world(x.p), 0.053);
    else if (what === 'word') { cheerAt = world(x.p).project(camera); cheer?.show(WORDS[x.k]); }
    else if (what === 'hurt') { FLUSH.ink.value = 0.35; play(x.def ? 1092 : 1093, { parent: ship }); }          // orange_shader of ActorModelMaterialDefinitions.xml: 35% orange, gone in half a second
    else if (what === 'dead') { play(2003, { parent: ship, sockets: true, once: true }); play(1266, { at: ship.position.toArray() }); }
    else if (what === 'back') { hull.visible = true; }
    else if (what === 'roll') play(1126); else if (what === 'boost') { boostFx?.stop(); boostFx = x ? play(1037, { parent: ship, sockets: true, once: false }) : null; }
    else if (what === 'take') { play(POWERS[x.kind].take, { parent: ship }); if (POWERS[x.kind].say) float(POWERS[x.kind].say, '#35c8ff', ship.position.clone().add(new V(0, -1.5, 0)), 0.045, 2); if (x.kind === 'safe') play(1123, { parent: ship, quiet: false }); if (x.kind === 'ring') hud?.double(10000); drop(views.get(x) ?? new THREE.Group()); views.delete(x); }
    else if (what === 'end') { ended = true; endAt = time; won = x; finish(x); }
    if (what === 'gone' && views.has(x)) { drop(views.get(x)); views.delete(x); }
    if (what === 'kill' && hud) hud.streak(battle.rank[7]);
  };
  let won = false;
  function finish(good) { for (const f of [boostFx, engine, hurtFx, dustFx]) f?.stop(); setTimeout(() => { if (!dead) onEnd(good, battle.score, { time: battle.clock, kills: battle.kills, streak: battle.best, accuracy: battle.accuracy }); }, good ? 600 : 1800); }
  function restart() {
    for (const v of views.values()) drop(v); views.clear(); for (const f of floats) f.s.removeFromParent(); floats.length = 0; cheer?.clear(); for (const h of [...running]) if (h.once) stop(h); waiting.length = 0; for (const f of [engine, boostFx, hurtFx, dustFx]) f?.stop(); engine = boostFx = hurtFx = dustFx = null; hurtAt = rankNow = 0; ended = false; won = false; shown = 0; said = 0; hull.visible = true; paused = false;
    allGameSounds('stop'); battle = new Battle({ mission, place, patterns, script, ships, film: FILM[mission.id], tell }); bars(false); if (place.music) sound(place.music);
  }

  // ---- the closing film ---- black bars, no gauges, and the ship seen from beside its way. When it begins is read off the recordings; where the camera stands is OURS (the game's files hold no cameras for these missions)
  const strips = ['top', 'bottom'].map((side) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;${side}:0;height:0;background:#000;z-index:5;pointer-events:none;transition:height .5s`; document.body.append(d); return d; });
  let filming = false, stand = null;
  const bars = (on) => { filming = on; stand = null; for (const d of strips) d.style.height = on ? '10vh' : '0'; hud?.film(on); };
  function filmed(b) {
    if (!filming) bars(true); const t = b.t; if (!stand || t > stand.until) { const f = b.rail.frame(Math.min(b.rail.time, t + 2), 0.5), k = stand ? stand.k + 1 : 0, p = toWorld(f, [k % 2 ? 6 : 26, 5 + (k % 3) * 3, k % 2 ? -15 : 13]); stand = { k, p, until: t + 5.5 }; }
    camera.position.fromArray(stand.p); camera.up.set(0, 1, 0); camera.lookAt(ship.position); camera.fov = VIEW.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  // ---- hands ---- as in the game's own instructions: left button lasers, right button missiles, Z and X roll, space boosts; the ship flies with W A S D or the arrows
  const view = document.createElement('div'), quit = new AbortController(), on = { signal: quit.signal }, keys = new Set(), hand = { x: 0, y: 0, fire: false, missile: false, roll: 0 }; view.className = 'tdview'; view.style.cursor = "crosshair"; document.body.append(view);
  view.addEventListener('pointermove', (e) => { hand.x = e.clientX / innerWidth * 2 - 1; hand.y = 1 - e.clientY / innerHeight * 2; hand.fire = !!(e.buttons & 1); }, on);
  view.addEventListener('pointerdown', (e) => { hand.x = e.clientX / innerWidth * 2 - 1; hand.y = 1 - e.clientY / innerHeight * 2; if (e.button === 0) hand.fire = true; if (e.button === 2) hand.missile = true; }, on);
  addEventListener('pointerup', (e) => { if (e.button === 0) hand.fire = false; }, on); view.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('#windows .game, #windows .dialog')) return; e.stopPropagation(); keys.add(e.code); if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); if (e.repeat) return;
    if (e.code === 'KeyZ') hand.roll = -1; if (e.code === 'KeyX') hand.roll = 1; if (e.code === 'KeyP') act.pause(); if (e.code === 'Escape') { act.pause(true); onExit(); } }, { ...on, capture: true });
  addEventListener('keyup', (e) => keys.delete(e.code), { ...on, capture: true }); addEventListener('blur', () => { keys.clear(); hand.fire = false; }, on);
  const act = { restart, pause(v = !paused) { paused = v; allGameSounds(v ? 'pause' : 'resume'); } };

  let post = samples === null ? null : createPost(renderer, scene, camera, samples); if (post) { const clean = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 v; void main() { vec4 c = texture2D(tDiffuse, v); gl_FragColor = any(isnan(c)) || any(isinf(c)) ? vec4(0., 0., 0., 1.) : clamp(c, 0., 60.); }' }); post.insertPass(clean, 1); }          // one broken point would spread into a black square
  post?.setBloom(Math.min(0.6, 0.35 + sky.bloom * 0.2)); if (post) for (const p of post.passes) if ('threshold' in p) p.threshold = 0.86;
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); post?.setSize(innerWidth, innerHeight); }, on);

  // ---- every frame ----
  let bank = 0, nose = new THREE.Quaternion(), pilot = null, zoom = 1; const ray = new V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), marks = [], camQ = new THREE.Quaternion();
  const D = () => battle.ship.distance;
  function place3(f) {                                              // the camera flies the path itself; the ship moves about in front of it
    const back = new V(-f.ahead[0], -f.ahead[1], -f.ahead[2]), side = new V(...f.side), up = new V(...f.up); M.makeBasis(side, up, back); camQ.setFromRotationMatrix(M);
    camera.position.fromArray(f.p).addScaledVector(back, D()).addScaledVector(up, VIEW.high); camera.quaternion.copy(camQ);
    zoom += ((battle.boosting ? 1.25 : 1) - zoom) * 0.08; const fov = Math.min(110, VIEW.fov * zoom); if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
  }
  function input() {
    const held = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0), high = Math.tan(rad(VIEW.fov / 2)) * D(), wide = high * camera.aspect;
    if (pilot) return pilot(battle, { room: [wide * 0.92, high * 0.86], eye: [-D(), VIEW.high, 0] });
    ray.set(hand.x, hand.y, 0.5).unproject(camera).sub(camera.position).normalize(); const f = battle.f, w = ray.toArray(), dir = [f.ahead, f.up, f.side].map((q) => q[0] * w[0] + q[1] * w[1] + q[2] * w[2]);
    const i = { x: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), y: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), fire: hand.fire, missile: hand.missile, roll: hand.roll, boost: held('Space'), eye: [-D(), VIEW.high, 0], way: dir, room: [wide * 0.92, high * 0.86] }; hand.missile = false; hand.roll = 0; return i;
  }
  function update(dt, show = true) {
    if (dead) return; const run = paused ? 0 : dt;
    if (run && !ended) battle.update(run, input()); else if (run && ended) battle.f = battle.rail.frame(battle.t + (time - endAt), 0.5, 1);
    if (dead) return; const b = battle, f = b.f; b.filmed || ended && won ? filmed(b) : place3(f); step(run);
    around.position.copy(camera.position); FLUSH.ink.value = Math.max(0, FLUSH.ink.value - run * 0.7);
    // the ship: banks with its way, its nose follows the pointer
    ship.position.fromArray(toWorld(f, [0, b.y, b.x])); const to = input.last = b.target ? toWorld(f, b.target.p) : null;
    tmp.copy(ray).multiplyScalar(60).add(camera.position); if (to) tmp.fromArray(to); { const l = tmp.distanceTo(ship.position); if (l < 140) tmp.addScaledVector(tmp2.fromArray(f.ahead), 140 - l); } if (pilot && !to) tmp.copy(ship.position).add(tmp2.fromArray(f.ahead).multiplyScalar(100));
    tmp.addScaledVector(tmp2.fromArray(f.up), -0.55 * tmp3.copy(tmp).sub(ship.position).dot(tmp2)); M.lookAt(tmp, ship.position, tmp2.fromArray(f.up)); Q.setFromRotationMatrix(M); nose.slerp(Q, Math.min(1, run * 9)); ship.quaternion.copy(nose);
    bank += (b.vx / b.ship.speed * 0.95 - bank) * Math.min(1, run * 8); const turn = b.roll ? b.roll.way * b.roll.t / 0.7 * Math.PI * 2 : 0; hull.rotation.z = bank + turn; if (shell) { shell.rotation.z = hull.rotation.z; const on = RULES.safe - b.invulnerable; shell.visible = b.invulnerable > 0 && !BLINK.some(([from, to]) => on >= from && on < to); }
    hull.visible = b.down <= 0 && !(b.safe > 0 && b.invulnerable <= 0 && b.clock > 3 && Math.floor(time * 12) % 2); if (b.down > 0) ship.visible = b.down > 1.7; else ship.visible = true;
    if (!dustFx && !ended) dustFx = play(PASSING, { parent: ship, once: false });
    const rank = Math.min(5, b.multiplier); if (rank !== rankNow && !ended) { rankNow = rank; engine?.stop(); engine = play(ships.ranks.find((r) => r[0] === 1 && r[1] === rank)[8], { parent: ship, sockets: true, once: false }); const loud = ships.ranks.find((r) => r[0] === 1 && r[1] === 5)[9]; rank === 5 ? sound(loud) : hush(loud); }
    const level = b.shield <= 0.25 ? 3 : b.shield <= 0.5 ? 2 : b.shield <= 0.75 ? 1 : 0; if (level !== hurtAt) { hurtAt = level; hurtFx?.stop(); hurtFx = level && !ended ? play(ships.damage.find((q) => q[0] === 1 && q[1] === level)[3], { parent: ship, sockets: true, once: false }) : null; }

    for (const q of friends) if (q.position.distanceTo(camera.position) < 400) q.mixer?.update(run);
    // the others
    for (const e of b.enemies) {
      let v = views.get(e); if (!v) { if (e.hidden) continue; views.set(e, v = enemyView(e)); } v.visible = !e.hidden; if (e.hidden) continue; if (e.p[0] < 300) v.mixer?.update(run);
      if (e.still) { if (!v.set || e.on) { v.set = true; v.position.fromArray(e.world); } if (!e.dead && e.p[0] < 500) { tmp.copy(ship.position); if (e.kind !== 'mtt' && e.kind !== 'cannon' && e.kind !== 'walker') { tmp2.copy(tmp).sub(v.position); v.rotation.set(0, Math.atan2(tmp2.x, tmp2.z), 0); } else v.rotation.y = e.face ?? 0; } continue; }
      const p = toWorld(f, e.p), first = !v.last; v.position.fromArray(p); const w = first ? null : tmp.set((p[0] - v.last[0]) / (run || 1), (p[1] - v.last[1]) / (run || 1), (p[2] - v.last[2]) / (run || 1)); v.last = p;
      // seen from the player they come head on or lead away: they point where they go around the player
      const rel = e.v[0] * f.ahead[0] + e.v[1] * f.up[0] + e.v[2] * f.side[0], way = tmp2.set(rel, e.v[0] * f.ahead[1] + e.v[1] * f.up[1] + e.v[2] * f.side[1], e.v[0] * f.ahead[2] + e.v[1] * f.up[2] + e.v[2] * f.side[2]); if (way.lengthSq() < 4) way.fromArray(f.ahead); if (run) { v.way ??= way.clone().normalize(); v.way.lerp(way.normalize(), Math.min(1, run * 6)); }
      const dir = v.way ?? way; M.lookAt(tmp2.copy(v.position).add(dir), v.position, UP); v.quaternion.setFromRotationMatrix(M); if (v.body) v.body.rotation.z = e.roll ?? 0;
    }
    for (const s of b.shots) { let v = views.get(s); if (!v) views.set(s, v = bolt('SF_Green_R' + s.rank)); v.position.fromArray(toWorld(f, s.p)); tmp.set(0, 0, 0); for (const [k, q] of [[0, f.ahead], [1, f.up], [2, f.side]]) tmp.addScaledVector(tmp2.fromArray(q), s.way[k]); lookAlong(v, tmp.clone()); }
    for (const s of b.bolts) { let v = views.get(s); if (!v) views.set(s, v = bolt(s.from.def.bolt)); v.position.fromArray(toWorld(f, s.p)); tmp.set(0, 0, 0); for (const [k, q] of [[0, f.ahead], [1, f.up], [2, f.side]]) tmp.addScaledVector(tmp2.fromArray(q), s.way[k]); lookAlong(v, tmp.clone()); }
    for (const s of b.missiles) { let v = views.get(s); if (!v) { v = new THREE.Group(); const name = 'MissileCone_SF_R' + s.rank, c = models.get(name); if (c) v.add(c.clone()); scene.add(v); views.set(s, v); v.position.fromArray(toWorld(f, s.p)); v.marks = glows(name, v); } v.position.fromArray(toWorld(f, s.p)); tmp.set(0, 0, 0); for (const [k, q] of [[0, f.ahead], [1, f.up], [2, f.side]]) tmp.addScaledVector(tmp2.fromArray(q), s.way[k]); lookAlong(v, tmp.clone()); }
    for (const q of b.powers) { if (!q.p || q.p[0] > 700) continue; let v = views.get(q); if (!v) { v = new THREE.Group(); v.position.fromArray(q.world); scene.add(v); views.set(q, v); if (q.kind === 'ring') { const m = models.get('BonusRing_01').clone(); m.rotation.y = Math.PI / 2; v.add(m); } else v.glow = play(POWERS[q.kind].loop, { parent: v, once: false, quiet: true }); } v.quaternion.copy(camera.quaternion); if (q.kind === 'ring') v.rotateZ(time); }
    // what burns has the makers' own fire for its hull: flames along its edges, smoke by the bridge
    for (const o of b.others) { let v = views.get(o); if (!v) { const m = models.get(o.ship); if (!m) continue; v = new THREE.Group(); v.body = m.clone(); v.add(v.body); if (o.scale) v.scale.setScalar(o.scale); scene.add(v); views.set(o, v); v.marks = glows(o.ship, v); if (TRAILS[o.ship]) v.glow = play(TRAILS[o.ship], { parent: v, once: false, quiet: true, sockets: true }); if (o.burns) v.fires = play(o.burns, { parent: v, once: false, quiet: true }); } const h = { ...lie(o), p: o.path.at(o.age).p }; if (o.back) h.ahead = h.ahead.map((q) => -q); const p = o.off ? h.p.map((c, k) => c + o.off[k]) : h.p; v.position.fromArray(p); if (o.path.points.length > 1) lookAlong(v, tmp.fromArray(h.ahead).clone()); v.body.rotation.z = h.roll; }
    camera.updateMatrixWorld();
    if (cheer?.on && !paused) cheer.update(run, cheerAt.z < 1 ? (cheerAt.x + 1) / 2 * innerWidth : null, (1 - cheerAt.y) / 2 * innerHeight);
    for (let i = floats.length; i--;) { const q = floats[i]; q.age += run; q.s.position.copy(q.on).unproject(camera); const k = q.s.position.distanceTo(camera.position) * Math.tan(rad(camera.fov / 2)) * 2 * q.tall * (q.tall > 0.06 ? 1 + 0.4 * Math.max(0, 1 - (q.life - q.age) * 2) : 1); q.s.scale.set(k * 5.33, k, 1); q.s.material.opacity = Math.min(1, (q.life - q.age) * 2); if (q.age > q.life) { q.s.removeFromParent(); q.s.material.dispose(); floats.splice(i, 1); } }
    for (const q of placed) if ((q.wait -= run) <= 0) { q.wait = q.q.every[0] + Math.random() * (q.q.every[1] - q.q.every[0]); if (tmp.fromArray(q.q.at).distanceTo(camera.position) < 2500) play(q.q.fx, q.opt); }

    // ---- what is said ---- by the time on the path, as recorded
    while (said < mission.lines.length && mission.lines[said][0] <= b.t && !ended) { const [, who, text, voice] = mission.lines[said++]; if (voice) sound(voice); hud?.talk(who, text); }
    if (mission.end && said === mission.lines.length && mission.end[0] <= b.t && !ended) { said++; const [, who, text, voice] = mission.end; sound(voice); hud?.talk(who, text); }
    if (shown < b.score) shown = Math.min(b.score, shown + Math.max(200, (b.score - shown) * 3) * run);
    marks.length = 0; for (const e of b.enemies) { if (e.hidden || e.dead || e.p[0] < 15 || e.p[0] > 650) continue; tmp.fromArray(toWorld(f, e.p)).project(camera); if (Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1) marks.push({ id: e.id, x: (tmp.x + 1) / 2, y: (1 - tmp.y) / 2, far: e.p[0] }); } marks.sort((p, q) => p.far - q.far); marks.length = Math.min(10, marks.length);
    if (show) hud?.update(dt); if (show) post ? post.render() : renderer.render(scene, camera);
  }
  function dispose() {
    dead = true; quit.abort(); strips.forEach((d) => d.remove()); hud?.remove(); cheer?.remove(); view.remove(); allGameSounds('stop'); for (const h of running) h.fx?.dispose(); for (const l of idle.values()) for (const x of l) x.dispose(); running.clear();
    for (const m of [...models.values(), ground].filter(Boolean)) m.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    for (const x of own) x.dispose(); for (const t of pictures) t.dispose(); pictures.clear(); post?.renderTarget1.dispose(); post?.renderTarget2.dispose(); for (const p of post?.passes ?? []) p.dispose?.(); post = null; renderer.toneMapping = before.mapping; renderer.toneMappingExposure = before.exposure;
  }
  restart(); await Promise.race([Promise.all([...pictures].map((t) => t.ready)), new Promise((r) => setTimeout(r, 20000))]);
  cheer = await createCheer();
  hud = await createHud({ faces: FACES, state: () => { const boss = battle.enemies.find((e) => e.def.boss && !e.hidden && !e.dead); return { battle, score: shown, marks, boss: boss ? { name: boss.def.name, health: Math.max(0, boss.hp / boss.full) } : null }; } });
  await breathe(); restart(); await warmUp(renderer, scene, camera, post?.renderTarget1 ?? null);
  return { around, mission, update, dispose, act, camera, scene, ship, hud, input, get battle() { return battle; }, get ended() { return ended; }, set pilot(p) { pilot = p; }, VIEW,
    // for tests: what effects run, and a jump to a moment of the path
    get effects() { return [...running].map((h) => h.file); },
    seek(t) { const gone = t - battle.t; for (const o of battle.others) o.age += gone; battle.queue = battle.queue.filter((w) => w.at >= t || w.ship).map((w) => w.at >= t ? w : { ...w, late: (w.late ?? 0) + t - w.at, at: t }); battle.t = t; said = mission.lines.filter((l) => l[0] < t).length; battle.f = battle.rail.frame(t, 0.5, 1); } };
}
