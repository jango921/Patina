// Convert a parsed DME into a binary glTF (.glb).
// Geometry only + a material per primitive; the DDS texture name is stored in
// material.extras.dds so the Three.js runtime can load it natively via DDSLoader.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseDme } from './dme.mjs';

const COMP = { F32: 5126, U32: 5125 };
const TGT = { ARRAY: 34962, ELEMENT: 34963 };
const pad4 = n => (n + 3) & ~3;

export function dmeToGlb(buf, resolveTex = (n) => n, edit = null) {
  const model = parseDme(buf);
  edit?.(model);
  const bin = [];           // {data:Buffer, target}
  let binLen = 0;
  const bufferViews = [], accessors = [], materials = [], primitives = [];

  const addView = (typedArr, target) => {
    const b = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    const padded = pad4(b.length);
    const view = { buffer: 0, byteOffset: binLen, byteLength: b.length };
    if (target) view.target = target;
    bin.push(Buffer.concat([b, Buffer.alloc(padded - b.length)]));
    binLen += padded;
    bufferViews.push(view);
    return bufferViews.length - 1;
  };
  const addAccessor = (a) => { accessors.push(a); return accessors.length - 1; };

  const minmax = (arr, n) => {
    const mn = new Array(n).fill(Infinity), mx = new Array(n).fill(-Infinity);
    for (let i = 0; i < arr.length; i += n)
      for (let j = 0; j < n; j++) { const v = arr[i+j]; if (v<mn[j]) mn[j]=v; if (v>mx[j]) mx[j]=v; }
    return { mn, mx };
  };

  for (const mesh of model.meshes) {
    const attributes = {};
    // POSITION
    {
      const v = addView(mesh.positions, TGT.ARRAY);
      const { mn, mx } = minmax(mesh.positions, 3);
      attributes.POSITION = addAccessor({ bufferView: v, componentType: COMP.F32,
        count: mesh.vc, type: 'VEC3', min: mn, max: mx });
    }
    if (mesh.normals) {
      const v = addView(mesh.normals, TGT.ARRAY);
      attributes.NORMAL = addAccessor({ bufferView: v, componentType: COMP.F32, count: mesh.vc, type: 'VEC3' });
    }
    if (mesh.uvs) {
      const v = addView(mesh.uvs, TGT.ARRAY);
      attributes.TEXCOORD_0 = addAccessor({ bufferView: v, componentType: COMP.F32, count: mesh.vc, type: 'VEC2' });
    }
    if (mesh.uv1) {
      const v = addView(mesh.uv1, TGT.ARRAY);
      attributes.TEXCOORD_1 = addAccessor({ bufferView: v, componentType: COMP.F32, count: mesh.vc, type: 'VEC2' });
    }
    const iv = addView(mesh.indices, TGT.ELEMENT);
    const indexAcc = addAccessor({ bufferView: iv, componentType: COMP.U32, count: mesh.indices.length, type: 'SCALAR' });

    const mat = {
      pbrMetallicRoughness: { baseColorFactor: [1,1,1,1], metallicFactor: 0, roughnessFactor: 1 },
      doubleSided: true,
    };
    const realTex = mesh.texture ? resolveTex(mesh.texture) : null;
    if (realTex) mat.extras = { dds: realTex };
    if (realTex && mesh.material) {
      const { ao, glow, def, set, textures } = mesh.material;
      // tint is white and scroll zero nearly everywhere: store only what differs
      const keep = Object.fromEntries(Object.entries(set ?? {}).filter(([k, v]) => (k === 'tint' ? v.some((x) => x !== 1) : v)));
      Object.assign(mat.extras, { def }, Object.keys(keep).length && { set: keep }, textures.length > 2 && { all: textures.map(resolveTex) }, ao && mesh.uv1 && { ao: resolveTex(ao) }, glow && { glow: resolveTex(glow) });
    }
    materials.push(mat);
    primitives.push({ attributes, indices: indexAcc, material: materials.length - 1 });
  }

  const gltf = {
    asset: { version: '2.0', generator: 'cwa-dme-to-glb' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'dme' }],
    meshes: [{ primitives }],
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binLen }],
    extras: { bbox: model.bbox },
  };

  // assemble glb
  const jsonStr = JSON.stringify(gltf);
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  const jsonPad = Buffer.concat([jsonBuf, Buffer.alloc(pad4(jsonBuf.length) - jsonBuf.length, 0x20)]);
  const binBuf = Buffer.concat(bin);
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii'); header.writeUInt32LE(2, 4);
  const total = 12 + 8 + jsonPad.length + 8 + binBuf.length;
  header.writeUInt32LE(total, 8);
  const jsonHdr = Buffer.alloc(8); jsonHdr.writeUInt32LE(jsonPad.length, 0); jsonHdr.write('JSON', 4, 'ascii');
  const binHdr = Buffer.alloc(8); binHdr.writeUInt32LE(binBuf.length, 0); binHdr.write('BIN\0', 4, 'ascii');
  return { glb: Buffer.concat([header, jsonHdr, jsonPad, binHdr, binBuf]), model };
}

// CLI: node dme-to-glb.mjs in.dme [out.glb]
if (import.meta.url === `file://${process.argv[1]}`) {
  const inp = process.argv[2];
  const out = process.argv[3] || inp.replace(/\.dme$/i, '.glb');
  const { glb, model } = dmeToGlb(readFileSync(inp));
  writeFileSync(out, glb);
  console.log(`${basename(inp)} -> ${basename(out)}: ${model.meshes.length} mesh(es), ` +
    `textures=[${model.texNames.join(', ')}], ${glb.length} bytes`);
}
