// The probe droid that flies over a unit on patrol: a blue hologram of the game's own model, rendered once to a picture.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
let made = null;
export const probePicture = () => (made ??= make().catch((e) => { console.warn('no probe droid', e); made = null; return null; }));
async function make() {
  const { scene: droid, animations } = await new GLTFLoader().loadAsync('./assets/glb/td/Char_ProbeDroid_TD.glb'), W = 380, H = 580;
  const clip = animations.find((a) => /idle|stand/i.test(a.name)) ?? animations[0]; if (clip) { const mix = new THREE.AnimationMixer(droid); mix.clipAction(clip).play(); mix.update(0.1); }
  const glow = new THREE.ShaderMaterial({ vertexShader: '#include <common>\n#include <uv_pars_vertex>\n#include <skinning_pars_vertex>\nvarying vec3 n; varying vec2 u; void main() {\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <skinning_vertex>\nu = uv; n = normalize(normalMatrix * objectNormal); gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec3 n; varying vec2 u; void main() { float rim = 1. - abs(normalize(n).z), l = dot(texture2D(map, u).rgb, vec3(.34)), s = max(0., dot(normalize(n), normalize(vec3(-.4, .8, .6)))); gl_FragColor = vec4(mix(vec3(.09, .3, .42), vec3(.55, .88, 1.), clamp(l * 1.1 + s * .35 + rim * rim * .6 - .12, 0., 1.)), .92); }', uniforms: { map: { value: null } } });
  droid.traverse((o) => { if (o.isMesh) { const m = glow.clone(); m.uniforms.map.value = (Array.isArray(o.material) ? o.material[0] : o.material).map; o.material = m; o.frustumCulled = false; } });
  const scene = new THREE.Scene(); scene.add(droid); droid.rotation.y = 0.35; droid.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3(); droid.traverse((o) => { if (!o.isMesh) return; o.skeleton?.update(); const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) box.expandByPoint(o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); });
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), h = Math.max(s.y / 2, (s.x / 2) * (H / W)) * 1.03, cam = new THREE.OrthographicCamera(-h * W / H, h * W / H, h, -h, 0.01, 100); cam.position.set(c.x, c.y, c.z + 50); cam.lookAt(c);
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H, false); r.setClearAlpha(0); r.render(scene, cam);
  const url = canvas.toDataURL('image/png'); droid.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); r.dispose(); r.forceContextLoss(); return url;
}
