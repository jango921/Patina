// Draws all other players at once (others.js). Drawn one by one, a hundred of them are more than a thousand draw calls, which browsers are slow at.
// Here their bodies, clothes and weapons lie in one large mesh, their bones in one table and their pictures in one stack: one call for all, one more for
// their shadows, one for all lightsaber blades and one for all names. Each vertex knows whose it is. The look is that of the ordinary materials (textures.js).
import * as THREE from 'three';
import { AO_CHUNK, loadDDS } from './textures.js';
import { lightMaterial } from './roomlight.js';
import { LABELS } from './post.js';

const ENTRIES = 160;                                       // bones one person may use; a bone counts again for every other rest position the parts have for it
const TINTED = '0ada8d49', SHINES = 'da7299d3';            // shader families, as in textures.js

// ---- the big mesh ---- places for persons are given out of growing buffers
const LAYOUT = { position: [3, Float32Array], normal: [4, Int8Array, true], uv: [2, Float32Array], boneOf: [4, Uint8Array], boneBy: [4, Uint8Array, true], who: [4, Float32Array] };
class Pile {
  constructor(material, depth) {
    this.uses = new WeakMap(); this.room = { v: 0, i: 0 }; this.gaps = { v: [], i: [] };
    const m = this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); m.frustumCulled = false; m.matrixAutoUpdate = false;
    // Told to three.js as a BatchedMesh: it then draws the listed pieces with one call. Where a vertex goes is worked out in SKIN instead of by its own code.
    Object.assign(m, { isBatchedMesh: true, _matricesTexture: null, _multiDrawStarts: new Int32Array(256), _multiDrawCounts: new Int32Array(256), _multiDrawCount: 0 });
    this.dark = { starts: new Int32Array(256), counts: new Int32Array(256), n: 0 };
    if (depth) {
      m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depth;
      const swap = () => { const { dark } = this, { _multiDrawStarts: s, _multiDrawCounts: c, _multiDrawCount: n } = m; m._multiDrawStarts = dark.starts; m._multiDrawCounts = dark.counts; m._multiDrawCount = dark.n; Object.assign(dark, { starts: s, counts: c, n }); };
      m.onBeforeShadow = m.onAfterShadow = swap;
    }
    this.grow(40000, 90000);
  }
  grow(v, i) {
    const old = this.mesh.geometry, g = new THREE.BufferGeometry();
    for (const [name, [size, Type, norm = false]] of Object.entries(LAYOUT)) { const a = new Type(v * size); if (this.room.v) a.set(old.attributes[name].array); g.setAttribute(name, new THREE.BufferAttribute(a, size, norm).setUsage(THREE.DynamicDrawUsage)); }
    const index = new Uint32Array(i); if (this.room.i) index.set(old.index.array); g.setIndex(new THREE.BufferAttribute(index, 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere();
    this.free('v', this.room.v, v - this.room.v); this.free('i', this.room.i, i - this.room.i);
    this.room = { v, i }; this.mesh.geometry = g; old.dispose();
  }
  free(kind, at, n) {
    if (!n) return; const l = this.gaps[kind]; l.push([at, n]); l.sort((a, b) => a[0] - b[0]);
    for (let k = l.length - 1; k > 0; k--) if (l[k - 1][0] + l[k - 1][1] === l[k][0]) { l[k - 1][1] += l[k][1]; l.splice(k, 1); }
  }
  take(kind, n) { const l = this.gaps[kind], k = l.findIndex((g) => g[1] >= n); if (k < 0) return -1; const at = l[k][0]; l[k][0] += n; if (!(l[k][1] -= n)) l.splice(k, 1); return at; }
  // The vertices a part really uses: pieces of one body share the buffers of the whole.
  used(g) {
    let u = this.uses.get(g); if (u) return u;
    const n = g.attributes.position.count, ix = g.index, m = ix ? ix.count : n, to = new Int32Array(n).fill(-1), from = [], index = new Uint32Array(m);
    for (let k = 0; k < m; k++) { const v = ix ? ix.getX(k) : k; if (to[v] < 0) { to[v] = from.length; from.push(v); } index[k] = to[v]; }
    this.uses.set(g, u = { from, index }); return u;
  }
  // parts: [{ geometry, bones: number of the table's entry for each of its bones, who: [picture, ...] }]
  add(slot, parts) {
    let nv = 0, ni = 0; for (const { geometry: g } of parts) { const u = this.used(g); nv += u.from.length; ni += u.index.length; }
    if (!nv) return null;
    let v = this.take('v', nv), i = this.take('i', ni);
    if (v < 0 || i < 0) { if (v >= 0) this.free('v', v, nv); if (i >= 0) this.free('i', i, ni); this.grow(Math.ceil(this.room.v * 1.5) + nv, Math.ceil(this.room.i * 1.5) + ni); v = this.take('v', nv); i = this.take('i', ni); }
    const { attributes: to, index } = this.mesh.geometry; let at = v, pos = i;
    for (const { geometry, bones, who } of parts) {
      const { attributes: a } = geometry, u = this.used(geometry), n = u.from.length, J = a.skinIndex, W = a.skinWeight;
      for (let i = 0; i < n; i++) {
        const q = at + i, q4 = q * 4, k = u.from[i];
        to.position.array[q * 3] = a.position.getX(k); to.position.array[q * 3 + 1] = a.position.getY(k); to.position.array[q * 3 + 2] = a.position.getZ(k);
        if (a.normal) { to.normal.array[q4] = a.normal.getX(k) * 127; to.normal.array[q4 + 1] = a.normal.getY(k) * 127; to.normal.array[q4 + 2] = a.normal.getZ(k) * 127; }
        if (a.uv) { to.uv.array[q * 2] = a.uv.getX(k); to.uv.array[q * 2 + 1] = a.uv.getY(k); }
        if (J) {
          const w = [W.getX(k), W.getY(k), W.getZ(k), W.getW(k)], sum = w[0] + w[1] + w[2] + w[3] || 1, j = [J.getX(k), J.getY(k), J.getZ(k), J.getW(k)]; let left = 255, most = 0;
          for (let e = 0; e < 4; e++) { const b = Math.round(w[e] / sum * 255); to.boneOf.array[q4 + e] = bones[j[e]] ?? 0; to.boneBy.array[q4 + e] = b; left -= b; if (w[e] > w[most]) most = e; }
          to.boneBy.array[q4 + most] += left;
        } else { to.boneOf.array.set([bones[0], 0, 0, 0], q4); to.boneBy.array.set([255, 0, 0, 0], q4); }
        to.who.array[q4] = slot; to.who.array[q4 + 1] = who[0]; to.who.array[q4 + 2] = who[1] ?? 0; to.who.array[q4 + 3] = who[2] ?? 0;
      }
      for (let k = 0; k < u.index.length; k++) index.array[pos + k] = at + u.index[k];
      at += n; pos += u.index.length;
    }
    for (const name in LAYOUT) { const b = to[name]; b.addUpdateRange(v * b.itemSize, nv * b.itemSize); b.needsUpdate = true; }
    index.addUpdateRange(i, ni); index.needsUpdate = true;
    return { v, nv, i, ni };
  }
  remove(p) { if (p) { this.free('v', p.v, p.nv); this.free('i', p.i, p.ni); } }
  clear() { this.mesh._multiDrawCount = this.dark.n = 0; }
  show(p, dark) {
    if (!p) return; const m = this.mesh, k = m._multiDrawCount++; m._multiDrawStarts[k] = p.i * 4; m._multiDrawCounts[k] = p.ni;
    if (dark) { const d = this.dark; d.starts[d.n] = p.i * 4; d.counts[d.n++] = p.ni; }
  }
}

// A row of the table for each person: first where he stands, then each of his bones as seen from there; three texels each.
const SKIN = `attribute vec4 boneOf, boneBy, who; uniform highp sampler2D cwaBones;
mat4 cwaEntry(int e, int y) { vec4 a = texelFetch(cwaBones, ivec2(e * 3, y), 0), b = texelFetch(cwaBones, ivec2(e * 3 + 1, y), 0), c = texelFetch(cwaBones, ivec2(e * 3 + 2, y), 0);
  return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
mat4 cwaBody() { int y = int(who.x); ivec4 e = ivec4(boneOf); mat4 m = cwaEntry(e.x, y) * boneBy.x;
  if (boneBy.y > 0.) m += cwaEntry(e.y, y) * boneBy.y; if (boneBy.z > 0.) m += cwaEntry(e.z, y) * boneBy.z; if (boneBy.w > 0.) m += cwaEntry(e.w, y) * boneBy.w;
  return cwaEntry(0, y) * m; }`;
const skinned = (s) => s.replace('#include <batching_pars_vertex>', SKIN).replace('#include <batching_vertex>', 'mat4 batchingMatrix = cwaBody();');

// ---- the stacks of pictures ---- Each picture is painted once with everything the person's material does to it: tint, eyes, markings. Its alpha: how much it shines by itself.
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), easel = new THREE.Scene(); quad.frustumCulled = false; easel.add(quad);
const paint = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { map: { value: null }, mark: { value: null }, tint: { value: new THREE.Vector3() }, marked: { value: 0 }, shine: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `uniform sampler2D map, mark; uniform vec3 tint; uniform float marked, shine; varying vec2 vUv;
    void main() { vec4 c = texture2D(map, vUv); vec3 col = mix(c.rgb, c.rgb * tint, c.a); if (marked > .5) { vec4 m = texture2D(mark, vUv); col = mix(col, m.rgb, m.a); } gl_FragColor = vec4(col, shine * c.a); }` });
class Stack {
  constructor(renderer, w, h, uniform, first) { Object.assign(this, { renderer, w, h, uniform, have: new Map(), spare: [], size: 0 }); this.grow(first); }
  grow(n) {
    const old = this.target, t = this.target = new THREE.WebGLArrayRenderTarget(this.w, this.h, n, { depthBuffer: false });
    Object.assign(t.texture, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
    for (let k = this.size; k < n; k++) this.spare.push(k); this.size = n; this.uniform.value = t.texture;
    if (old) { old.dispose(); for (const x of this.have.values()) this.paint(x); }
  }
  // Gives the picture's place in the stack. One nobody wears any more keeps its place until it is needed.
  take(key, recipe) {
    let x = this.have.get(key); if (x) { x.n++; return x; }
    if (!this.spare.length) { const [k, idle] = [...this.have].find(([, q]) => !q.n) ?? []; if (idle) { this.have.delete(k); this.spare.push(idle.at); } else this.grow(this.size * 2); }
    this.have.set(key, x = { at: this.spare.pop(), n: 1, recipe }); this.paint(x); return x;
  }
  paint({ at, recipe: { map, mark, tint, shine } }) {
    const r = this.renderer, u = paint.uniforms, before = [r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel()], { autoClear } = r; r.autoClear = false;
    u.map.value = map; u.mark.value = mark ?? map; u.marked.value = +!!mark; u.tint.value.set(...tint ?? [1, 1, 1]); u.shine.value = shine; quad.material = paint;
    r.setRenderTarget(this.target, at); r.render(easel, flat); r.setRenderTarget(...before); r.autoClear = autoClear; this.fresh = true;
  }
  // The smaller sizes, for the whole stack at once. three.js makes them for flat pictures only.
  finish() {
    if (!this.fresh) return; this.fresh = false;
    const { renderer: r } = this, gl = r.getContext(); r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(this.target.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture();
  }
}

// ---- blades ---- the glow and the core of looks.js in one material. who: whose, kind (0 core, 1 narrow, 2 wide), colour packed into two numbers
const BLADE = (uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms,
  vertexShader: `${SKIN}\nvarying vec3 vN, vV; flat varying vec4 vC;
    void main() { mat4 m = cwaBody(); vec4 p = modelViewMatrix * m * vec4(position, 1.); vN = normalMatrix * mat3(m) * normal; vV = -p.xyz; vC = vec4(floor(who.z / 4096.) / 1024., mod(who.z, 4096.) / 1024., who.w / 1024., who.y); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec3 vN, vV; flat varying vec4 vC;
    void main() { vec3 n = vN / max(length(vN), 1e-6), v = vV / max(length(vV), 1e-6); float d = clamp(abs(dot(n, v)), 1e-3, 1.);
      if (vC.w < .5) gl_FragColor = vec4(vC.rgb, 1.); else if (vC.w < 1.5) { float a = pow(d, .8); gl_FragColor = vec4(vC.rgb * a * 1.15, a * .95); } else { float a = pow(d, 2.2); gl_FragColor = vec4(vC.rgb * a * .75, a * .6); }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const packed = (c) => { const q = (v) => Math.min(4095, Math.max(0, Math.round(v * 1024))); return [q(c.r) * 4096 + q(c.g), q(c.b)]; };

// ---- names ---- one picture with a place for each, one call for all
const COLS = 4, ROWS = 42, WIDE = 512, HIGH = 48;
class Names {
  constructor(renderer) {
    this.renderer = renderer; this.spare = Array.from({ length: COLS * ROWS }, (_, k) => COLS * ROWS - 1 - k);
    const map = this.map = new THREE.DataTexture(new Uint8Array(COLS * WIDE * 2048 * 4), COLS * WIDE, 2048); Object.assign(map, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
    const g = new THREE.InstancedBufferGeometry(), at = this.at = new THREE.InstancedBufferAttribute(new Float32Array(COLS * ROWS * 4), 4), part = this.part = new THREE.InstancedBufferAttribute(new Float32Array(COLS * ROWS * 3), 3);
    for (const a of [at, part]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', at); g.setAttribute('part', part); g.boundingSphere = new THREE.Sphere(); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: map }, cwaDepth: LABELS.depth, cwaDepthOn: LABELS.on, cwaSize: LABELS.size },
      vertexShader: `attribute vec4 at; attribute vec3 part; varying vec2 vUv; void main() { vUv = part.xy + vec2(position.x + .5, .5 - position.y) * vec2(part.z, ${(HIGH / 2048).toFixed(8)}); vec4 p = viewMatrix * vec4(at.xyz, 1.); p.xy += position.xy * vec2(at.w, 1.) * ${LINE_HEIGHT}; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map, cwaDepth; uniform float cwaDepthOn; uniform vec2 cwaSize; varying vec2 vUv;
        void main() { if (cwaDepthOn > .5 && texture2D(cwaDepth, gl_FragCoord.xy / cwaSize).r < gl_FragCoord.z - 1e-6) discard; gl_FragColor = texture2D(map, vUv);
        #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.layers.set(LABELS.layer);
  }
  // sprite: a name as people.js makes them
  add(sprite) {
    const from = sprite.material.map.image, k = this.spare.pop(), wide = Math.min(WIDE, Math.ceil(from.width * HIGH / from.height)), c = document.createElement('canvas'); c.width = WIDE; c.height = HIGH;
    if (k === undefined) return null;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, wide, HIGH);
    const x = (k % COLS) * WIDE, y = Math.floor(k / COLS) * HIGH, { data } = g.getImageData(0, 0, WIDE, HIGH), all = this.map.image.data;
    for (let r = 0; r < HIGH; r++) all.set(data.subarray(r * WIDE * 4, (r + 1) * WIDE * 4), ((y + r) * COLS * WIDE + x) * 4);           // kept, in case the graphics card forgets
    const t = new THREE.DataTexture(new Uint8Array(data.buffer), WIDE, HIGH); if (this.mesh.userData.used) this.renderer.copyTextureToTexture(new THREE.Vector2(x, y), t, this.map); else this.map.needsUpdate = true; this.mesh.userData.used = true;
    return { k, part: [x / (COLS * WIDE), y / 2048, wide / (COLS * WIDE)], aspect: wide / HIGH };
  }
  remove(n) { if (n) this.spare.push(n.k); }
  clear() { this.n = 0; }
  show(n, x, y, z) { if (n) { this.at.array.set([x, y, z, n.aspect], this.n * 4); this.part.array.set(n.part, this.n++ * 3); } }
  done() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of [this.at, this.part]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}
const LINE_HEIGHT = '0.196';                               // LINE in people.js

export class Troupe {
  constructor(renderer, scene) {
    this.bones = { value: null }; this.small = { value: null }; this.big = { value: null }; this.slots = [];
    const pictures = { cwaBones: this.bones, cwaSmall: this.small, cwaBig: this.big };
    const body = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85 }); body.forceSinglePass = true;
    lightMaterial(body, {}, [['#include <map_pars_fragment>', 'uniform mediump sampler2DArray cwaSmall, cwaBig; varying vec2 vPic; flat varying float vLayer;'],
      ['#include <map_fragment>', 'vec4 cwaPic = vLayer > 1023.5 ? texture(cwaSmall, vec3(vPic, vLayer - 1024.)) : texture(cwaBig, vec3(vPic, vLayer)); diffuseColor.rgb = cwaPic.rgb;'],
      ['#include <aomap_fragment>', AO_CHUNK],              // as for the player himself (textures.js): with it he is lit by the sky, also indoors, not by the room's lamps
      ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += cwaPic.rgb * cwaPic.a;']], pictures);
    const own = body.onBeforeCompile; body.onBeforeCompile = (s) => { own(s); s.vertexShader = skinned(s.vertexShader).replace('#include <common>', '#include <common>\nvarying vec2 vPic; flat varying float vLayer;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvPic = uv; vLayer = who.y;'); };
    const key = body.customProgramCacheKey; body.customProgramCacheKey = () => 'troupe' + key();
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => { s.uniforms.cwaBones = this.bones; s.vertexShader = skinned(s.vertexShader); }; depth.customProgramCacheKey = () => 'troupe';
    this.body = new Pile(body, depth); this.blades = new Pile(BLADE({ cwaBones: this.bones })); this.names = new Names(renderer); this.blades.mesh.renderOrder = 2;
    this.stacks = [new Stack(renderer, 256, 512, this.big, 32), new Stack(renderer, 128, 128, this.small, 64)]; this.table(32);
    scene.add(this.body.mesh, this.blades.mesh, this.names.mesh);
  }
  table(rows) {
    const old = this.bones.value, a = new Float32Array(ENTRIES * 3 * 4 * rows); if (old) { a.set(old.image.data); old.dispose(); }
    const t = this.bones.value = new THREE.DataTexture(a, ENTRIES * 3, rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.rows = rows;
  }
  // What a person wears and holds: skinned meshes on his bones, and objects in his hands. Gives his place in all this. What cannot be drawn together (sparks, light beams)
  // stays in `rest`, to be drawn as usual. ready: resolves when his pictures are there.
  async add(meshes, arms) {
    const parts = [], blades = [], rest = [], entries = [], of = new Map(), wanted = [];
    const entry = (bone, inverse) => { const id = `${bone.id} ${inverse ? inverse.elements.map((v) => v.toFixed(4)).join() : ''}`; if (!of.has(id)) { of.set(id, entries.length + 1); entries.push([bone, inverse?.elements ?? null]); } return of.get(id); };
    const bonesOf = (m) => (m.isSkinnedMesh ? m.skeleton.bones.map((b, k) => entry(b, m.bindMatrixInverse.equals(ONE) && m.bindMatrix.equals(ONE) ? m.skeleton.boneInverses[k] : m.skeleton.boneInverses[k].clone().multiply(m.bindMatrix))) : [entry(m, null)]);
    const sort = (m) => {
      const { material: mat, geometry } = m, { dds, def, set = {}, face, blade } = mat.userData;
      if (blade) { blades.push({ geometry, bones: bonesOf(m), who: [blade.kind, ...packed(blade.color)], order: -blade.kind }); m.visible = false; return; }
      if (!mat.isMeshStandardMaterial || !dds || !mat.map) { rest.push(m); return; }
      const tint = def === TINTED && set.tint && /_CT\.dds$/i.test(dds) ? set.tint.slice(0, 3).map((v) => v ** 2.2) : face?.eyes ? face.eyes.map((v) => v ** 2.2 * 1.6) : null;
      wanted.push({ m, map: mat.map, mark: face?.overlay ? loadDDS(face.overlay) : null, tint, shine: def === SHINES ? 0.45 : 0, key: [dds, face?.overlay, tint, def === SHINES].join() }); m.visible = false;
    };
    for (const m of meshes) sort(m); for (const x of arms) x.it.traverse((o) => { if (o.isMesh && !o.userData.effect) sort(o); else if (o.isMesh || o.isPoints) rest.push(o); });
    await Promise.all(wanted.flatMap((w) => [w.map.ready, w.mark?.ready]));
    let slot = this.slots.indexOf(null); if (slot < 0) slot = this.slots.push(null) - 1; if (slot >= this.rows) this.table(this.rows * 2);
    const pictures = [];
    for (const w of wanted) {
      const { width = 1, height = 1 } = w.map.image ?? {}, small = width <= 128 && height <= 128, x = this.stacks[+small].take(w.key, w); pictures.push(x);
      parts.push({ geometry: w.m.geometry, bones: bonesOf(w.m), who: [x.at + (small ? 1024 : 0)] });
    }
    for (const s of this.stacks) s.finish();
    if (entries.length >= ENTRIES) console.warn('too many bones', entries.length);
    blades.sort((a, b) => a.order - b.order);
    const p = { slot, entries, pictures, rest, body: this.body.add(slot, parts), blades: this.blades.add(slot, blades) }; this.slots[slot] = p; return p;
  }
  remove(p) { if (!p) return; this.slots[p.slot] = null; for (const x of p.pictures) x.n--; this.body.remove(p.body); this.blades.remove(p.blades); }

  clear() { this.body.clear(); this.blades.clear(); this.names.clear(); }
  show(p, dark) { this.body.show(p.body, dark); this.blades.show(p.blades, false); }
  // Where he stands.
  place(p, e) { const a = this.bones.value.image.data, o = p.slot * ENTRIES * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) a[o + r * 4 + c] = e[c * 4 + r]; }
  // His bones, once root and all under it have their matrices.
  pose(p, root) {
    const a = this.bones.value.image.data, v = BACK.copy(root.matrixWorld).invert().elements; let o = (p.slot * ENTRIES + 1) * 12;
    for (const [bone, i] of p.entries) {
      const b = bone.matrixWorld.elements;
      for (let r = 0; r < 3; r++, o += 4) {
        const x = v[r] * b[0] + v[r + 4] * b[1] + v[r + 8] * b[2], y = v[r] * b[4] + v[r + 4] * b[5] + v[r + 8] * b[6], z = v[r] * b[8] + v[r + 4] * b[9] + v[r + 8] * b[10], w = v[r] * b[12] + v[r + 4] * b[13] + v[r + 8] * b[14] + v[r + 12];
        if (i) { a[o] = x * i[0] + y * i[1] + z * i[2]; a[o + 1] = x * i[4] + y * i[5] + z * i[6]; a[o + 2] = x * i[8] + y * i[9] + z * i[10]; a[o + 3] = x * i[12] + y * i[13] + z * i[14] + w; }
        else { a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = w; }
      }
    }
  }
  done() { this.names.done(); if (this.body.mesh._multiDrawCount) this.bones.value.needsUpdate = true; }
}
const ONE = new THREE.Matrix4(), BACK = new THREE.Matrix4();
