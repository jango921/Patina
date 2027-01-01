// Reads a Flash file into plain data: pictures, shapes, clips, text fields, fonts and code. Used by build-flash.mjs.
import { inflateSync } from 'node:zlib';

export class Bits {
  constructor(d, p = 0) { this.d = d; this.p = p; this.b = 0; }
  u8() { this.align(); return this.d[this.p++]; }
  u16() { this.align(); const v = this.d[this.p] | this.d[this.p + 1] << 8; this.p += 2; return v; }
  s16() { return this.u16() << 16 >> 16; }
  u32() { const v = this.u16(); return v + this.u16() * 65536; }
  s32() { return this.u32() | 0; }
  f32() { this.align(); const v = this.d.readFloatLE(this.p); this.p += 4; return v; }
  f64() { this.align(); const b = Buffer.concat([this.d.subarray(this.p + 4, this.p + 8), this.d.subarray(this.p, this.p + 4)]); this.p += 8; return b.readDoubleLE(0); }
  str() { this.align(); const e = this.d.indexOf(0, this.p), s = this.d.toString('utf8', this.p, e); this.p = e + 1; return s; }
  align() { if (this.b) { this.b = 0; this.p++; } }
  ub(n) { let v = 0; while (n--) { v = v * 2 + (this.d[this.p] >> (7 - this.b) & 1); if (++this.b === 8) { this.b = 0; this.p++; } } return v; }
  sb(n) { const v = this.ub(n); return n && v >= 2 ** (n - 1) ? v - 2 ** n : v; }
  rect() { this.align(); const n = this.ub(5), r = [this.sb(n), this.sb(n), this.sb(n), this.sb(n)]; this.align(); return r; }     // left, right, top, bottom in twips
  matrix() { this.align(); let a = 1, d = 1, b = 0, c = 0; if (this.ub(1)) { const n = this.ub(5); a = this.sb(n) / 65536; d = this.sb(n) / 65536; }
    if (this.ub(1)) { const n = this.ub(5); b = this.sb(n) / 65536; c = this.sb(n) / 65536; } const n = this.ub(5), x = this.sb(n), y = this.sb(n); this.align(); return [a, b, c, d, x / 20, y / 20]; }
  cx(alpha) { this.align(); const add = this.ub(1), mul = this.ub(1), n = this.ub(4), k = alpha ? 4 : 3, r = [1, 1, 1, 1, 0, 0, 0, 0];
    if (mul) for (let i = 0; i < k; i++) r[i] = this.sb(n) / 256; if (add) for (let i = 0; i < k; i++) r[4 + i] = this.sb(n); this.align(); return r; }
  rgb() { return [this.u8(), this.u8(), this.u8(), 1]; }
  rgba() { return [this.u8(), this.u8(), this.u8(), this.u8() / 255]; }
}

function gradient(r, v, morph, focal) {
  const m = r.matrix(), m2 = morph ? r.matrix() : null, h = r.u8(), n = h & 15, stops = [];
  for (let i = 0; i < n; i++) { const s = [r.u8() / 255, v >= 3 ? r.rgba() : r.rgb()]; if (morph) s.push(r.u8() / 255, r.rgba()); stops.push(s); }
  const g = { m, stops, spread: h >> 6 }; if (m2) g.m2 = m2; if (focal) g.focal = r.s16() / 256; return g;
}
function fills(r, v, morph) {
  let n = r.u8(); if (n === 255 && v >= 2) n = r.u16(); const l = [];
  while (n--) {
    const t = r.u8();
    if (t === 0) { const c = v >= 3 ? r.rgba() : r.rgb(); l.push(morph ? { c, c2: r.rgba() } : { c }); }
    else if (t === 0x10 || t === 0x12 || t === 0x13) l.push({ g: t === 0x10 ? 'l' : 'r', ...gradient(r, v, morph, t === 0x13) });
    else if (t >= 0x40 && t <= 0x43) { const b = r.u16(), m = r.matrix(); l.push({ b, m, ...(morph ? { m2: r.matrix() } : {}), ...(t & 1 ? {} : { rep: 1 }), ...(t & 2 ? { hard: 1 } : {}) }); }
    else throw new Error('fill ' + t);
  }
  return l;
}
function lines(r, v, morph) {
  let n = r.u8(); if (n === 255) n = r.u16(); const l = [];
  while (n--) {
    const w = r.u16() / 20, w2 = morph ? r.u16() / 20 : undefined; let s = { w };
    if (v >= 4) { const f = r.u8(), g = r.u8(); s.cap = f >> 6; s.join = f >> 4 & 3; if (s.join === 2) s.miter = r.u16() / 256; if (f & 8) s.f = null; s.end = g & 3; if (f & 8) s.f = fills(new One(r), v, morph)[0]; else { s.c = r.rgba(); if (morph) s.c2 = r.rgba(); } }
    else { s.c = v >= 3 ? r.rgba() : r.rgb(); if (morph) s.c2 = r.rgba(); }
    if (morph) s.w2 = w2; l.push(s);
  }
  return l;
}
// a single fill style without the count in front of it
function One(r) { let first = true; return new Proxy(r, { get: (t, k) => (k === 'u8' && first ? () => { first = false; return 1; } : typeof t[k] === 'function' ? t[k].bind(t) : t[k]), set: (t, k, x) => { t[k] = x; return true; } }); }

// Outline records as edges: [fill0, fill1, line, x0, y0, (cx, cy,) x1, y1] in twips; styles may start afresh in the middle ("layers").
function records(r, v, styled) {
  let nf = r.ub(4), nl = r.ub(4), x = 0, y = 0, f0 = 0, f1 = 0, ln = 0; const layers = []; let e = [];
  const next = (f, l) => layers.push({ fills: f, lines: l, e: (e = []) });
  next(styled?.fills, styled?.lines);
  for (;;) {
    if (!r.ub(1)) {
      const f = r.ub(5); if (!f) break;
      if (f & 1) { const n = r.ub(5); x = r.sb(n); y = r.sb(n); }
      if (f & 2) f0 = r.ub(nf); if (f & 4) f1 = r.ub(nf); if (f & 8) ln = r.ub(nl);
      if (f & 16) { r.align(); const a = fills(r, v), b = lines(r, v); next(a, b); nf = r.ub(4); nl = r.ub(4); }
      e.push(null);
    } else if (r.ub(1)) { const n = r.ub(4) + 2; let dx = 0, dy = 0; if (r.ub(1)) { dx = r.sb(n); dy = r.sb(n); } else if (r.ub(1)) dy = r.sb(n); else dx = r.sb(n); e.push([f0, f1, ln, x, y, x += dx, y += dy]); }
    else { const n = r.ub(4) + 2, cx = x + r.sb(n), cy = y + r.sb(n), ax = cx + r.sb(n), ay = cy + r.sb(n); e.push([f0, f1, ln, x, y, cx, cy, ax, ay]); x = ax; y = ay; }
  }
  r.align(); return layers;
}
function shape(r, v) { const id = r.u16(), bounds = r.rect(); if (v === 4) { r.rect(); r.u8(); } const styled = { fills: fills(r, v), lines: lines(r, v) }; return { id, kind: 'shape', bounds, layers: records(r, v, styled) }; }
function morph(r, v) {
  const id = r.u16(), bounds = r.rect(), b2 = r.rect(); if (v === 2) { r.rect(); r.rect(); r.u8(); } const off = r.u32(), at = r.p, f = fills(r, 3, true), l = lines(r, v === 2 ? 4 : 3, true), a = records(r, 3, { fills: f, lines: l }); r.p = at + off; r.b = 0;
  return { id, kind: 'morph', bounds, b2, fills: f, lines: l, a: a[0].e, b: records(r, 3, {})[0].e };
}
function filters(r) { const l = []; let n = r.u8(); while (n--) { const t = r.u8();
  if (t === 0) l.push({ t: 'shadow', c: r.rgba(), bx: r.s32() / 65536, by: r.s32() / 65536, a: r.s32() / 65536, d: r.s32() / 65536, k: r.s16() / 256, f: r.u8() });
  else if (t === 1) l.push({ t: 'blur', bx: r.s32() / 65536, by: r.s32() / 65536, f: r.u8() });
  else if (t === 2) l.push({ t: 'glow', c: r.rgba(), bx: r.s32() / 65536, by: r.s32() / 65536, k: r.s16() / 256, f: r.u8() });
  else if (t === 3) l.push({ t: 'bevel', c: r.rgba(), c2: r.rgba(), bx: r.s32() / 65536, by: r.s32() / 65536, a: r.s32() / 65536, d: r.s32() / 65536, k: r.s16() / 256, f: r.u8() });
  else if (t === 6) { const m = []; for (let i = 0; i < 20; i++) m.push(r.f32()); l.push({ t: 'color', m }); }
  else if (t === 4 || t === 7) { const n2 = r.u8(); r.p += n2 * 5 + 19; l.push({ t: 'gradient' + t }); }
  else throw new Error('filter ' + t); } return l; }
function place(r, type, ver) {
  const p = {}; let f = 0, g = 0;
  if (type === 4) { p.id = r.u16(); p.d = r.u16(); p.m = r.matrix(); return p; }
  f = r.u8(); if (type === 70) g = r.u8(); p.d = r.u16(); if (f & 1) p.move = 1; if (g & 8) r.str();
  if (f & 2) p.id = r.u16(); if (f & 4) p.m = r.matrix(); if (f & 8) p.cx = r.cx(true); if (f & 16) p.r = r.u16() / 65535; if (f & 32) p.n = r.str(); if (f & 64) p.clip = r.u16();
  if (g & 1) p.filters = filters(r); if (g & 2) p.blend = r.u8(); if (g & 4) p.cache = r.u8();
  if (f & 128) { r.u16(); const wide = ver >= 6; wide ? r.u32() : r.u16(); p.on = []; for (;;) { const ev = wide ? r.u32() : r.u16(); if (!ev) break; let n = r.u32(); const at = r.p; let key; if (ev & 0x20000) key = r.u8(); p.on.push({ ev, key, code: r.d.subarray(r.p, at + n) }); r.p = at + n; } }
  return p;
}
function edit(r) {
  const t = { id: r.u16(), kind: 'edit', bounds: r.rect() }, a = r.u8(), b = r.u8();
  Object.assign(t, { wrap: a >> 6 & 1, multi: a >> 5 & 1, pass: a >> 4 & 1, ro: a >> 3 & 1, auto: b >> 6 & 1, nosel: b >> 4 & 1, border: b >> 3 & 1, html: b >> 1 & 1, outl: b & 1 });
  if (a & 1) t.font = r.u16(); if (b & 128) t.fclass = r.str(); if (a & 1 || b & 128) t.size = r.u16() / 20; if (a & 4) t.color = r.rgba(); if (a & 2) t.max = r.u16();
  if (b & 32) { t.align = r.u8(); t.ml = r.u16() / 20; t.mr = r.u16() / 20; t.ind = r.s16() / 20; t.lead = r.s16() / 20; } t.v = r.str(); if (a & 128) t.text = r.str(); return t;
}
function font(r, v, end) {
  const id = r.u16(), f = r.u8(), lang = r.u8(), n0 = r.u8(), name = r.d.toString('utf8', r.p, r.p + n0).replace(/\0+$/, ''); r.p += n0;
  const n = r.u16(), o = { id, kind: 'font', name, bold: f & 1, italic: f >> 1 & 1, em: v === 3 ? 20480 : 1024, glyphs: [] }; if (!n) return o;
  const base = r.p, off = []; for (let i = 0; i <= n; i++) off.push(f & 8 ? r.u32() : r.u16());
  for (let i = 0; i < n; i++) { const q = new Bits(r.d, base + off[i]); o.glyphs.push({ e: records(q, 1)[0].e }); }
  r.p = base + off[n]; r.b = 0; for (let i = 0; i < n; i++) o.glyphs[i].ch = f & 4 ? r.u16() : r.u8();
  if (f & 128) { o.ascent = r.u16(); o.descent = r.u16(); o.leading = r.s16(); for (let i = 0; i < n; i++) o.glyphs[i].adv = r.s16(); for (let i = 0; i < n; i++) r.rect(); const k = r.u16(); o.kern = []; for (let i = 0; i < k; i++) o.kern.push(f & 4 ? [r.u16(), r.u16(), r.s16()] : [r.u8(), r.u8(), r.s16()]); }
  return o;
}
function lossless(r, end, alpha) {
  const id = r.u16(), fmt = r.u8(), w = r.u16(), h = r.u16(), n = fmt === 3 ? r.u8() + 1 : 0, raw = inflateSync(r.d.subarray(r.p, end)), px = Buffer.alloc(w * h * 4, 255); let p = 0;
  if (fmt === 3) { const k = alpha ? 4 : 3, tab = raw.subarray(0, n * k), row = w + 3 & ~3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = raw[n * k + y * row + x] * k, o = (y * w + x) * 4; for (let i = 0; i < k; i++) px[o + i] = tab[c + i]; } }
  else if (fmt === 4) { const row = w * 2 + 3 & ~3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = raw[y * row + x * 2] << 8 | raw[y * row + x * 2 + 1], o = (y * w + x) * 4; px[o] = (v >> 10 & 31) * 255 / 31; px[o + 1] = (v >> 5 & 31) * 255 / 31; px[o + 2] = (v & 31) * 255 / 31; } }
  else for (let o = 0; o < px.length; o += 4, p += 4) { px[o] = raw[p + 1]; px[o + 1] = raw[p + 2]; px[o + 2] = raw[p + 3]; if (alpha) px[o + 3] = raw[p]; }
  if (alpha) for (let o = 0; o < px.length; o += 4) { const a = px[o + 3]; if (a && a < 255) for (let i = 0; i < 3; i++) px[o + i] = Math.min(255, Math.round(px[o + i] * 255 / a)); }     // the file stores colours already multiplied
  return { id, kind: 'pic', w, h, px };
}
function jpeg(r, end, type, table) {
  const id = r.u16(); let n = end - r.p, alpha = null; if (type === 35 || type === 90) n = r.u32(); if (type === 90) r.u16();
  let d = r.d.subarray(r.p, r.p + n); if (r.p + n < end) alpha = inflateSync(r.d.subarray(r.p + n, end));
  if (type === 6 && table) d = Buffer.concat([table.subarray(0, table.length - 2), d.subarray(2)]);
  const bad = Buffer.from([0xff, 0xd9, 0xff, 0xd8]); if (d.subarray(0, 4).equals(bad)) d = d.subarray(4); const i = d.indexOf(bad); if (i > 0 && d[0] === 0xff) d = Buffer.concat([d.subarray(0, i), d.subarray(i + 4)]);
  if (d[0] === 0xff && d[1] !== 0xd8) d = Buffer.concat([Buffer.from([0xff, 0xd8]), d]);
  return { id, kind: 'pic', file: d, alpha };
}
function button(r, end) {
  const id = r.u16(); r.u8(); const at = r.p, off = r.u16(), o = { id, kind: 'button', states: [], on: [] };
  for (;;) { const f = r.u8(); if (!f) break; const s = { st: f & 15, id: r.u16(), d: r.u16(), m: r.matrix(), cx: r.cx(true) }; if (f & 16) s.filters = filters(r); if (f & 32) s.blend = r.u8(); o.states.push(s); }
  if (off) { r.p = at + off; for (;;) { const from = r.p, n = r.u16(), ev = r.u16(), to = n ? from + n : end; o.on.push({ ev, code: r.d.subarray(r.p, to) }); r.p = to; if (!n) break; } } return o;
}
function text(r, v) { const o = { id: r.u16(), kind: 'text', bounds: r.rect(), m: r.matrix(), runs: [] }, gb = r.u8(), ab = r.u8(); let c = [0, 0, 0, 1], x = 0, y = 0, fnt = 0, size = 0;
  for (;;) { const f = r.u8(); if (!f) break; if (f & 8) fnt = r.u16(); if (f & 4) c = v === 2 ? r.rgba() : r.rgb(); if (f & 1) x = r.s16() / 20; if (f & 2) y = r.s16() / 20; if (f & 8) size = r.u16() / 20; const n = r.u8(), g = []; for (let i = 0; i < n; i++) g.push([r.ub(gb), r.sb(ab) / 20]); r.align(); o.runs.push({ font: fnt, size, c, x, y, g }); x += g.reduce((s, q) => s + q[1], 0); } return o; }

export function readSwf(file) {
  const ver = file[3], d = file[0] === 0x43 ? inflateSync(file.subarray(8)) : file.subarray(8), r = new Bits(d), size = r.rect(), rate = r.u8() / 256 + r.u8(), count = r.u16();
  const out = { ver, w: (size[1] - size[0]) / 20, h: (size[3] - size[2]) / 20, x: size[0] / 20, y: size[2] / 20, rate, chars: {}, exports: {}, imports: [], bg: null, unknown: {}, frames: null }; let table = null;
  const timeline = (end) => {
    const frames = []; let f = { ops: [] };
    while (r.p + 2 <= end) {
      r.align(); const h = r.u16(), t = h >> 6; let n = h & 63; if (n === 63) n = r.u32(); const to = r.p + n, add = (c) => { out.chars[c.id] = c; };
      switch (t) {
        case 0: r.p = to; return frames;
        case 1: frames.push(f); f = { ops: [] }; break;
        case 43: f.label = r.str(); break;
        case 4: case 26: case 70: f.ops.push(place(r, t, ver)); break;
        case 5: r.u16(); f.ops.push({ rm: r.u16() }); break; case 28: f.ops.push({ rm: r.u16() }); break;
        case 12: f.ops.push({ code: d.subarray(r.p, to) }); break; case 59: f.ops.push({ init: r.u16(), code: d.subarray(r.p, to) }); break;
        case 2: add(shape(r, 1)); break; case 22: add(shape(r, 2)); break; case 32: add(shape(r, 3)); break; case 83: add(shape(r, 4)); break;
        case 46: add(morph(r, 1)); break; case 84: add(morph(r, 2)); break;
        case 39: { const id = r.u16(), k = r.u16(); add({ id, kind: 'clip', frames: timeline(to), total: k }); break; }
        case 37: add(edit(r)); break; case 48: add(font(r, 2, to)); break; case 75: add(font(r, 3, to)); break; case 11: add(text(r, 1)); break; case 33: add(text(r, 2)); break;
        case 8: table = d.subarray(r.p, to); break; case 6: case 21: case 35: case 90: add(jpeg(r, to, t, table)); break; case 20: add(lossless(r, to, false)); break; case 36: add(lossless(r, to, true)); break;
        case 34: add(button(r, to)); break; case 56: for (let k = r.u16(); k--;) { const id = r.u16(); out.exports[r.str()] = id; } break;
        case 57: case 71: { const url = r.str(); if (t === 71) r.u16(); for (let k = r.u16(); k--;) { const id = r.u16(); out.imports.push({ url, id, name: r.str() }); } break; }
        case 78: { const id = r.u16(); (out.grids ??= {})[id] = r.rect().map((x) => x / 20); break; }
        case 9: out.bg = r.rgb(); break;
        case 69: case 77: case 73: case 88: case 24: case 64: case 58: case 65: case 74: case 76: case 41: case 63: break;
        default: out.unknown[t] = (out.unknown[t] ?? 0) + 1;
      }
      r.p = to; r.b = 0;
    }
    if (f.ops.length) frames.push(f); return frames;
  };
  out.frames = timeline(d.length); return out;
}
