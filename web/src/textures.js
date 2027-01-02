import { DDSLoader } from 'three/addons/loaders/DDSLoader.js';
import * as THREE from 'three';
import { LIGHT, lightMaterial } from './roomlight.js';
import { screenTexture } from './screens.js';

// three.js reads compressed and 32-bit files; the pack also has plain 24-bit, 16-bit and 8-bit grey ones.
class PackDDS extends DDSLoader {
  parse(buffer, mips) {
    const h = new DataView(buffer), u = (i) => h.getUint32(i * 4, true), bits = u(22);
    if (u(20) & 4 || bits === 32) return super.parse(buffer, mips);
    const src = new Uint8Array(buffer), step = bits >> 3, masks = [23, 24, 25, 26].map((i) => u(i)), grey = step === 1;
    const shift = masks.map((m) => (m ? 31 - Math.clz32(m & -m) : 0)), top = masks.map((m, i) => (m ? m >>> shift[i] : 1));
    const mipmaps = []; let at = 4 + u(1), w = u(4), ht = u(3);
    for (let k = 0, n = Math.max(1, u(7)); k < n && at + w * ht * step <= src.length; k++) {
      const data = new Uint8Array(w * ht * 4);
      for (let i = 0; i < w * ht; i++, at += step) {
        let v = 0; for (let j = 0; j < step; j++) v |= src[at + j] << (8 * j);
        for (let c = 0; c < 4; c++) data[i * 4 + c] = c === 3 ? (masks[3] ? ((v & masks[3]) >>> shift[3]) * 255 / top[3] : 255)
          : grey ? v : ((v & masks[c]) >>> shift[c]) * 255 / top[c];
      }
      mipmaps.push({ data, width: w, height: ht }); w = Math.max(1, w >> 1); ht = Math.max(1, ht >> 1);
    }
    return { mipmaps, width: u(4), height: u(3), format: THREE.RGBAFormat, mipmapCount: mipmaps.length, isCubemap: false };
  }
}
const loader = new PackDDS();
const cache = new Map();

// Texture quality: leave out the largest 0 to 3 picture sizes the files carry.
let leaveOut = 0;
function trim(tex) {
  const all = tex.userData.sizes ??= tex.mipmaps;
  if (!all?.length || tex.isCubeTexture) return;
  let n = 0;
  while (n < leaveOut && all[n + 1] && all[n + 1].width >= 32 && all[n + 1].height >= 32 && all[n + 1].width % 4 === 0 && all[n + 1].height % 4 === 0) n++;
  if (tex.mipmaps.length === all.length - n) return;
  tex.dispose(); tex.mipmaps = all.slice(n); tex.image = { width: all[n].width, height: all[n].height }; tex.needsUpdate = true;
}
export function textureQuality(n) { leaveOut = n; for (const t of cache.values()) trim(t); }

// Load a .dds by its exact filename. `color: false` for normal and mask maps.
export function loadDDS(name, { color = true } = {}) {
  if (name === 'elec_thin_anim.dds') name = 'Elec_thin_anim.dds';          // the one name an effect spells otherwise than its file
  const key = name + color;
  if (cache.has(key)) return cache.get(key);
  let done;
  const ready = new Promise(r => { done = r; });
  const tex = loader.load(name.startsWith('./') ? name : '/packs/dds/' + name, (t) => { trim(t); done(t); }, undefined, () => {
    console.warn('missing texture', name); done(null);
  });
  tex.ready = ready;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  cache.set(key, tex);
  return tex;
}

const signs = new Map();
function loadSign(name) {
  if (!signs.has(name)) {
    const t = new THREE.TextureLoader().load('./assets/signs/' + name);
    t.flipY = false; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    signs.set(name, t);
  }
  return signs.get(name);
}

const CUTOUT = /plant|staircase_01/i;
// Colour alpha is a glow mask on these; elsewhere it is unused.
const GLOW_MASK = /decor_0[12]|dealboard|shop_/i;
const SELF_LIT = /hologram|portrait|scroll/i;
const ROUGH = [[/floor/i, 0.62], [/glass/i, 0.15], [/trims|support|pillar|railing|decor|stair/i, 0.6]];

// The shipped occlusion maps keep shade strength in alpha (1 = fully shaded).
export const AO_CHUNK = THREE.ShaderChunk.aomap_fragment
  .replace('texture2D( aoMap, vAoMapUv ).r', '( 1.0 - texture2D( aoMap, vAoMapUv ).a )');

// Shader families, by definition hash in the shipped materials.
// The helmet of the Umbarans is a clear dome with a bright rim: the game's pictures of them show the face inside (icon_hologram_UmbaranSoldier). How clear exactly is ours.
const DOME = '4c9382d2', DOME_CHUNK = `float rim = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5); diffuseColor.a = .08 + .75 * rim; outgoingLight += vec3(.55, .75, .8) * rim * .6;
  #include <opaque_fragment>`;
const GLASS = '761b693e', RAY = 'cee5dc19', WATER = '0cb98333', FALLS = 'd98f081c', SHIELD = 'a17e5987', HOLO = 'f0d7aa74', SCREEN_ADD = 'ff9530df';
const SHINY = ['5cda7270', 'ab2dc772'];                 // colour alpha says how mirror-like
export const CUT = ['b66d6118', 'dc60583e', 'ce563fef'];       // colour alpha cuts holes
const GLOSS = [[/floor|carpet/i, 0.16], [/trim|stage|table/i, 0.1]];

const TINTED = '0ada8d49';                              // colour alpha says where the tint goes (_CT files only)
const TINT_CHUNK = `#include <map_fragment>
  #ifdef USE_MAP
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * cwaTint, sampledDiffuseColor.a);
  #endif`;

// The player's face: colour alpha marks the iris, and markings are a second picture laid over the skin (its alpha says where).
function faceChunk({ eyes, overlay }) {
  return ['#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_MAP
    ${eyes ? `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(${eyes.map((v) => (v ** 2.2 * 1.6).toFixed(4)).join()}), sampledDiffuseColor.a);` : ''}
    ${overlay ? 'vec4 cwaMark = texture2D(cwaOverlay, vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, cwaMark.rgb, cwaMark.a);' : ''}
    diffuseColor.a = 1.;
  #endif`];
}

// The ice and the halls of Orto Plutonia's race tracks: the second picture is no shade but the snow lying on them, its alpha says where.
const LAID = /snowdetail_bbe/i, LAID_CHUNK = `#include <map_fragment>
  #ifdef USE_AOMAP
    { vec4 laid = texture2D(aoMap, vAoMapUv); diffuseColor.rgb = pow(mix(cwaToGamma(diffuseColor.rgb), laid.rgb, laid.a), vec3(2.2)); }
  #endif`;

const unlitVertex = `varying vec2 vUv; varying vec3 vN, vP;
void main(){ vUv = uv; mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = M * instanceMatrix;
  #endif
  vec4 w = M * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(M) * normal);
  gl_Position = projectionMatrix * viewMatrix * w; }`;
const unlit = (uniforms, body, more = {}) => new THREE.ShaderMaterial({ vertexShader: unlitVertex, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  uniforms: { cwaTime: LIGHT.cwaTime, ...uniforms }, fragmentShader: `uniform float cwaTime; varying vec2 vUv; varying vec3 vN, vP;\n${body}
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`, ...more });
const tex = (name, color = false) => ({ value: loadDDS(name, { color }) });

// Pools: two crossing ripple maps bend the reflection of the game's sky cube over a tinted, see-through body.
const water = (names, tint) => unlit({ a: tex(names[0]), b: tex(names[1]), c: tex(names[2]), cube: LIGHT.cwaCube, tint: { value: new THREE.Color(...tint) } }, /* glsl */`
uniform sampler2D a, b, c; uniform samplerCube cube; uniform vec3 tint;
void main(){
  vec2 p = vP.xz * .3, t = cwaTime * vec2(.02, .013);
  vec3 n = texture2D(a, p + t).xyz + texture2D(b, p * .8 - t.yx).xyz + texture2D(c, p * .55 + t.yx * 1.6).xyz - 1.5;
  vec3 N = normalize(vec3(n.x * .55, 1., n.y * .55)), V = normalize(cameraPosition - vP);
  float rim = pow(1. - max(dot(N, V), 0.), 3.);
  vec3 sky = textureCube(cube, reflect(-V, N)).rgb;
  vec3 col = tint * (.42 + .35 * n.x) + sky * (.06 + .42 * rim) + pow(max(sky.r - .5, 0.) * 2., 3.) * .25;
  gl_FragColor = vec4(pow(col, vec3(2.2)), .62 + .3 * rim);`);

// Falling water: two sheets sliding at different speeds, thinned by their alpha maps.
const falls = (names) => unlit({ mask: tex(names[0]), slow: tex(names[2], true), fast: tex(names[3], true) }, /* glsl */`
uniform sampler2D mask, slow, fast;
void main(){
  vec2 s = vec2(vUv.x * 1.6, vUv.y - cwaTime * .55), q = vec2(vUv.x, vUv.y - cwaTime * .4);
  vec4 m = texture2D(mask, q);
  vec3 col = texture2D(slow, q).rgb * .8 + texture2D(fast, s).rgb * .9 + .06;
  gl_FragColor = vec4(col, clamp(.35 + max(m.r, 1. - m.a) * .6, 0., .92));`);

// Light shafts and hologram glow: brightest where you look through the middle of the cone.
const ray = (name, tint, strength) => unlit({ map: tex(name, true), tint: { value: new THREE.Color(...tint) }, k: { value: strength } }, /* glsl */`
uniform sampler2D map; uniform vec3 tint; uniform float k;
void main(){
  vec4 m = texture2D(map, vUv);
  float face = abs(dot(normalize(vN), normalize(cameraPosition - vP)));
  gl_FragColor = vec4(m.rgb * tint * m.a * k * smoothstep(0., .75, face), 1.);`, { blending: THREE.AdditiveBlending });

const shield = (name, color) => unlit({ map: tex(name, true), n: tex('water2n.dds'), tint: { value: new THREE.Color(...color) } }, /* glsl */`
uniform sampler2D map, n; uniform vec3 tint;
void main(){
  vec2 w = texture2D(n, vUv * 2. + cwaTime * .025).xy - .5;
  float pulse = .75 + .25 * sin(cwaTime * 2. + vP.y);
  gl_FragColor = vec4(texture2D(map, vUv + w * .1 + vec2(0., -cwaTime * .025)).rgb * tint * pulse * .9, 1.);`, { blending: THREE.AdditiveBlending });

// Holographic posters and portraits: their picture with fine scan lines running through.
const holo = (map, tint = [1, 1, 1]) => unlit({ map: { value: map }, tint: { value: new THREE.Color(...tint) } }, /* glsl */`
uniform sampler2D map; uniform vec3 tint;
void main(){
  vec4 m = texture2D(map, vUv);
  float line = .82 + .18 * sin(vP.y * 60. - cwaTime * 5.), sweep = smoothstep(.96, 1., sin(vP.y * 1.5 - cwaTime * 1.2)) * .25;
  gl_FragColor = vec4(m.rgb * tint * (line + sweep) * 1.05, m.a);`, { depthWrite: true });

// A replacement material for the special families, or null for ordinary surfaces.
function special({ dds, def, set = {}, all }) {
  if (def === WATER) return water(all, set.tint ?? [1, 1, 1]);
  if (def === FALLS) return falls(all);
  if (def === RAY) return ray(dds, set.tint ?? [1, 1, 1], /Glow/i.test(dds) ? 0.8 : (set.opacity ?? 1) < 0.5 ? 0.1 : 0.24);
  if (def === SHIELD) return shield(dds, [1, 0.32, 0.4]);
  if (def === HOLO && !/\.swf$/i.test(dds)) return holo(loadDDS(dds));
  return null;
}

function tinted(def, dds, { tint }) {
  if (def !== TINTED || !tint || !/_CT\.dds$/i.test(dds)) return [];
  return [['#include <map_fragment>', TINT_CHUNK.replace('cwaTint', `vec3(${tint.slice(0, 3).map((v) => (v ** 2.2).toFixed(5)).join()})`)]];
}

// Indoor pieces use the game's own light model (roomlight.js); the Veranda keeps its sunlit one plus its lamps.
// Ground: a small picture repeated over the big one, where its middle grey changes nothing (as in Starfighter).
const detailChunks = ({ repeat, mean }) => [['#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D cwaDetail;'],
  ['#include <map_fragment>', `#include <map_fragment>\n  diffuseColor.rgb *= pow(texture2D(cwaDetail, vMapUv * ${repeat.toFixed(1)}).rgb / vec3(${mean.map((v) => Math.max(v / 255, 0.02).toFixed(4))}), vec3(2.2));`]];

export function applyTextures(root, { indoor = false } = {}) {
  const farOff = /Facade|^Coruscant_/i.test(root.name);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !farOff; o.receiveShadow = !farOff;
    const m = o.material, { dds, ao, glow, def, set = {}, all } = m.userData;
    m.metalness = 0; m.roughness = 0.85;
    m.forceSinglePass = true;                  // else three draws see-through two-sided parts twice, and looks their shaders up again both times, in every frame
    if (!dds) return;
    const own = indoor && special({ dds, def, set, all });
    if (own) { own.userData = m.userData; own.name = def; o.material = own; o.castShadow = false; return; }
    if (/LightRay/i.test(dds)) {               // lamp beams on clothes and weapons: light, as strong as ray() above, on a material that follows the body
      o.material = Object.assign(new THREE.MeshBasicMaterial({ map: loadDDS(dds, { color: true }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), { userData: m.userData, name: m.name });
      o.material.color.setScalar(0.24); o.castShadow = false; return;
    }
    if (dds.startsWith('sign:')) {             // lit door sign face
      m.map = m.emissiveMap = loadSign(dds.slice(5)); m.emissive.set(0xffffff); m.emissiveIntensity = 0.9;
      if (indoor) lightMaterial(m, { lit: 1, glow: 0.4 });
      m.needsUpdate = true; return;
    }
    if (/\.swf$/i.test(dds)) {                 // animated screen
      m.map = screenTexture(dds); m.roughness = 0.3;
      o.castShadow = false;
      if (def === SCREEN_ADD || def === GLASS || def === HOLO) Object.assign(m, { transparent: true, depthWrite: false, side: THREE.FrontSide,   // see-through panels carry a face for each side
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor });
      lightMaterial(m, { lit: 1, glow: 0.25 });
      m.needsUpdate = true; return;
    }
    m.map = loadDDS(dds); if (/^\.\/assets\/(housing|worlds|sr)\//.test(dds)) m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping;       // a chunk of ground
    for (const [re, r] of ROUGH) if (re.test(dds)) { m.roughness = r; break; }
    if (CUTOUT.test(dds) || (indoor && CUT.includes(def))) { m.alphaTest = 0.5; m.alphaToCoverage = true; }
    if (ao) { m.aoMap = loadDDS(ao, { color: false }); m.aoMap.channel = 1; m.aoMapIntensity = 0.8; }
    if (glow) { m.emissiveMap = loadDDS(glow); m.emissive.set(0x9ff5f0); m.emissiveIntensity = 1.3; }
    if (indoor) {
      if (set.tint && def !== TINTED) m.color.setRGB(...set.tint.slice(0, 3).map((v) => v ** 2.2));
      const sheer = /^(coruscant|ortoplutonia)_.*(scrolling_alpha|powergrid)|^generic_finshgate/i.test(dds); if (sheer) { Object.assign(m, { transparent: true, depthWrite: false }); o.castShadow = false; }          // running arrows, lines of light and the floor of energy on the race tracks: seen as far as the picture's alpha says
      const o2 = { scroll: [set.scrollU ?? 0, set.scrollV ?? 0], gloss: GLOSS.find(([re]) => re.test(dds))?.[1] ?? 0 };
      if (set.glowPower && /_CG\.dds$/i.test(dds)) o2.glow = set.glowPower;      // "colour and glow": what shines on people and droids
      if (def === 'da7299d3' || (/^c60ee033$/.test(def) && set.glowPower)) o2.glow = set.glowPower ?? 0;      // the shaders' own default: none
      if (/^Coruscant_/.test(root.name)) o2.lit = 0.35;
      if (sheer) Object.assign(o2, /powergrid/i.test(dds) ? { lit: 0.6, glow: 0.2 } : { lit: 1, glow: 0.4 });
      if (SHINY.includes(def)) Object.assign(o2, { reflect: Math.max(0.3, set.reflect ?? 0.3), mask: true, gloss: 0.3 });
      if (def === GLASS) { Object.assign(o2, { reflect: set.reflect ?? 0.5, glass: true }); Object.assign(m, { transparent: true, depthWrite: false }); o.castShadow = false; }
      const dome = def === DOME && /^Char_Umbaran/i.test(dds); if (dome) { Object.assign(m, { transparent: true, depthWrite: false }); o2.reflect = set.reflect ?? 0.5; o.castShadow = false; }
      const { face } = m.userData, chunks = tinted(def, dds, set), { detail } = m.userData; let more = face?.overlay ? { cwaOverlay: { value: loadDDS(face.overlay) } } : undefined;
      if (detail) { chunks.push(...detailChunks(detail)); more = { cwaDetail: { value: loadDDS(detail.file, { color: false }) } }; }
      if (face) { chunks.push(faceChunk({ ...face, eyes: /_CT\.dds$/i.test(dds) && face.eyes })); if (face.overlay) chunks.push(['#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D cwaOverlay;']); }   // only these pictures mark the iris
      if (LAID.test(ao ?? '')) { (m.defines ??= {}).CWA_LAID = ''; chunks.push(['#include <map_fragment>', LAID_CHUNK], ['#include <aomap_fragment>', '']); }
      if (dome) chunks.push(['#include <opaque_fragment>', DOME_CHUNK]);
      lightMaterial(m, o2, chunks, more);
      m.needsUpdate = true; return;
    }
    if (SELF_LIT.test(dds)) { m.emissiveMap = m.map; m.emissive.set(0xffffff); m.emissiveIntensity = 0.5; }
    const k = def === 'da7299d3' || GLOW_MASK.test(dds) ? 0.45 : 0;
    const { face } = m.userData, chunks = [['#include <aomap_fragment>', AO_CHUNK], ...tinted(def, dds, set)];
    if (face) { chunks.push(faceChunk(face)); if (face.overlay) chunks.push(['#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D cwaOverlay;']); }
    if (k) chunks.push(['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       totalEmissiveRadiance += sampledDiffuseColor.rgb * sampledDiffuseColor.a * ${k.toFixed(2)};`]);
    lightMaterial(m, {}, chunks, face?.overlay ? { cwaOverlay: { value: loadDDS(face.overlay) } } : {});
    m.needsUpdate = true;
  });
}
