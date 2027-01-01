// Minimal glTF 2.0 binary (.glb) writer: accessors, nodes, meshes, materials,
// skins and animations. Non-interleaved buffer views, little-endian.
const CT = { BYTE:5120, UBYTE:5121, SHORT:5122, USHORT:5123, UINT:5125, FLOAT:5126 };
const CT_SIZE = { 5120:1, 5121:1, 5122:2, 5123:2, 5125:4, 5126:4 };
const NUMC = { SCALAR:1, VEC2:2, VEC3:3, VEC4:4, MAT4:16 };

export class Glb {
  constructor() {
    this.json = { asset:{version:'2.0',generator:'cwa'}, scene:0, scenes:[{nodes:[]}],
      nodes:[], meshes:[], materials:[], accessors:[], bufferViews:[], buffers:[], skins:[], animations:[] };
    this.chunks = []; this.offset = 0;
  }
  _pad(n) { while (this.offset % n !== 0) { this.chunks.push(Buffer.from([0])); this.offset++; } }
  _write(buf) { this.chunks.push(buf); this.offset += buf.length; }
  // add typed data as a bufferView; returns bufferView index
  _view(buf, target) {
    this._pad(4);
    const byteOffset = this.offset; this._write(buf);
    this.json.bufferViews.push({ buffer:0, byteOffset, byteLength:buf.length, ...(target?{target}:{}) });
    return this.json.bufferViews.length - 1;
  }
  accessor(array, type, componentType, { min, max, normalized } = {}, target) {
    const comps = NUMC[type], count = array.length / comps, cs = CT_SIZE[componentType];
    let buf;
    if (componentType === CT.FLOAT) buf = Buffer.from(Float32Array.from(array).buffer.slice(0));
    else if (componentType === CT.USHORT) buf = Buffer.from(Uint16Array.from(array).buffer.slice(0));
    else if (componentType === CT.SHORT) buf = Buffer.from(Int16Array.from(array).buffer.slice(0));
    else if (componentType === CT.UINT) buf = Buffer.from(Uint32Array.from(array).buffer.slice(0));
    else if (componentType === CT.UBYTE) buf = Buffer.from(Uint8Array.from(array));
    else throw new Error('ct?'+componentType);
    const bv = this._view(buf, target);
    const acc = { bufferView:bv, byteOffset:0, componentType, count, type };
    if (normalized) acc.normalized = true;
    if (min) acc.min = min; if (max) acc.max = max;
    this.json.accessors.push(acc);
    return this.json.accessors.length - 1;
  }
  node(n) { this.json.nodes.push(n); return this.json.nodes.length - 1; }
  mesh(m) { this.json.meshes.push(m); return this.json.meshes.length - 1; }
  material(m) { this.json.materials.push(m); return this.json.materials.length - 1; }
  skin(s) { this.json.skins.push(s); return this.json.skins.length - 1; }
  animation(a) { this.json.animations.push(a); return this.json.animations.length - 1; }
  build() {
    const bin = Buffer.concat(this.chunks);
    this.json.buffers = [{ byteLength: bin.length }];
    let jsonStr = JSON.stringify(this.json);
    while (jsonStr.length % 4 !== 0) jsonStr += ' ';
    const jsonBuf = Buffer.from(jsonStr, 'utf8');
    let binBuf = bin; if (binBuf.length % 4 !== 0) binBuf = Buffer.concat([binBuf, Buffer.alloc(4 - binBuf.length % 4)]);
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
    const jsonHdr = Buffer.alloc(8); jsonHdr.writeUInt32LE(jsonBuf.length,0); jsonHdr.writeUInt32LE(0x4e4f534a,4);
    const binHdr = Buffer.alloc(8); binHdr.writeUInt32LE(binBuf.length,0); binHdr.writeUInt32LE(0x004e4942,4);
    return Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]);
  }
}
export { CT };
