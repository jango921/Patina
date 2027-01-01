// DME v3 (ForgeLight "DMOD") parser. Validated against all 5752 CWA DMEs.
// Structure:
//   "DMOD", u32 ver(3), u32 dmatLen, <DMAT block [12,12+dmatLen)>,
//   f32 bbox[6], u32 meshCount,
//   per mesh: u32 preamble[4], u32 bytesPerVertex, u32 vertexCount,
//             u32 bytesPerIndex, u32 indexCount, vertexData, indexData
//   footer: u32 drawCallCount, DrawCall[36]{unk0,boneStart,boneCount,delta,unk1,
//             vertexOffset,vertexCount,indexOffset,indexCount},
//           u32 boneMapCount, BoneMapEntry[4]{u16 boneIndex,u16 globalIndex},
//           u32 boneCount, PackedMat4[48]*n (inverse binds), AABB[24]*n, u32 namehash*n
//   (footer layout per warpgate dme_loader; bones keyed by Jenkins hash of UPPERCASE name)
// Skinned vertex (stride 52/60): pos(3f)@0, boneWeights(3f)@12, boneIndices(ubyte4)@24,
//   normal(3f)@28, color(4)@40, uv(2f)@44. 4th weight = 1-sum(3). A vertex's raw bone
//   index equals the global_index in its draw call's bone-map window; the matching entry's
//   bone_index points into Bones[] -> namehash -> skeleton bone.
// Pieces: every draw call has a bit field of the body regions it belongs to (all ones = always shown). The bits are numbered per file;
//   the file ends in  u32 count, u32 namehash*count  naming them. An item's .adr lists the regions it hides (adr.mjs `hides`).
// Vertex: position always @0 (3f). Normal/UV offsets depend on stride.
import { oaat } from './jenkins.mjs';

const NORMAL_OFF = { 16: null, 24: null, 36: 12, 44: 12, 52: 28, 60: 28 };
const UV_OFF     = { 16: null, 24: 16, 36: 28, 44: 28, 52: 44, 60: 44 };

const DIFFUSE_SKIP = /_(n|s|spec|norm|normal|emi|emissive|glow|ao|mask|detail)\.dds$/i;

// Region name hash -> its bit in the .adr masks. Worked out from which items hide what and where those pieces sit on the body.
export const REGION = Object.fromEntries([['ac1d4294', 0 /* face */], ['192ae117', 1 /* neck */], ['cf828beb', 2 /* collar */], ['39696d53', 3 /* chest */], ['50e98506', 4 /* upper arms */],
  ['19ae0d94', 5], ['8520cdc1', 6 /* forearms */], ['dc0798f0', 7], ['d732158a', 8 /* hands */], ['24c0bc3e', 9 /* thighs */], ['4a26bea6', 10 /* shins */], ['2d9df9fc', 11 /* feet */],
  ['89f67c0c', 12], ['67d51601', 13], ['3101a380', 20 /* the same sleeves long, middle, short */], ['3bf86510', 14], ['9e211481', 15], ['802dd9aa', 21 /* the same trousers long, middle, short */],
  ['de073c45', 22 /* top of a boot */], ['2ac2c951', 18 /* sides of the hair */], ['1b53ad20', 19 /* top of the hair */], ['c557cf5e', 23 /* beard */]].map(([h, bit]) => [parseInt(h, 16), bit]));

function parseDmatTextures(buf, start, len) {
  // DMAT: "DMAT", u32 ver, u32 texNamesLen, <names>, u32 materialCount, ...
  if (buf.toString('latin1', start, start + 4) !== 'DMAT') return [];
  const texLen = buf.readUInt32LE(start + 8);
  const blob = buf.toString('latin1', start + 12, start + 12 + texLen);
  return blob.split('\0').filter(Boolean);
}

// Each material lists its texture parameters (class 4) in the same order as the
// DMAT name list, so names are handed out sequentially.
// Other settings in the shipped materials, by name hash. Names are ours, worked out from their values:
// glow strength, tint, texture scroll per second, reflection amount / scale / power, overall opacity.
const SETTING = { 0xd986c7c3: 'glowPower', 0xcb819a61: 'tint', 0xeaa26ef2: 'scrollV', 0xbb8310b4: 'scrollU',
  0x124f0c96: 'reflect', 0x1d0e0cad: 'reflectScale', 0x0892ea7a: 'reflectPower', 0x3b1bfeb9: 'opacity' };
const SLOT = { 0xcdc75f30: 'color', 0xad497645: 'ao', 0xc0ca3136: 'glow' };
function parseMaterials(buf, start, names) {
  let p = start + 12 + buf.readUInt32LE(start + 8), n = 0;
  const count = buf.readUInt32LE(p); p += 4;
  const out = [];
  for (let i = 0; i < count; i++) {
    const end = p + 8 + buf.readUInt32LE(p + 4);
    const mat = { def: buf.readUInt32LE(p + 8).toString(16).padStart(8, '0'), textures: [] };
    const params = buf.readUInt32LE(p + 12);
    let q = p + 16;
    for (let k = 0; k < params; k++) {
      if (buf.readUInt32LE(q + 4) === 4 && names[n]) {
        const slot = SLOT[buf.readUInt32LE(q)];
        if (slot) mat[slot] = names[n];
        mat.textures.push(names[n++]);
      } else if (SETTING[buf.readUInt32LE(q)]) {
        const v = Array.from({ length: buf.readUInt32LE(q + 12) / 4 }, (_, i) => +buf.readFloatLE(q + 16 + i * 4).toFixed(4));
        (mat.set ??= {})[SETTING[buf.readUInt32LE(q)]] = v.length > 1 ? v : v[0];
      }
      q += 16 + buf.readUInt32LE(q + 12);
    }
    out.push(mat); p = end;
  }
  return out;
}

export function parseDme(buf) {
  if (buf.toString('latin1', 0, 4) !== 'DMOD') throw new Error('not a DMOD');
  const ver = buf.readUInt32LE(4);
  const dmatLen = buf.readUInt32LE(8);
  const texNames = parseDmatTextures(buf, 12, dmatLen);
  const diffuse = texNames.filter(t => !DIFFUSE_SKIP.test(t));
  const materials = parseMaterials(buf, 12, texNames);
  let p = 12 + dmatLen;
  const bbox = [];
  for (let i = 0; i < 6; i++) { bbox.push(buf.readFloatLE(p)); p += 4; }
  const meshCount = buf.readUInt32LE(p); p += 4;
  const meshes = [];
  let vertexBase = 0; // running global vertex index (draw-call offsets span all meshes)
  for (let m = 0; m < meshCount; m++) {
    const materialIndex = buf.readUInt32LE(p), material = materials[materialIndex] ?? materials.at(-1) ?? null;      // the Umbaran's dome points past the end of its list: it is the last one
    p += 16; // preamble[4], first is the material index
    const bpv = buf.readUInt32LE(p); p += 4;
    const vc  = buf.readUInt32LE(p); p += 4;
    const bpi = buf.readUInt32LE(p); p += 4;
    const ic  = buf.readUInt32LE(p); p += 4;
    const vOff = p; p += vc * bpv;
    const iOff = p; p += ic * bpi;

    const nOff = NORMAL_OFF[bpv];
    const uOff = UV_OFF[bpv];
    const positions = new Float32Array(vc * 3);
    const normals = nOff != null ? new Float32Array(vc * 3) : null;
    const uvs = uOff != null ? new Float32Array(vc * 2) : null;
    for (let i = 0; i < vc; i++) {
      const base = vOff + i * bpv;
      positions[i*3]   = buf.readFloatLE(base);
      positions[i*3+1] = buf.readFloatLE(base + 4);
      positions[i*3+2] = buf.readFloatLE(base + 8);
      if (normals) {
        normals[i*3]   = buf.readFloatLE(base + nOff);
        normals[i*3+1] = buf.readFloatLE(base + nOff + 4);
        normals[i*3+2] = buf.readFloatLE(base + nOff + 8);
      }
      if (uvs) {
        uvs[i*2]   = buf.readFloatLE(base + uOff);
        uvs[i*2+1] = buf.readFloatLE(base + uOff + 4); // DirectX and glTF share a top-left V origin: no flip
      }
    }
    // raw skin: 3 weights @12 + 4 bone slots (ubyte4) @24 (skinned strides only)
    let rawW = null, rawI = null;
    if (bpv === 52 || bpv === 60) {
      rawW = new Float32Array(vc * 4);
      rawI = new Uint8Array(vc * 4);
      for (let i = 0; i < vc; i++) {
        const base = vOff + i * bpv;
        const w0 = buf.readFloatLE(base + 12), w1 = buf.readFloatLE(base + 16), w2 = buf.readFloatLE(base + 20);
        rawW[i*4] = w0; rawW[i*4+1] = w1; rawW[i*4+2] = w2; rawW[i*4+3] = Math.max(0, 1 - w0 - w1 - w2);
        rawI[i*4] = buf[base+24]; rawI[i*4+1] = buf[base+25]; rawI[i*4+2] = buf[base+26]; rawI[i*4+3] = buf[base+27];
      }
    }
    let uv1 = null;                       // second UV set: occlusion map
    if (bpv === 44) {
      uv1 = new Float32Array(vc * 2);
      for (let i = 0; i < vc; i++) {
        uv1[i*2] = buf.readFloatLE(vOff + i*bpv + 36); uv1[i*2+1] = buf.readFloatLE(vOff + i*bpv + 40);
      }
    }
    const indices = new Uint32Array(ic);
    for (let i = 0; i < ic; i++) {
      indices[i] = bpi === 2 ? buf.readUInt16LE(iOff + i*2) : buf.readUInt32LE(iOff + i*4);
    }
    // Direct3D front faces are clockwise; glTF wants counter-clockwise.
    for (let i = 0; i + 2 < ic; i += 3) { const t = indices[i+1]; indices[i+1] = indices[i+2]; indices[i+2] = t; }
    // pick a diffuse texture for this mesh
    const tex = material?.color || (material?.textures.length ? material.textures.at(-1) : null) || diffuse[m] || diffuse[0] || texNames[0] || null;
    meshes.push({ bpv, vc, positions, normals, uvs, uv1, indices, texture: tex, material, materialIndex, vBase: vertexBase, rawW, rawI, skinIndex: null, skinWeight: null });
    vertexBase += vc;
  }

  // ---- footer: draw calls, bone map, bones (namehashes) ----
  let drawCalls = [], boneMap = [], bones = [];
  if (p + 4 <= buf.length && meshes.some(m => m.rawW)) {
    let dc = buf.readUInt32LE(p); p += 4;
    for (let i = 0; i < dc && p + 36 <= buf.length; i++) {
      drawCalls.push({ piece: buf.readUInt32LE(p), boneStart: buf.readUInt32LE(p+4), boneCount: buf.readUInt32LE(p+8),
                       vOff: buf.readUInt32LE(p+20), vCnt: buf.readUInt32LE(p+24) });
      p += 36;
    }
    const bme = buf.readUInt32LE(p); p += 4;
    for (let i = 0; i < bme; i++) { boneMap.push({ boneIndex: buf.readUInt16LE(p), globalIndex: buf.readUInt16LE(p+2) }); p += 4; }
    const bc = buf.readUInt32LE(p); p += 4;
    const ivmOff = p, nhOff = ivmOff + bc*48 + bc*24;
    for (let i = 0; i < bc; i++) {
      const o = ivmOff + i*48, invBind = new Float32Array(16);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) invBind[r*4+c] = buf.readFloatLE(o + (r*3+c)*4);
      invBind[3] = 0; invBind[7] = 0; invBind[11] = 0; invBind[15] = 1; // 4x3 -> 4x4 (column 3)
      bones.push({ namehash: buf.readUInt32LE(nhOff + i*4), invBind });
    }
    const q = nhOff + bc * 4, names = q + 4 <= buf.length ? Array.from({ length: Math.min(32, buf.readUInt32LE(q), (buf.length - q - 4) >> 2) }, (_, i) => buf.readUInt32LE(q + 4 + i * 4)) : [];
    for (const d of drawCalls) d.region = d.piece === 0xffffffff ? 0 : names.reduce((m, h, i) => (d.piece >>> i & 1 && h in REGION ? m | 1 << REGION[h] : m), 0);
    // resolve per-vertex skin: rawIdx == global_index within draw call's bone-map window
    // the draw calls come mesh after mesh, most often each mesh counting its vertices from 0; other files count across all meshes
    let next = 0;
    const share = meshes.map((mesh) => { const list = []; for (let end = 0; end < mesh.vc && drawCalls[next]?.vOff === end; end += drawCalls[next++].vCnt) list.push(drawCalls[next]); return list; });
    const own = meshes.length > 1 && next === drawCalls.length && share.every((list, i) => list.reduce((n, d) => n + d.vCnt, 0) === meshes[i].vc);
    for (const [at, mesh] of meshes.entries()) {
      if (!mesh.rawW) continue;
      mesh.skinIndex = new Uint16Array(mesh.vc * 4);
      mesh.region = new Uint32Array(mesh.vc);
      mesh.skinWeight = new Float32Array(mesh.rawW); // copy; weights unchanged
      // per-vertex draw call lookup (by global vertex index)
      for (let i = 0; i < mesh.vc; i++) {
        const gv = mesh.vBase + i;
        const dcall = own ? share[at].find(d => i >= d.vOff && i < d.vOff + d.vCnt) : drawCalls.find(d => gv >= d.vOff && gv < d.vOff + d.vCnt);
        mesh.region[i] = dcall?.region ?? 0;
        for (let j = 0; j < 4; j++) {
          const raw = mesh.rawI[i*4+j];
          let boneIndex = 0;
          if (dcall) {
            for (let k = dcall.boneStart; k < dcall.boneStart + dcall.boneCount; k++) {
              if (boneMap[k] && boneMap[k].globalIndex === raw) { boneIndex = boneMap[k].boneIndex; break; }
            }
          }
          mesh.skinIndex[i*4+j] = boneIndex; // index into bones[] (namehash)
        }
      }
    }
  }
  return { ver, bbox, texNames, meshes, bones, drawCalls, boneMap };
}

// Map a parsed DME's per-mesh skinIndex (into bones[]) onto a target skeleton,
// using Jenkins(UPPERCASE name). nameToJoint: {BONENAME -> jointIndex}. Mutates meshes:
// sets mesh.joints (Uint16Array vc*4) = skeleton joint indices. Returns {matched,total,misses}.
export function remapSkinToSkeleton(dme, skeletonNames, fallbackJoint = 0) {
  const hashToJoint = new Map();
  skeletonNames.forEach((nm, j) => hashToJoint.set(oaat(nm), j));
  const boneJoint = dme.bones.map(b => hashToJoint.has(b.namehash) ? hashToJoint.get(b.namehash) : -1);
  const misses = dme.bones.map((b, i) => boneJoint[i] < 0 ? b.namehash : null).filter(Boolean);
  for (const mesh of dme.meshes) {
    if (!mesh.skinIndex) continue;
    mesh.joints = new Uint16Array(mesh.vc * 4);
    for (let k = 0; k < mesh.skinIndex.length; k++) {
      const j = boneJoint[mesh.skinIndex[k]];
      mesh.joints[k] = j < 0 ? fallbackJoint : j; // unmapped bone -> fallback (e.g. facial bones -> head)
    }
    // Several bones can land on one joint; glTF allows each joint once per vertex, so merge
    // them, drop dust weights and renormalize.
    for (let i = 0; i < mesh.vc; i++) {
      const sum = new Map();
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const wt = mesh.skinWeight[k];
        if (wt > 1e-3) sum.set(mesh.joints[k], (sum.get(mesh.joints[k]) || 0) + wt);
      }
      const list = [...sum], total = list.reduce((t, e) => t + e[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        mesh.joints[i * 4 + k] = list[k]?.[0] ?? 0;
        mesh.skinWeight[i * 4 + k] = (list[k]?.[1] ?? 0) / total;
      }
    }
  }
  return { matched: boneJoint.filter(j => j >= 0).length, total: dme.bones.length, misses };
}
