import * as THREE from 'three';
import { LABELS } from './post.js';
import { loadDDS } from './textures.js';
import { sunDirection } from './roomlight.js';

const HAZE = new THREE.Color(0x8fb6d8);

// One shader for the whole sky: gradient, sun, the skyline strip, and cloud below the deck.
const FRAG = /* glsl */`
uniform sampler2D ring; uniform vec3 sunDir, haze; uniform float time;
varying vec3 vDir;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a*noise(p); p = p*2.03 + 17.; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float el = degrees(asin(clamp(d.y, -1., 1.))), sun = max(dot(d, sunDir), 0.);
  vec3 low = vec3(.10, .34, .74), high = vec3(.025, .10, .36);
  vec3 col = mix(low, high, smoothstep(4., 75., el));
  // thin high cloud
  vec2 cp = d.xz / max(d.y, .08);
  float c = smoothstep(.5, .85, fbm(cp * vec2(.9, 2.2) + time * .006)) * smoothstep(9., 28., el);
  col = mix(col, vec3(.95, .97, 1.), c * .5);
  // painted skyline, faded into the gradient above it
  float v = (el + 2.5) / 16.;
  if (v > 0. && v < 1.) {
    vec3 strip = texture2D(ring, vec2(atan(d.x, d.z) / 6.2831853 * 3., 1. - v)).rgb;
    col = mix(col, strip, 1. - smoothstep(.45, .85, v));
  }
  col = mix(col, haze, .28 * exp(-abs(el) * .6));
  // sea of cloud below the horizon
  if (el < 0.) {
    vec2 q = d.xz / max(-d.y, .02);
    float n = fbm(q * 1.3 + time * .01);
    vec3 sea = mix(vec3(.16, .30, .50), vec3(.86, .92, 1.), smoothstep(.3, .75, n));
    col = mix(col, mix(haze, sea, smoothstep(1., 14., -el)), smoothstep(0.8, 3., -el));
  }
  col += vec3(1., .82, .55) * (pow(sun, 6.) * .10 + pow(sun, 90.) * .35 + smoothstep(.9994, .9998, sun) * 9.);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export async function buildSky(scene, sky, renderer) {
  // The definition gives the heading the light travels; the plaza opens toward the sun.
  const head = THREE.MathUtils.degToRad(sky.sun.heading + 180), pitch = THREE.MathUtils.degToRad(sky.sun.pitch);
  const dir = new THREE.Vector3(Math.sin(head) * Math.cos(pitch), Math.sin(pitch), Math.cos(head) * Math.cos(pitch));

  const ring = loadDDS(sky.horizon);
  ring.minFilter = THREE.LinearFilter;   // avoids a mip seam where the angle wraps
  await ring.ready;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, fragmentShader: FRAG,
    uniforms: { ring: { value: ring }, sunDir: { value: dir }, haze: { value: HAZE }, time: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), mat);
  dome.frustumCulled = false; dome.renderOrder = -1;

  // The sky lights the scene and shows up in polished floors.
  const envScene = new THREE.Scene(); envScene.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02, 1, 5000).texture;
  pmrem.dispose();
  scene.add(dome);
  scene.fog = new THREE.Fog(HAZE, 75, 700);

  const sun = new THREE.DirectionalLight(0xffe2b0, 3.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const cam = sun.shadow.camera;
  cam.left = -48; cam.right = 48; cam.top = 45; cam.bottom = -35; cam.near = 1; cam.far = 260;
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
  sun.target.position.set(-16, 28, 10);
  sun.position.copy(sun.target.position).addScaledVector(dir, 130);
  scene.add(sun, sun.target);
  // Warm bounce from the sunlit stone floor.
  const bounce = new THREE.HemisphereLight(0xbfd8ff, 0xc9a37c, 1.3);
  scene.add(bounce);
  // The names over the heads are drawn in a pass of their own. Without the lights in it the renderer takes the lighting for changed, twice in every frame, and sets up every material anew.
  sun.layers.enable(LABELS.layer); bounce.layers.enable(LABELS.layer);

  // Indoors the room's own sky file sets the sun; its shadow map follows the player.
  const outTarget = sun.target.position.clone(), inward = new THREE.Vector3();
  let around = null, sunny = true, detail = 4096;                        // shadow map size; 0 = no shadows
  return {
    setShadows(size) {
      if (size === detail) return;
      detail = size; sun.castShadow = sunny && size > 0;
      if (size) { sun.shadow.normalBias = 0.04 * 4096 / size; sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    },
    setIndoor(def) {
      scene.fog.near = def ? def.fog.near : 75; scene.fog.far = def ? def.fog.far : 700;
      if (def) scene.fog.color.setRGB(...def.fog.color.map((v) => v / 255), THREE.SRGBColorSpace); else scene.fog.color.copy(HAZE);
      renderer.toneMapping = def ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = def ? 1 : 0.95;
      sunny = !def || def.sun.brightness > 0; sun.castShadow = sunny && detail > 0;
      if (def) inward.copy(sunDirection(def.sun));
      else {
        Object.assign(cam, { left: -48, right: 48, top: 45, bottom: -35, far: 260 }); cam.updateProjectionMatrix();
        sun.target.position.copy(outTarget); sun.position.copy(outTarget).addScaledVector(dir, 130); }
    },
    // Light only gets in where the room really is open, so the shadow map has to span the whole room.
    fit(box) {
      const mid = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      Object.assign(cam, { left: -r, right: r, top: r, bottom: -r, far: 2 * r + 60 }); cam.updateProjectionMatrix();
      sun.target.position.copy(mid); sun.position.copy(mid).addScaledVector(inward, r + 40);
      sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    },
    // The sky of another planet instead, for the houses; null: Coruscant again.
    setAround(other) {
      if (around && around !== other) { around.removeFromParent(); around.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
      around = other; dome.visible = !other; if (other) scene.add(other);
    },
    update(dt, camera) { mat.uniforms.time.value += dt; dome.position.copy(camera.position); around?.position.copy(camera.position); },
  };
}
