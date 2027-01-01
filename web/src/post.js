import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Names and symbols over the heads keep their exact colours: they are drawn after tone mapping, on a layer of their own,
// and compare themselves with the depth of the finished picture so that walls still hide them.
export const LABELS = { layer: 1, depth: { value: null }, on: { value: 0 }, size: { value: new THREE.Vector2(1, 1) } };
export function asLabel(sprite) {
  sprite.layers.set(LABELS.layer);
  sprite.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cwaDepth: LABELS.depth, cwaDepthOn: LABELS.on, cwaSize: LABELS.size });
    s.fragmentShader = 'uniform sampler2D cwaDepth; uniform float cwaDepthOn; uniform vec2 cwaSize;\n' + s.fragmentShader.replace('void main() {',
      'void main() {\n  if (cwaDepthOn > .5 && texture2D(cwaDepth, gl_FragCoord.xy / cwaSize).r < gl_FragCoord.z - 1e-6) discard;');
  };
  return sprite;
}
export function drawLabels(renderer, scene, camera) {
  const { background, matrixWorldAutoUpdate } = scene, layers = camera.layers.mask, clear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
  renderer.getDrawingBufferSize(LABELS.size.value); LABELS.on.value = 1;
  scene.background = null; scene.matrixWorldAutoUpdate = false; camera.layers.set(LABELS.layer); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(scene, camera);
  scene.background = background; scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate; camera.layers.mask = layers; renderer.autoClear = clear; renderer.shadowMap.autoUpdate = shadows; LABELS.on.value = 0;
}

// HDR target with MSAA, a restrained bloom for lamps and signs, then tone mapping.
export function createPost(renderer, scene, camera, samples = 4) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer,
    new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples }));
  for (const t of [composer.renderTarget1, composer.renderTarget2]) t.depthTexture = new THREE.DepthTexture(size.x, size.y);
  const first = new RenderPass(scene, camera), go = first.render.bind(first);
  first.render = (r, write, read, ...more) => { LABELS.depth.value = read.depthTexture; go(r, write, read, ...more); };
  composer.addPass(first);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.5, 1.0);
  composer.addPass(bloom);
  composer.setBloom = (strength) => { bloom.strength = strength; };
  composer.addPass(new OutputPass());
  return composer;
}
