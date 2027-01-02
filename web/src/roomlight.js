// The game's own room lighting, worked out per pixel: an ambient colour map, the sun where it gets in,
// and every lamp the designers placed in the zone (14 to 121 per room). The game added light in screen
// (gamma) space, so this does too; colours then match the shipped textures.
// How a surface answers the light was read from the game's shaders (tools/read-fxo.py): SkyLight_3, DirectionalLight_3, PointLight_3 and the curve of Post_3.
import * as THREE from 'three';

const CELL = 4, PER_CELL = 16;                          // metres per grid cell, lamps kept per cell
const blankLamps = data(new Float32Array(8), 2, 1, THREE.RGBAFormat, THREE.FloatType);
const blankGrid = data(new Uint8Array(16), 4, 1, THREE.RGBAIntegerFormat, THREE.UnsignedByteType, 'RGBA8UI');
const white = data(new Uint8Array([90, 90, 90, 255]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
const greyCube = new THREE.CubeTexture();

export const LIGHT = {                                  // shared by every material
  cwaIndoor: { value: 0 }, cwaTime: { value: 0 },
  cwaAmbient: { value: white }, cwaAmbientPower: { value: 1 }, cwaFill: { value: new THREE.Vector3() },
  cwaSun: { value: new THREE.Color(0) }, cwaSunDir: { value: new THREE.Vector3(0, 1, 0) },
  cwaLamps: { value: blankLamps }, cwaGrid: { value: blankGrid },
  cwaMin: { value: new THREE.Vector3() }, cwaDim: { value: new THREE.Vector3() },
  cwaCube: { value: greyCube }, cwaFlash: { value: new THREE.Vector4(0, 0, 0, 0) }, cwaFlashInk: { value: new THREE.Vector4(0, 0, 1, 2.5) },
};
// The shooting range's muzzle light, effect MZL_HumanMale_ShootingRange: blue, 2.5 m, 0.3 s. One at a time.
// The duels' hits have their own colour, reach and length.
let fading = 0.3;
export function flash(p, ink = [0, 0, 1], far = 2.5, long = 0.3) { LIGHT.cwaFlash.value.set(p.x, p.y, p.z, 1); LIGHT.cwaFlashInk.value.set(...ink, far); fading = long; }
export function fadeFlash(dt) { const f = LIGHT.cwaFlash.value; f.w = Math.max(0, f.w - dt / fading); }

function data(array, w, h, format, type, internal) {
  const t = new THREE.DataTexture(array, w, h, format, type);
  if (internal) t.internalFormat = internal;
  t.needsUpdate = true;
  return t;
}

const PARS = /* glsl */`
uniform float cwaIndoor, cwaAmbientPower, cwaTime;
uniform sampler2D cwaAmbient, cwaLamps; uniform highp usampler2D cwaGrid;
uniform samplerCube cwaCube;
uniform vec4 cwaFlash, cwaFlashInk;
uniform vec3 cwaFill, cwaSun, cwaSunDir, cwaMin, cwaDim;
uniform vec4 cwaMat;     // glow strength, reflection, gloss, own glow without a mask
varying vec3 vCwaPos;
vec3 cwaShine = vec3(0.);
// The game's soft shading: the normal leans away from the eye, and the light falls off along a curve, 0 to 1.
vec3 cwaBent(vec3 N, vec3 V) { return normalize(N - .5 * dot(N, V) * V); }
float cwaWrap(float s) { s = clamp(s, 0., 1.); return .5 * s * (1. + s * (4. - 3. * s)); }
// The curve of its last pass, which keeps bright things from burning out: about straight up to .8, white at 1.5.
vec3 cwaCurve(vec3 c) { vec3 t = exp2(-min(c * 1.125, 1.5)); return clamp(((5.1019 * t - 11.102) * t + 5.9374) * t + .063146, 0., 1.); }
vec3 cwaLampLight(vec3 N, vec3 V, float gloss) {
  vec3 sum = vec3(0.), B = cwaBent(N, V);
  ivec3 dim = ivec3(cwaDim), c = ivec3(floor((vCwaPos - cwaMin) / ${CELL.toFixed(1)}));
  if (any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, dim))) return sum;
  int cell = c.x + dim.x * (c.z + dim.z * c.y), wide = textureSize(cwaGrid, 0).x;
  for (int k = 0; k < ${PER_CELL / 4}; k++) {
    int at = cell * ${PER_CELL / 4} + k;
    uvec4 ids = texelFetch(cwaGrid, ivec2(at % wide, at / wide), 0);
    for (int j = 0; j < 4; j++) {
      if (ids[j] == 0u) return sum;
      int i = int(ids[j]) - 1;
      vec4 a = texelFetch(cwaLamps, ivec2(0, i), 0), b = texelFetch(cwaLamps, ivec2(1, i), 0);
      vec3 to = a.xyz - vCwaPos; float d = length(to); to /= max(d, .001);
      float x = d / a.w, near = clamp(1. - x * x, 0., 1.), fall = near * near, back = max(-dot(V, to), 0.), s = dot(B, to);
      sum += b.rgb * (.625 * 2. * cwaWrap(s) * fall + (.5 + .5 * s) * back * back * near);      // the second part: light from behind, along the edge
      if (gloss > 0.) cwaShine += b.rgb * fall * gloss * pow(max(dot(N, normalize(to + V)), 0.), 60.);
    }
  }
  return sum;
}
vec3 cwaToGamma(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }`;

const MAIN = /* glsl */`
{
  vec3 N = inverseTransformDirection(normal, viewMatrix), V = normalize(cameraPosition - vCwaPos);
  vec3 lamps = cwaLampLight(N, V, cwaIndoor > .5 ? cwaMat.z : 0.);
  if (cwaFlash.w > 0.) { vec3 to = cwaFlash.xyz - vCwaPos; float x = length(to) / cwaFlashInk.w; lamps += cwaFlashInk.rgb * cwaFlash.w * clamp(1. - x * x, 0., 1.) * max(dot(N, normalize(to)), 0.); }
  if (cwaIndoor > .5) {
    float sunlit = cwaWrap(dot(cwaBent(N, V), cwaSunDir));
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if (receiveShadow && sunlit > 0.) sunlit *= getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize,
        directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
    #endif
    vec2 dir = vec2(atan(-N.x, -N.z) / 6.2831853, .5 - asin(clamp(N.y, -1., 1.)) / 3.1415927);
    vec3 base = cwaToGamma(diffuseColor.rgb);
    #if defined(USE_AOMAP) && !defined(CWA_LAID)
      { vec4 shade = texture2D(aoMap, vAoMapUv); base = mix(base, shade.rgb, shade.a); }     // painted over the colour: it darkens under every light
    #endif
    vec3 ambient = textureLod(cwaAmbient, dir, 0.).rgb * cwaAmbientPower + cwaFill, direct = cwaSun * sunlit + lamps, L = ambient + direct;
    // Under the sky's light middle tones are darker than the picture, and lighter towards the edges.
    float edge = (1. - abs(dot(N, V))) * clamp(1. - normal.y, 0., 1.);
    vec3 deep = base * base + (.25 + .5 * edge) * 2. * base * (1. - base);
    float mask = 0.;
    #ifdef USE_MAP
      mask = sampledDiffuseColor.a * min(cwaMat.x, 1.);
    #endif
    mask = max(mask, cwaMat.w);
    vec3 col = deep * (ambient + mask) + base * direct + cwaShine;
    if (cwaMat.y > 0.) {                               // the game's reflection cube
      float rim = pow(1. - max(dot(N, V), 0.), 2.);
      float amount = cwaMat.y * (.25 + .75 * rim);
      #ifdef CWA_REFLECT_MASK
        amount *= sampledDiffuseColor.a;
      #endif
      col += textureCube(cwaCube, reflect(-V, N)).rgb * .5 * amount * (.35 + L);
      #ifdef CWA_GLASS
        diffuseColor.a = min(1., diffuseColor.a + rim * .35);
      #endif
    }
    col = cwaCurve(col);
    reflectedLight.directDiffuse = reflectedLight.directSpecular = reflectedLight.indirectDiffuse = reflectedLight.indirectSpecular = vec3(0.);
    totalEmissiveRadiance = pow(max(col, 0.), vec3(2.2)) * (1. + mask * min(cwaMat.x, 4.) * .12);   // above 1 blooms
  } else reflectedLight.directDiffuse += diffuseColor.rgb * pow(lamps, vec3(2.2)) * .8;
}`;

// Adds the room lighting to a standard material. o: { glow, reflect, gloss, lit, mask, glass, scroll }
export function lightMaterial(m, o = {}, chunks = [], more = {}) {
  const own = { cwaMat: { value: new THREE.Vector4(o.glow ?? 0, o.reflect ?? 0, o.gloss ?? 0, o.lit ?? 0) } };
  if (o.mask) (m.defines ??= {}).CWA_REFLECT_MASK = '';
  if (o.glass) (m.defines ??= {}).CWA_GLASS = '';
  const [su, sv] = o.scroll ?? [0, 0];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIGHT, own, more);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCwaPos; uniform float cwaTime;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vCwaPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
      #elif defined(USE_BATCHING)
        vCwaPos = (modelMatrix * batchingMatrix * vec4(transformed, 1.)).xyz;
      #else
        vCwaPos = (modelMatrix * vec4(transformed, 1.)).xyz;
      #endif`);
    if (su || sv) s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv += fract(vec2(${su.toFixed(4)}, ${sv.toFixed(4)}) * cwaTime);
      #endif`);
    let f = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PARS}`);
    for (const [from, to] of chunks) f = f.replace(from, to);
    s.fragmentShader = f.replace('#include <aomap_fragment>', (chunks.find(([k]) => /aomap/.test(k))?.[1] ?? '#include <aomap_fragment>') + MAIN);
  };
  m.customProgramCacheKey = () => ['cwa', su, sv, chunks.map((c) => c[1])].join();
}

// ---- original light files ----
const loaded = new Map();
const bytes = async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer());
const once = (key, make) => loaded.get(key) ?? (loaded.set(key, make()), loaded.get(key));

const ambientMap = (file) => once(file, async () => {   // small uncompressed .tga: heading across, height down
  const b = await bytes('/packs/tga/' + file), w = b[12] | b[13] << 8, h = b[14] | b[15] << 8, bpp = b[16] >> 3, top = b[17] & 32;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 18 + b[0] + ((top ? y : h - 1 - y) * w + x) * bpp, o = (y * w + x) * 4;
    out.set([b[i + 2], b[i + 1], b[i], 255], o);
  }
  const t = data(out, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
});

const reflectionCube = () => once('cube', async () => {  // 24-bit .dds with six faces
  const b = await bytes('/packs/dds/reflection_outdoordefault.dds'), size = b[16] | b[17] << 8, face = (b.length - 128) / 6;
  const faces = Array.from({ length: 6 }, (_, k) => {
    const px = new Uint8Array(size * size * 4);
    for (let i = 0, at = 128 + Math.floor(face) * k; i < size * size; i++, at += 3) px.set([b[at + 2], b[at + 1], b[at], 255], i * 4);
    return data(px, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  });
  const t = new THREE.CubeTexture(faces);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
});

// Direction towards the sun for a heading/pitch in a sky file.
export function sunDirection({ heading, pitch }) {
  const h = THREE.MathUtils.degToRad(heading + 180), p = THREE.MathUtils.degToRad(pitch);
  return new THREE.Vector3(Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p));
}

function setLamps(lamps) {
  LIGHT.cwaLamps.value !== blankLamps && LIGHT.cwaLamps.value.dispose();
  LIGHT.cwaGrid.value !== blankGrid && LIGHT.cwaGrid.value.dispose();
  LIGHT.cwaLamps.value = blankLamps; LIGHT.cwaGrid.value = blankGrid; LIGHT.cwaDim.value.set(0, 0, 0);
  if (!lamps.length) return;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const l of lamps) for (const s of [-1, 1]) box.expandByPoint(v.fromArray(l.position).addScalar(s * l.range));
  const dim = box.getSize(new THREE.Vector3()).divideScalar(CELL).ceil();
  const cells = dim.x * dim.y * dim.z, wide = 1024, texels = cells * PER_CELL / 4;
  const table = new Float32Array(lamps.length * 8);
  lamps.forEach((l, i) => table.set([...l.position, l.range, ...l.color.map((c) => c / 255 * l.power), 0], i * 8));
  const grid = new Uint8Array(wide * Math.ceil(texels / wide) * 4), mid = new THREE.Vector3();
  let dropped = 0;
  for (let y = 0, c = 0; y < dim.y; y++) for (let z = 0; z < dim.z; z++) for (let x = 0; x < dim.x; x++, c++) {
    mid.set(x + .5, y + .5, z + .5).multiplyScalar(CELL).add(box.min);
    const near = [];
    lamps.forEach((l, i) => {
      const gap = Math.hypot(...['x', 'y', 'z'].map((a, k) => Math.max(0, Math.abs(l.position[k] - mid[a]) - CELL / 2)));
      if (gap < l.range) near.push([l.power * (1 - gap / l.range), i + 1]);
    });
    near.sort((a, b) => b[0] - a[0]); dropped += Math.max(0, near.length - PER_CELL);
    near.slice(0, PER_CELL).forEach(([, id], k) => { grid[c * PER_CELL + k] = id; });
  }
  if (dropped) console.debug('lamps beyond the per-cell limit:', dropped);
  LIGHT.cwaLamps.value = data(table, 2, lamps.length, THREE.RGBAFormat, THREE.FloatType);
  LIGHT.cwaGrid.value = data(grid, wide, grid.length / wide / 4, THREE.RGBAIntegerFormat, THREE.UnsignedByteType, 'RGBA8UI');
  LIGHT.cwaMin.value.copy(box.min); LIGHT.cwaDim.value.copy(dim);
}

// Switch to a room's lighting; without a sky, only the lamps are added (Veranda).
export async function setRoomLight({ sky = null, lamps = [] } = {}) {
  LIGHT.cwaCube.value = await reflectionCube();
  LIGHT.cwaIndoor.value = sky ? 1 : 0;
  setLamps(lamps);
  if (!sky) return;
  LIGHT.cwaAmbient.value = await ambientMap(sky.ambient.file); LIGHT.cwaAmbientPower.value = sky.ambient.brightness;
  // Not from the game: light off the sunlit middle of the saber chamber, whose own ambient leaves the floor black.
  if (sky.name === 'sky_LightSaber_Chamber') LIGHT.cwaFill.value.set(.34, .29, .24); else LIGHT.cwaFill.value.set(0, 0, 0);
  LIGHT.cwaSun.value.setRGB(...sky.sun.color.map((c) => c / 255 * sky.sun.brightness), THREE.LinearSRGBColorSpace);
  LIGHT.cwaSunDir.value.copy(sunDirection(sky.sun));
}
