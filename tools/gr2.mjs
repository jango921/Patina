// Minimal Granny GR2 (v7, little-endian, 32- or 64-bit pointers) reader: decompresses sections, applies
// relocations, and reads objects generically via the file's own embedded type tree.
import { readFileSync } from 'node:fs';
import { unoodle1 } from './oodle1.mjs';

// GrannyMemberType
const T = { End:0, Inline:1, Reference:2, ReferenceToArray:3, ArrayOfReferences:4,
  VariantReference:5, ReferenceToVariantArray:7, String:8, Transform:9, Real32:10,
  Int8:11, UInt8:12, BinormalInt8:13, NormalUInt8:14, Int16:15, UInt16:16,
  BinormalInt16:17, NormalUInt16:18, Int32:19, UInt32:20, Real16:21, EmptyReference:22 };

const scalarInfo = {
  [T.Real32]:[4,4], [T.Int32]:[4,4], [T.UInt32]:[4,4],
  [T.Int16]:[2,2], [T.UInt16]:[2,2], [T.BinormalInt16]:[2,2], [T.NormalUInt16]:[2,2], [T.Real16]:[2,2],
  [T.Int8]:[1,1], [T.UInt8]:[1,1], [T.BinormalInt8]:[1,1], [T.NormalUInt8]:[1,1],
};
const ptrLike = new Set([T.Reference, T.String, T.EmptyReference]);
const align = (x, a) => (x + a - 1) & ~(a - 1);

export function loadGR2(pathOrBuf) {
  const file = Buffer.isBuffer(pathOrBuf) ? pathOrBuf : readFileSync(pathOrBuf);
  const u = (o) => file.readUInt32LE(o);
  const magic = file.readUInt32LE(0);
  const P = { 0xc06cde29: 4, 0x5e499be5: 8 }[magic];   // pointer size; fields stay 4-byte packed
  if (!P) throw new Error('not a little-endian GR2: ' + file.subarray(0,4).toString('hex'));
  const secArrOff = 32 + u(44), secCount = u(48); // sectionArrayOffset is relative to the header (@32)
  const rootTypeSec = u(52), rootTypeOff = u(56), rootObjSec = u(60), rootObjOff = u(64);

  // decompress sections
  const datas = [], base = [];
  for (let i = 0; i < secCount; i++) {
    const b = secArrOff + i * 44;
    const comp = u(b), dataOff = u(b+4), dataSize = u(b+8), dec = u(b+12), stop0 = u(b+20), stop1 = u(b+24);
    let data;
    if (dataSize === 0) data = Buffer.alloc(0);
    else if (comp === 0) data = file.subarray(dataOff, dataOff + dataSize);
    else if (comp === 2) data = unoodle1(file, dataOff, dataSize, dec, stop0, stop1);
    else throw new Error('unsupported section compression ' + comp);
    datas.push(data);
  }
  let total = 0; for (let i = 0; i < secCount; i++) { base[i] = total; total += datas[i].length; }
  const mem = Buffer.concat(datas);

  // relocations: build offset -> target map (both in combined space)
  const reloc = new Map();
  for (let i = 0; i < secCount; i++) {
    const b = secArrOff + i * 44;
    let ro = u(b + 28); const rc = u(b + 32);
    for (let k = 0; k < rc; k++, ro += 12) {
      const atOff = file.readUInt32LE(ro), tSec = file.readUInt32LE(ro + 4), tOff = file.readUInt32LE(ro + 8);
      reloc.set(base[i] + atOff, base[tSec] + tOff);
    }
  }

  const ptr = (p) => reloc.has(p) ? reloc.get(p) : null;
  const str = (p) => { const a = ptr(p); if (a == null) return null; let e = a; while (mem[e]) e++; return mem.toString('latin1', a, e); };

  // ---- type tree ----
  const typeCache = new Map();
  function readType(off) {
    if (typeCache.has(off)) return typeCache.get(off);
    const members = []; let o = off;
    for (;;) {
      const type = mem.readUInt32LE(o);
      if (type === T.End) break;
      members.push({ type, name: str(o + 4), refType: ptr(o + 4 + P), arrayWidth: mem.readUInt32LE(o + 4 + 2 * P) });
      o += 20 + 3 * P;
    }
    typeCache.set(off, members);
    return members;
  }
  const sizeCache = new Map();
  function memberAlign(m) {
    if (m.type === T.Inline) return typeAlign(m.refType);
    if (m.type === T.Transform) return 4;
    if (scalarInfo[m.type]) return scalarInfo[m.type][1];
    return 4; // pointers, ref-arrays, strings, variants
  }
  function memberSize(m) {
    const aw = Math.max(m.arrayWidth, 1);
    switch (m.type) {
      case T.Inline: return typeSize(m.refType) * aw;
      case T.Reference: case T.String: case T.EmptyReference: return P;
      case T.ReferenceToArray: case T.ArrayOfReferences: return 4 + P;
      case T.VariantReference: return 2 * P;
      case T.ReferenceToVariantArray: return 4 + 2 * P;
      case T.Transform: return 68 * aw;
      default: return scalarInfo[m.type] ? scalarInfo[m.type][0] * aw : 4;
    }
  }
  // Struct alignment = max of member alignments (uint8 -> 1); Granny has no 4-byte
  // floor. A floor would inflate e.g. the 2-byte {UInt8 Format; UInt8 Degree} curve
  // header to 4 bytes and shift every following member (Knots/Controls) out of place.
  function typeAlign(off) { let a = 1; for (const m of readType(off)) a = Math.max(a, memberAlign(m)); return a; }
  function typeSize(off) {
    if (sizeCache.has(off)) return sizeCache.get(off);
    let o = 0, a = 1;
    for (const m of readType(off)) { const ma = memberAlign(m); a = Math.max(a, ma); o = align(o, ma) + memberSize(m); }
    o = align(o, a); sizeCache.set(off, o); return o;
  }

  function readScalarArray(m, at) {
    const aw = Math.max(m.arrayWidth, 1), [sz] = scalarInfo[m.type], out = [];
    for (let i = 0; i < aw; i++) {
      const p = at + i * sz;
      let v;
      if (m.type === T.Real32) v = mem.readFloatLE(p);
      else if (m.type === T.Real16) v = f16(mem.readUInt16LE(p));
      else if (sz === 4) v = m.type === T.Int32 ? mem.readInt32LE(p) : mem.readUInt32LE(p);
      else if (sz === 2) v = (m.type === T.Int16 || m.type === T.BinormalInt16) ? mem.readInt16LE(p) : mem.readUInt16LE(p);
      else v = (m.type === T.Int8 || m.type === T.BinormalInt8) ? mem.readInt8(p) : mem.readUInt8(p);
      out.push(v);
    }
    return m.arrayWidth > 1 ? out : out[0];
  }
  function readTransform(at) {
    return { flags: mem.readUInt32LE(at),
      position: [0,1,2].map(i => mem.readFloatLE(at + 4 + i*4)),
      orientation: [0,1,2,3].map(i => mem.readFloatLE(at + 16 + i*4)),
      scaleShear: [...Array(9)].map((_,i) => mem.readFloatLE(at + 32 + i*4)) };
  }
  function readObject(typeOff, at, depth = 0) {
    const obj = {}; let o = 0;
    for (const m of readType(typeOff)) {
      const ma = memberAlign(m); o = align(o, ma); const fp = at + o;
      switch (m.type) {
        case T.Inline: obj[m.name] = readObject(m.refType, fp, depth+1); break;
        case T.Reference: { const p = ptr(fp); obj[m.name] = p == null ? null : readObject(m.refType, p, depth+1); break; }
        case T.ReferenceToArray: { const n = mem.readInt32LE(fp), p = ptr(fp+4); const ts = p==null?0:typeSize(m.refType);
          obj[m.name] = p == null ? [] : [...Array(n)].map((_,i) => readObject(m.refType, p + i*ts, depth+1)); break; }
        case T.ArrayOfReferences: { const n = mem.readInt32LE(fp), p = ptr(fp+4);
          obj[m.name] = p == null ? [] : [...Array(n)].map((_,i) => { const q = ptr(p + i*P); return q==null?null:readObject(m.refType, q, depth+1); }); break; }
        case T.String: obj[m.name] = str(fp); break;
        case T.Transform: obj[m.name] = readTransform(fp); break;
        case T.VariantReference: obj[m.name] = { type: ptr(fp), obj: ptr(fp+P) }; break;
        case T.ReferenceToVariantArray: obj[m.name] = { type: ptr(fp), count: mem.readInt32LE(fp+P), obj: ptr(fp+P+4) }; break;
        case T.EmptyReference: obj[m.name] = null; break;
        default: if (scalarInfo[m.type]) obj[m.name] = readScalarArray(m, fp); break;
      }
      o += memberSize(m);
    }
    return obj;
  }

  const root = readObject(base[rootTypeSec] + rootTypeOff, base[rootObjSec] + rootObjOff);
  return { root, mem, reloc, readObject, readType, typeSize, base, ptr, str };
}

// half-float
function f16(h) {
  const s = (h & 0x8000) >> 15, e = (h & 0x7c00) >> 10, f = h & 0x03ff;
  if (e === 0) return (s?-1:1) * Math.pow(2,-14) * (f/1024);
  if (e === 31) return f ? NaN : (s?-1:1)*Infinity;
  return (s?-1:1) * Math.pow(2, e-15) * (1 + f/1024);
}
