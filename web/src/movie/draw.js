// Draws the stage of one window on a canvas. Nothing is drawn unless something changed (see player.js).
import { at, inv, mul } from './stage.js';
import { shift } from './text.js';

const css = (c, cx) => { if (!cx) return `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`; const v = (i) => Math.max(0, Math.min(255, Math.round(c[i] * cx[i] + cx[4 + i]))); return `rgba(${v(0)},${v(1)},${v(2)},${Math.max(0, Math.min(1, c[3] * cx[3] + cx[7] / 255))})`; };
// how one direction of a scaling grid moves: the ends keep their size, the middle takes the rest
const along = (lo, hi, g0, g1, z) => { g0 = Math.min(Math.max(g0, lo), hi); g1 = Math.min(Math.max(g1, lo), hi); let a = (g0 - lo) / z, c = (hi - g1) / z; const whole = hi - lo; if (a + c > whole) { const r = whole / (a + c); a *= r; c *= r; } const p = lo + a, q = hi - c; return { cuts: [g0, g1], f: (v) => (v <= g0 ? (g0 > lo ? lo + (v - lo) * a / (g0 - lo) : v) : v >= g1 ? (hi > g1 ? hi - (hi - v) * c / (hi - g1) : v) : p + (v - g0) * (q - p) / (g1 - g0)) }; };
export const blendCx = (p, c) => (!p ? c : !c ? p : [p[0] * c[0], p[1] * c[1], p[2] * c[2], p[3] * c[3], p[0] * c[4] + p[4], p[1] * c[5] + p[5], p[2] * c[6] + p[6], p[3] * c[7] + p[7]]);
const plainCx = (c) => !c || (c[0] === 1 && c[1] === 1 && c[2] === 1 && !c[4] && !c[5] && !c[6] && !c[7]);
const MIX = { 3: 'multiply', 4: 'screen', 5: 'lighten', 6: 'darken', 7: 'difference', 8: 'lighter', 11: 'destination-in', 12: 'destination-out', 13: 'overlay', 14: 'hard-light' };
// Pieces cut from one picture meet on whole pixels of the screen: between two pixels both edges would be half see-through, which shows as a thin line.
const whole = (r, cut, m) => r.map((v, i) => { const z = m[i < 2 ? 0 : 3], o = m[i < 2 ? 4 : 5]; return cut[i] && z ? (Math.round(v * z + o) - o) / z : v; });
const surface = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const test = surface(1, 1).getContext('2d');
const path = (f) => (f.path ??= new Path2D(f.p)), matrix = (m) => new DOMMatrix(m);

// ---- pictures in other colours, kept for as long as they are used often ----
const tints = new Map();
function tinted(pic, cx) {
  const q = (v, n) => Math.round(v * n) / n, k = [q(cx[0], 32), q(cx[1], 32), q(cx[2], 32), q(cx[4], 0.25), q(cx[5], 0.25), q(cx[6], 0.25), q(cx[7], 0.25)]; pic.key ??= ++keys; const key = pic.key + ':' + k; let c = tints.get(key);
  if (c) { tints.delete(key); tints.set(key, c); return c; }
  c = surface(pic.width, pic.height); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(pic, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { p[i] = p[i] * k[0] + k[3]; p[i + 1] = p[i + 1] * k[1] + k[4]; p[i + 2] = p[i + 2] * k[2] + k[5]; if (k[6]) p[i + 3] += k[6]; }
  g.putImageData(d, 0, 0); tints.set(key, c); if (tints.size > 300) tints.delete(tints.keys().next().value); return c;
}
let keys = 0;

export class Draw {
  constructor(player) { this.player = player; this.offX = this.offY = 0; }      // off: where the picture being drawn begins, when it is not the window itself
  inShape(s, movie, x, y) { test.setTransform(1, 0, 0, 1, 0, 0); for (const f of s.fills) { if (f.rect ? x >= f.rect[0] && x <= f.rect[1] && y >= f.rect[2] && y <= f.rect[3] : test.isPointInPath(path(f), x, y, 'evenodd')) return true; } for (const l of s.lines) { test.lineWidth = Math.max(l.w, 1); if (test.isPointInStroke(path(l), x, y)) return true; } return false; }

  all(g, base) { this.scale = Math.hypot(base[0], base[1]); this.node(g, this.player.root, base, null); }
  // Makes the slow things a drawing needs (glows, coloured pictures, laid out text) beforehand, until the time is up; they are kept, so the
  // next call goes on where this one stopped. True once all are there.
  warm(until) { this.scale = Math.hypot(this.player.base[0], this.player.base[1]); return this.warmNode(this.player.root, this.player.base, null, until); }
  warmNode(k, m, cx, until) {
    if (!k.visible || k.maskFor || k.clipTo) return true; cx = blendCx(cx, k.cx); if (cx && cx[3] <= 0 && cx[7] <= 0) return true; const late = () => performance.now() > until;
    const tint = (s) => { if (s && !plainCx(cx)) for (const f of s.fills) if (f.b !== undefined) { const pic = k.movie.pics.get(f.b); if (pic) tinted(pic, cx); if (late()) return false; } return true; };
    if (k.kind === 'shape') return tint(k.look); if (k.kind === 'field') { if (k.plain) { for (const q of k.lay().lines) q.runs ??= sets(q, this.player.font); } return !late(); }
    if (!tint(k.art)) return false; if (k.kids) for (const c of k.kids) if (!this.warmNode(c, mul(m, c.m), cx, until)) return false;
    if (k.filters) { this.soft(k, m, cx); return !late(); } return true;
  }
  node(g, k, m, cx) {
    if (!k.visible || k.maskFor) return; cx = blendCx(cx, k.cx); if (cx && cx[3] <= 0 && cx[7] <= 0) return;
    const mix = MIX[k.blend], cut = k.mask && !k.mask.gone; if (mix || cut) g.save();
    if (cut) { g.setTransform(1, 0, 0, 1, 0, 0); g.clip(this.outline(k.mask, mul([1, 0, 0, 1, -this.offX, -this.offY], mul(this.player.base, k.mask.toStage())))); } if (mix) g.globalCompositeOperation = mix;
    if (k.filters) this.filtered(g, k, m, cx); else this.inside(g, k, m, cx);
    if (mix || cut) g.restore();
  }
  inside(g, k, m, cx) {
    if (k.kind === 'shape') return this.shape(g, k.look, k.movie, m, cx); if (k.kind === 'field') return this.field(g, k, m, cx); if (k.kind === 'text') return this.letters(g, k, m, cx);
    if (k.art) this.shape(g, k.art, k.movie, m, cx); if (k.picture) this.image(g, k.picture, m, cx);
    let to = 0; const grid = k.def.grid, t = grid && k.turn(), nine = grid && (Math.abs(t.sx - 100) > 0.5 || Math.abs(t.sy - 100) > 0.5) ? { grid, sx: Math.abs(t.sx / 100) || 1, sy: Math.abs(t.sy / 100) || 1, b: k.bounds() } : null;
    for (const c of k.kids) {
      if (to && c.depth > to) { g.restore(); to = 0; } if (c.clipTo) { if (to) g.restore(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clip(this.outline(c, mul(m, c.m))); to = c.clipTo; continue; }
      const in_ = nine && this.wrapped(c, nine);
      if (in_) this.shape(g, this.nine(in_, nine, mul(c.m, in_.m)), in_.movie, m, blendCx(blendCx(cx, c.cx), in_.cx));
      else if (nine && c.kind === 'shape' && c.visible && !c.m[1] && !c.m[2] && !c.maskFor) this.shape(g, this.nine(c, nine), c.movie, m, blendCx(cx, c.cx)); else this.node(g, c, mul(m, nine && c.kind === 'clip' ? this.within(c, nine) : c.m), cx);
    } if (to) g.restore();
  }
  outline(k, m, out = new Path2D()) {
    const add = (s) => { for (const f of s.fills) out.addPath(path(f), matrix(m)); };
    if (k.kind === 'shape') add(k.look); else if (k.kind === 'field') { const r = new Path2D(); r.rect(...k.box); out.addPath(r, matrix(m)); } else if (k.kids) { if (k.art) add(k.art); if (k.picture) { const r = new Path2D(); r.rect(0, 0, k.picture.width, k.picture.height); out.addPath(r, matrix(m)); } for (const c of k.kids) this.outline(c, mul(m, c.m), out); } return out;
  }
  paint(g, cx, colour) { if (colour) { g.globalAlpha = 1; return css(colour, cx); } g.globalAlpha = cx ? Math.max(0, Math.min(1, cx[3])) : 1; return null; }
  shape(g, s, movie, m, cx) {
    if (!s) return; g.setTransform(...m);
    for (const f of s.fills) {
      if (f.c) { g.fillStyle = this.paint(g, cx, f.c); g.fill(path(f), 'evenodd'); }
      else if (f.b !== undefined) {
        let pic = movie.pics.get(f.b); if (!pic) continue; this.paint(g, cx); if (!plainCx(cx)) pic = tinted(pic, cx);
        const r = f.rect; if (r && !f.rep && !f.m[1] && !f.m[2]) { const [a, , , d, x, y] = f.m, W = pic.width, H = pic.height; let u0 = (r[0] - x) / a, u1 = (r[1] - x) / a, v0 = (r[2] - y) / d, v1 = (r[3] - y) / d; if (a > 0 && d > 0 && u1 > u0 && v1 > v0) { u0 = Math.max(u0, 0); v0 = Math.max(v0, 0); u1 = Math.min(u1, W); v1 = Math.min(v1, H); const near = (v, n) => (Math.abs(v - n) < 0.6 ? n : v); u0 = near(u0, 0); v0 = near(v0, 0); u1 = near(u1, W); v1 = near(v1, H); if (u1 > u0 && v1 > v0) { const [x0, x1, y0, y1] = f.cut && !m[1] && !m[2] ? whole(r, f.cut, m) : r; g.drawImage(pic, u0, v0, u1 - u0, v1 - v0, x0, y0, x1 - x0, y1 - y0); } continue; } }
        const p = g.createPattern(pic, f.rep ? 'repeat' : 'no-repeat'); p.setTransform(matrix(f.m)); g.fillStyle = p; g.fill(path(f), 'evenodd');
      } else if (f.g) { g.globalAlpha = 1; const q = f.g === 'l' ? g.createLinearGradient(-819.2, 0, 819.2, 0) : g.createRadialGradient((f.focal ?? 0) * 819.2, 0, 0, 0, 0, 819.2); for (const [i, [o, c]] of f.stops.entries()) if (!i || i < f.stops.length - 1 || o !== f.stops[i - 1][0]) q.addColorStop(Math.min(1, Math.max(0, o)), css(c, cx)); g.save(); g.clip(path(f), 'evenodd'); g.transform(...f.m); g.fillStyle = q; const i = inv(f.m), b = s.bounds, c = [[b[0], b[2]], [b[1], b[2]], [b[0], b[3]], [b[1], b[3]]].map(([x, y]) => at(i, x, y)), X = c.map((v) => v[0]), Y = c.map((v) => v[1]); g.fillRect(Math.min(...X), Math.min(...Y), Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)); g.restore(); }
    }
    for (const l of s.lines) { g.strokeStyle = this.paint(g, cx, l.c ?? [0, 0, 0, 1]); g.lineWidth = Math.max(l.w, 1 / (Math.hypot(m[0], m[1]) || 1)); g.lineCap = l.cap === 1 ? 'butt' : l.cap === 2 ? 'square' : 'round'; g.lineJoin = l.join === 1 ? 'bevel' : l.join === 2 ? 'miter' : 'round'; g.stroke(path(l)); }
  }
  image(g, pic, m, cx) { g.setTransform(...m); this.paint(g, cx); g.drawImage(plainCx(cx) ? pic : tinted(pic, cx), 0, 0); }

  // A clip inside such a part that lies below or beside the middle moves with that end and keeps its size, like the pointer under the menu.
  within(c, { grid, sx, sy, b }) {
    const e = c.bounds(c.m), end = (lo, hi, g0, g1) => hi <= g0 || lo >= g1; if (!(e[1] > e[0]) || !(e[3] > e[2]) || !end(e[0], e[1], grid[0], grid[1]) || !end(e[2], e[3], grid[2], grid[3])) return c.m;
    const X = along(b[0], b[1], grid[0], grid[1], sx).f, Y = along(b[2], b[3], grid[2], grid[3], sy).f, x = X(e[0]), y = Y(e[2]), zx = (X(e[1]) - x) / (e[1] - e[0]), zy = (Y(e[3]) - y) / (e[3] - e[2]);
    return mul([zx, 0, 0, zy, x - e[0] * zx, y - e[2] * zy], c.m);
  }
  // The picture of such a part may lie in a clip of its own that holds nothing else, like that of the scroll bars' handle: the grid counts for it all the same.
  wrapped(c, nine) {
    if (c.kind !== 'clip' || !c.visible || c.maskFor || c.mask || c.filters || MIX[c.blend] || c.art || c.picture || c.def.grid || c.kids?.length !== 1) return null;
    const k = c.kids[0]; return k.kind === 'shape' && k.visible && !k.maskFor && !k.clipTo && !c.m[1] && !c.m[2] && !k.m[1] && !k.m[2] && c.m[0] * k.m[0] > 0 && c.m[3] * k.m[3] > 0 && this.within(c, nine) === c.m ? k : null;
  }
  // Parts marked with a "scaling grid": the ends keep their size and only the middle stretches.
  nine(k, { grid, sx, sy, b }, m = k.m) {
    const s = k.look, key = [k.def.id, k.ratio, sx.toFixed(4), sy.toFixed(4), b, m].join(); if (k.nineKey === key) return k.nineLook;
    const X = along(b[0], b[1], grid[0], grid[1], sx), Y = along(b[2], b[3], grid[2], grid[3], sy), px = (x) => X.f(x * m[0] + m[4]), py = (y) => Y.f(y * m[3] + m[5]), fills = [];
    const line = (r0, r1, cuts, a, o) => { const l = [r0, ...cuts.map((c) => (c - o) / a).filter((c) => c > r0 && c < r1), r1]; return l.slice(1).map((v, i) => [l[i], v]); };
    for (const f of s.fills) {
      if (f.b !== undefined && f.rect && !f.m[1] && !f.m[2] && !f.rep) { for (const [y0, y1] of line(f.rect[2], f.rect[3], Y.cuts, m[3], m[5])) for (const [x0, x1] of line(f.rect[0], f.rect[1], X.cuts, m[0], m[4])) { const q = [px(x0), px(x1), py(y0), py(y1)]; let a = (q[1] - q[0]) / (x1 - x0), d = (q[3] - q[2]) / (y1 - y0), ox = x0, oy = y0;
        // a middle squeezed to a sliver: shows a piece of it at its own size, as shrinking it that much smears the edge lines away
        const w = 1 / sx, h = 1 / sy; if (a > 0 && a < w * 0.5) { ox = (x0 + x1 - (q[1] - q[0]) / w) / 2; a = w; } if (d > 0 && d < h * 0.5) { oy = (y0 + y1 - (q[3] - q[2]) / h) / 2; d = h; }
        if (a > 0 && d > 0) fills.push({ b: f.b, m: [f.m[0] * a, 0, 0, f.m[3] * d, q[0] + (f.m[4] - ox) * a, q[2] + (f.m[5] - oy) * d], rect: q, cut: [x0 > f.rect[0], x1 < f.rect[1], y0 > f.rect[2], y1 < f.rect[3]] }); } }
      else fills.push({ ...f, path: undefined, rect: undefined, p: bend(f.p, px, py) });
    }
    k.nineKey = key; return k.nineLook = { bounds: s.bounds, fills, lines: s.lines.map((l) => ({ ...l, path: undefined, p: bend(l.p, px, py), w: l.w / Math.sqrt(sx * sy) })) };
  }

  // ---- text ----
  field(g, k, m, cx) {
    const l = k.lay(), [x, y, w, h] = k.box, p = this.player, font = p.font; g.setTransform(...m); g.globalAlpha = 1;
    if (k.back) { g.fillStyle = css(k.backColor, cx); g.fillRect(x, y, w, h); } if (k.border) { g.strokeStyle = css(k.borderColor, cx); g.lineWidth = 1 / (Math.hypot(m[0], m[1]) || 1); g.strokeRect(x, y, w, h); }
    const first = Math.min(k.scroll, l.lines.length) - 1, last = first + k.shown(), up = l.lines[first].y, top = y + 2 + k.top() - up, focus = p.focus === k && p.active, a = Math.min(k.from, k.to), b = Math.max(k.from, k.to); let clip = false;
    if (k.auto === 'none' && (l.w > w - 3 || l.h > h)) { clip = true; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); }
    if (focus && k.input && k.auto === 'none' && !k.multi) { const L = l.lines[0], c = L.letters.find((q) => q.i >= k.to), cxp = c ? c.x : L.w; if (cxp - k.hscroll > w - 6) k.hscroll = cxp - w + 6; else if (cxp < k.hscroll) k.hscroll = Math.max(0, cxp - 10); }
    for (let i = first; i < last && i < l.lines.length; i++) {
      const q = l.lines[i], left = x + 2 + shift(q, w - 4) - k.hscroll;
      if (focus && b > a) { g.fillStyle = css([0, 0, 0, 1], cx); for (const c of q.letters) if (c.i >= a && c.i < b) g.fillRect(left + c.x, top + q.y, c.w, q.h); }
      q.runs ??= sets(q, font); for (const r of q.runs) { g.fillStyle = css(r.f.color, cx); g.setTransform(...mul(m, [1, 0, 0, 1, left, top + q.y + q.asc])); g.fill(r.path); if (r.f.u) g.fillRect(r.x, 1, r.w, Math.max(r.f.size / 16, 0.6)); } g.setTransform(...m);
      if (focus && k.input && a === b && p.blink && k.to >= q.from && (k.to < q.to || q.para && k.to <= q.to)) { const c = q.letters.find((z) => z.i >= k.to); g.fillStyle = css((q.letters.at(-1)?.f ?? k.base).color, cx); g.fillRect(left + (c ? c.x : q.w), top + q.y, 1 / this.scale, q.h); }
    } if (clip) g.restore();
  }
  letters(g, k, m, cx) { const font = this.player.font; m = mul(m, k.def.m); for (const r of k.def.runs) { let x = r.x; g.fillStyle = css(r.c, cx); g.globalAlpha = 1; const f = k.movie.fonts.get(r.font) ?? font, z = r.size / f.em; for (const [i, a] of r.g) { const p = f.list[i]; if (p) { g.setTransform(...mul(m, [z, 0, 0, z, x, r.y])); g.fill(p); } x += a; } } }

  // ---- glow, shadow, blur ----
  filtered(g, k, m, cx) { const s = this.soft(k, m, cx); if (!s) return; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(s.now, s.x, s.y); }
  soft(k, m, cx) {
    const z = Math.hypot(m[0], m[1]) || 1, zy = Math.hypot(m[2], m[3]) || 1; let pad = 2; for (const f of k.filters) pad = Math.max(pad, (Math.max(f.bx ?? 0, f.by ?? 0) * 1.5 + Math.abs(f.d ?? 0)) * Math.max(z, zy) + 2);
    const b = k.bounds(m); if (!(b[1] > b[0])) return; const W = this.player.canvas.width, H = this.player.canvas.height, x0 = Math.floor(Math.max(b[0] - pad, -pad * 2)), y0 = Math.floor(Math.max(b[2] - pad, -pad * 2)), x1 = Math.ceil(Math.min(b[1] + pad, W + pad * 2)), y1 = Math.ceil(Math.min(b[3] + pad, H + pad * 2)); if (x1 <= x0 || y1 <= y0) return;
    const key = [k.v, m[0], m[1], m[2], m[3], m[4] - x0, m[5] - y0, x1 - x0, y1 - y0, cx].join(); let s = k.soft;
    if (s?.key !== key) {
      const own = surface(x1 - x0, y1 - y0), q = own.getContext('2d'); this.offX += x0; this.offY += y0; this.inside(q, k, mul([1, 0, 0, 1, -x0, -y0], m), cx); this.offX -= x0; this.offY -= y0; let now = own;
      for (const f of k.filters) {
        const out = surface(own.width, own.height), o = out.getContext('2d'), passes = Math.max(f.f & 31, 1), blur = (f.bx + f.by) / 2 * Math.max(z, zy) * 0.58 * Math.sqrt(Math.min(passes, 3));
        if (f.t === 'color') { q.setTransform(1, 0, 0, 1, 0, 0); const n = now.getContext('2d'), d = n.getImageData(0, 0, own.width, own.height), p = d.data, M = f.m; for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const [r, gg, bb, a] = [p[i], p[i + 1], p[i + 2], p[i + 3]]; for (let c = 0; c < 4; c++) p[i + c] = r * M[c * 5] + gg * M[c * 5 + 1] + bb * M[c * 5 + 2] + a * M[c * 5 + 3] + M[c * 5 + 4]; } o.putImageData(d, 0, 0); now = out; continue; }
        if (f.t === 'blur') { o.filter = `blur(${blur / 2}px)`; o.drawImage(now, 0, 0); now = out; continue; }
        if ((f.t !== 'glow' && f.t !== 'shadow') || f.f & 128) continue;       // glows inside the letters are left out
        const far = 20000, dx = f.t === 'shadow' ? Math.cos(f.a) * f.d * z : 0, dy = f.t === 'shadow' ? Math.sin(f.a) * f.d * zy : 0; o.save(); o.shadowColor = css(f.c, cx ? [1, 1, 1, cx[3], 0, 0, 0, 0] : null); o.shadowBlur = blur; o.shadowOffsetX = far + dx; o.shadowOffsetY = dy;
        for (let n = Math.min(f.k, 6); n > 0; n--) { o.globalAlpha = Math.min(n, 1); o.drawImage(now, -far, 0); } o.restore(); if (f.f & 64) o.globalCompositeOperation = 'destination-out'; o.drawImage(now, 0, 0); now = out;
      } s = k.soft = { key, now };
    } s.x = x0; s.y = y0; return s;
  }

  // What code draws itself with lineTo() and the like; looks like any other shape afterwards.
  canvasArt() {
    const a = { bounds: null, fills: [], lines: [] }; let f = null, l = null, x = 0, y = 0;
    const see = (X, Y) => { const b = a.bounds ??= [X, X, Y, Y]; b[0] = Math.min(b[0], X); b[1] = Math.max(b[1], X); b[2] = Math.min(b[2], Y); b[3] = Math.max(b[3], Y); }, both = (s) => { for (const t of [f, l]) if (t) { t.p += s; t.path = undefined; } }, go = () => `M${x} ${y}`;
    const hiddenOnes = { fill(c, al) { f = { p: go(), c: [...c.slice(0, 3), al] }; a.fills.push(f); }, end() { f = null; }, move(X, Y) { x = X; y = Y; both(go()); }, line(X, Y) { see(x, y); see(X, Y); x = X; y = Y; both(`L${X} ${Y}`); }, curve(A, B, X, Y) { see(x, y); see(A, B); see(X, Y); x = X; y = Y; both(`Q${A} ${B} ${X} ${Y}`); },
      pen(w, c, al) { if (w === null) { l = null; return; } l = { p: go(), w, c: [...c.slice(0, 3), al], cap: 0, join: 0 }; a.lines.push(l); }, gradient(t, cs, as, rs, m) { const v = m ?? {}, M = v.matrixType === 'box' ? [v.w / 1638.4, 0, 0, v.h / 1638.4, v.x + v.w / 2, v.y + v.h / 2] : [v.a ?? 0.1, v.b ?? 0, v.c ?? 0, v.d ?? 0.1, v.tx ?? 0, v.ty ?? 0]; if (v.matrixType === 'box' && v.r) { const c = Math.cos(v.r), s = Math.sin(v.r); M[1] = M[3] * s; M[2] = -M[0] * s; M[0] *= c; M[3] *= c; }
        f = { p: go(), g: t === 'radial' ? 'r' : 'l', m: M, stops: cs.map((c, i) => [rs[i] / 255, [c >> 16 & 255, c >> 8 & 255, c & 255, as[i] / 100]]) }; a.fills.push(f); } };
    for (const [n, v] of Object.entries(hiddenOnes)) Object.defineProperty(a, n, { value: v }); return a;
  }
}
const bend = (p, fx, fy) => p.replace(/([MLQ])([^MLQZ]*)/g, (_, c, n) => c + n.trim().split(/[ ,]+/).map((v, i) => (i % 2 ? fy(+v) : fx(+v)).toFixed(3)).join(' '));
function sets(q, font) { const out = []; let r = null; for (const c of q.letters) { if (!r || r.f !== c.f) out.push(r = { f: c.f, path: new Path2D(), x: c.x, w: 0 }); r.w = c.x + c.w - r.x; const p = font.glyphs.get(c.ch); if (p) { const z = q.asc / (font.ascent / font.em) / Math.max(...q.letters.map((l) => l.f.size)) * c.f.size / font.em; r.path.addPath(p, matrix([z, 0, 0, z, c.x, 0])); } } return out; }
