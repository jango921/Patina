// Long work in short pieces, so that the loading picture and the panels keep moving meanwhile.
import * as THREE from 'three';
import { Octree } from 'three/addons/math/Octree.js';

const { port1, port2 } = new MessageChannel(), waiting = [];
port1.onmessage = () => waiting.shift()?.();
const soon = (r) => { waiting.push(r); port2.postMessage(0); };
// Goes on right after the browser has shown a frame. Only making way for other tasks is not enough: Firefox then draws ten times a second.
// A hidden tab shows no frames and slows its timers, so there it goes on at once.
export const breathe = () => new Promise((r) => {
  if (document.hidden) return soon(r);
  const late = setTimeout(r, 50); requestAnimationFrame(() => { clearTimeout(late); soon(r); });
});
const PIECE = 9;                                         // ms of work at a time
export function pacer() { let from = performance.now(); return { due: () => performance.now() - from > PIECE, rest: async () => { await breathe(); from = performance.now(); } }; }

// For many at once: they go on one after another, as many in each frame as there is time for.
let line = Promise.resolve(); const shared = pacer();
export const myTurn = () => (line = line.then(async () => { await new Promise(soon); if (shared.due()) await shared.rest(); }));

// Whether a triangle touches a box. Most are settled by their own bounds; only the rest need three's exact, slow test.
const bounds = (t) => { const { a, b, c } = t; t.box = [Math.min(a.x, b.x, c.x), Math.min(a.y, b.y, c.y), Math.min(a.z, b.z, c.z), Math.max(a.x, b.x, c.x), Math.max(a.y, b.y, c.y), Math.max(a.z, b.z, c.z)]; return t; };
function touches(box, t) {
  const { min, max } = box, [x0, y0, z0, x1, y1, z1] = t.box;
  if (x0 > max.x || x1 < min.x || y0 > max.y || y1 < min.y || z0 > max.z || z1 < min.z) return false;
  if (x0 >= min.x && x1 <= max.x && y0 >= min.y && y1 <= max.y && z0 >= min.z && z1 <= max.z) return true;
  return box.intersectsTriangle(t);
}

// three's tree of the solid triangles, but its small branches are only split once something comes near them. A branch that is
// not split yet gives the same answers, just from a longer list.
const LEAF = 8, DEEPEST = 16, LATER = 400;               // the first two as in three; branches up to LATER triangles can wait
class Tree extends Octree {
  constructor(box, level = 0) { super(box); this.level = level; }
  get ripe() { return this.triangles.length > LEAF && this.level <= DEEPEST; }
  divide() {
    const { min, max } = this.box, half = max.clone().sub(min).multiplyScalar(0.5);
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) {
      const from = new THREE.Vector3(x, y, z).multiply(half).add(min), part = new Tree(new THREE.Box3(from, from.clone().add(half)), this.level + 1);
      for (let i = this.triangles.length; i--;) if (touches(part.box, this.triangles[i])) part.triangles.push(this.triangles[i]);   // backwards, as three does: the order decides which wall pushes first
      if (part.triangles.length) this.subTrees.push(part);
    }
    this.triangles = [];
  }
  ready(near) { for (const t of this.subTrees) if (t.ripe && near(t.box)) t.divide(); }
  // extra: smaller trees beside this one, for things that come and go (furniture)
  more(near, ask, list) { if (this.extra) for (const t of this.extra) if (near(t.box)) ask(t, list); return list; }
  getRayTriangles(ray, list) { this.ready((b) => ray.intersectsBox(b)); super.getRayTriangles(ray, list); return this.more((b) => ray.intersectsBox(b), (t, l) => t.getRayTriangles(ray, l), list); }
  getSphereTriangles(sphere, list) { this.ready((b) => sphere.intersectsBox(b)); super.getSphereTriangles(sphere, list); return this.more((b) => sphere.intersectsBox(b), (t, l) => t.getSphereTriangles(sphere, l), list); }
  getCapsuleTriangles(capsule, list) { this.ready((b) => capsule.intersectsBox(b)); super.getCapsuleTriangles(capsule, list); return this.more((b) => capsule.intersectsBox(b), (t, l) => t.getCapsuleTriangles(capsule, l), list); }
}
// ---- a planet ---- a square kilometre with thousands of things on it: its triangles are only gathered for the patches one comes near.
const PATCH = 32, GROUP = 4, SIGHT = 90;                 // side of a patch in metres, patches in a group each way, how far a ray looks for walls
class Patch extends Tree {
  constructor(box, from) { super(box, 2); this.from = from; }
  get ripe() { return !!this.from || super.ripe; }
  divide() {
    if (!this.from) return super.divide();
    const [lo, hi] = [this.box.min, this.box.max], from = this.from; this.from = null; let low = Infinity, high = -Infinity;
    for (const { mesh: { geometry: { index, attributes: { position } } }, matrix } of from) {
      const e = matrix.elements, n = (index ?? position).count, c = [0, 1, 2].map(() => new THREE.Vector3()), own = position.data ? null : position.array;
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) { const j = index ? index.getX(i + k) : i + k, x = own ? own[j * 3] : position.getX(j), y = own ? own[j * 3 + 1] : position.getY(j), z = own ? own[j * 3 + 2] : position.getZ(j); c[k].set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
        if (Math.max(c[0].x, c[1].x, c[2].x) < lo.x || Math.min(c[0].x, c[1].x, c[2].x) > hi.x || Math.max(c[0].z, c[1].z, c[2].z) < lo.z || Math.min(c[0].z, c[1].z, c[2].z) > hi.z) continue;
        const t = bounds(new THREE.Triangle(c[0].clone(), c[1].clone(), c[2].clone())); this.triangles.push(t); low = Math.min(low, t.box[1]); high = Math.max(high, t.box[4]);
      }
    }
    if (low < high + 1) { lo.y = low - 0.1; hi.y = high + 0.1; } if (super.ripe) super.divide();
  }
}
class Region extends Tree {
  get ripe() { return false; }
  getRayTriangles(ray, list) {
    const near = (b) => Math.hypot(Math.max(b.min.x - ray.origin.x, 0, ray.origin.x - b.max.x), Math.max(b.min.z - ray.origin.z, 0, ray.origin.z - b.max.z)) < SIGHT && ray.intersectsBox(b);
    for (const t of this.subTrees) if (near(t.box)) { if (t.ripe) t.divide(); if (t.triangles.length) { for (const x of t.triangles) if (!list.includes(x)) list.push(x); } else t.getRayTriangles(ray, list); } return list;
  }
  // Gathers the nearest patch that still waits, within so many metres. True if there was one.
  prepare({ x, z }, within) {
    let best = null, far = within; for (const g of this.subTrees) for (const t of g.subTrees) { if (!t.from) continue; const d = Math.hypot(Math.max(t.box.min.x - x, 0, x - t.box.max.x), Math.max(t.box.min.z - z, 0, z - t.box.max.z)); if (d < far) { far = d; best = t; } }
    best?.divide(); return !!best;
  }
}
// things: [{ mesh, matrix }]
export async function patchTree(things) {
  const cells = new Map(), box = new THREE.Box3(), pace = pacer();
  for (const it of things) {
    it.mesh.geometry.boundingBox ?? it.mesh.geometry.computeBoundingBox(); box.copy(it.mesh.geometry.boundingBox).applyMatrix4(it.matrix);
    for (let x = Math.floor(box.min.x / PATCH); x <= Math.floor(box.max.x / PATCH); x++) for (let z = Math.floor(box.min.z / PATCH); z <= Math.floor(box.max.z / PATCH); z++) { const k = x + ' ' + z; (cells.get(k) ?? cells.set(k, { x, z, from: [] }).get(k)).from.push(it); }
    if (pace.due()) await pace.rest();
  }
  const make = (x, z, side) => new THREE.Box3(new THREE.Vector3(x * side, -1e3, z * side), new THREE.Vector3((x + 1) * side, 2e3, (z + 1) * side)), top = new Region(new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5))), groups = new Map();
  for (const { x, z, from } of cells.values()) {
    const gx = Math.floor(x / GROUP), gz = Math.floor(z / GROUP), k = gx + ' ' + gz; let g = groups.get(k); if (!g) { groups.set(k, g = new Region(make(gx, gz, PATCH * GROUP), 1)); top.subTrees.push(g); }
    g.subTrees.push(new Patch(make(x, z, PATCH), from));
  }
  return top;
}
// Does what Octree.fromGraphNode() does, which takes up to more than a second in one go.
export async function buildOctree(group) {
  const tree = new Tree(), pace = pacer(), meshes = [];
  group.updateWorldMatrix(true, true);
  group.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const { geometry: { index, attributes: { position } }, matrixWorld } of meshes) {
    const corner = (i) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrixWorld);
    for (let i = 0, n = (index ?? position).count; i + 2 < n; i += 3) {
      tree.addTriangle(bounds(new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2))));
      if (i % 192 === 0 && pace.due()) await pace.rest();
    }
  }
  tree.calcBox();
  for (const todo = [tree]; todo.length;) {
    const t = todo.pop(); t.divide();
    for (const part of t.subTrees) if (part.ripe && part.triangles.length > LATER) todo.push(part);
    if (pace.due()) await pace.rest();
  }
  return tree;
}

// Gets shaders and pictures ready before the first frame needs them all at once. target: where the scene is drawn to, which the shaders depend on.
export async function warmUp(renderer, scene, camera, target) {
  const pictures = new Set();
  scene.traverse((o) => { for (const m of [o.material ?? []].flat()) for (const v of [...Object.values(m), ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) if (v?.isTexture) pictures.add(v); });
  const late = (ms) => new Promise((r) => setTimeout(r, ms));
  await Promise.race([Promise.all([...pictures].map((t) => t.ready)), late(5000)]);   // files still on their way
  const pace = pacer();
  for (const t of pictures) {
    if (t.version > 0 && t.image && !t.isRenderTargetTexture && !t.isVideoTexture) renderer.initTexture(t);
    if (pace.due()) await pace.rest();
  }
  // Firefox cannot build shaders in the background, so draw everything once, a few pieces at a time.
  const pieces = [];
  scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.layers.test(camera.layers)) pieces.push([o, o.layers.mask, o.frustumCulled]); });
  const seen = new Set(), key = ([o]) => [o.material].flat().map((m) => m.uuid).join() + o.geometry.uuid;
  const fresh = pieces.filter((p) => !seen.has(key(p)) && seen.add(key(p)));
  const before = renderer.getRenderTarget();
  try {
    for (const [o] of pieces) { o.layers.mask = 0; o.frustumCulled = false; }
    for (let i = 0, many = 4; i < fresh.length;) {
      const some = fresh.slice(i, i + many), from = performance.now(); i += many;
      for (const [o, mask] of some) o.layers.mask = mask;
      renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(before);
      for (const [o] of some) o.layers.mask = 0;
      many = performance.now() - from < 5 ? Math.min(many * 2, 32) : Math.max(many >> 1, 1);
      if (pace.due()) await pace.rest();
    }
  } finally { renderer.setRenderTarget(before); for (const [o, mask, culled] of pieces) { o.layers.mask = mask; o.frustumCulled = culled; } }
}
