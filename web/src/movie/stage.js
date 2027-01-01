// What is on the stage: clips with their frames, shapes, text fields and buttons, and how the original player moved them along.
import { access, hide } from './values.js';
import { cut, fromHtml, hex, join, layout, rgb, shift, toHtml } from './text.js';

export const mul = (p, q) => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
export const inv = (m) => { const d = m[0] * m[3] - m[1] * m[2] || 1e-12; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
export const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const grow = (b, m, r) => { for (const [x, y] of [[r[0], r[2]], [r[1], r[2]], [r[0], r[3]], [r[1], r[3]]]) { const [X, Y] = at(m, x, y); if (X < b[0]) b[0] = X; if (X > b[1]) b[1] = X; if (Y < b[2]) b[2] = Y; if (Y > b[3]) b[3] = Y; } };
const ONE = [1, 0, 0, 1, 0, 0], NEW = () => [Infinity, -Infinity, Infinity, -Infinity], RAD = Math.PI / 180;
const HANDLERS = ['onPress', 'onRelease', 'onRollOver', 'onRollOut', 'onReleaseOutside', 'onDragOver', 'onDragOut'];
const EV = { load: 1, enterFrame: 2, unload: 4, mouseMove: 8, mouseDown: 16, mouseUp: 32, keyDown: 64, keyUp: 128, data: 256, press: 0x400, release: 0x800, releaseOutside: 0x1000, rollOver: 0x2000, rollOut: 0x4000, dragOver: 0x8000, dragOut: 0x10000, construct: 0x40000, initialize: 0x200 };
const handler = (n) => 'on' + n[0].toUpperCase() + n.slice(1);

export class Node {
  constructor(player, def, movie, kind) {
    Object.assign(this, { player, def, movie, kind, parent: null, depth: 0, name: '', m: ONE.slice(), cx: null, visible: true, blend: 1, filters: null, clipTo: 0, mask: null, maskFor: null, gone: false, mine: false, turned: null, v: 0, frameAt: 0, tl: false, o: null, on: null });
  }
  // Some parts of some windows are taken out for good (tools/currency.mjs): whatever the window's code says, they neither show nor take clicks.
  get visible() { return this.isVisible && !(this.movie?.without && this.name && this.movie.without.includes(this.name)); }
  set visible(v) { this.isVisible = v; }
  touch() { this.player.dirty = true; for (let n = this; n; n = n.parent) n.v++; }
  root() { let n = this; while (n.parent && !n.isRoot) n = n.parent; return n; }
  path() { return this.parent ? this.parent.path() + '.' + this.name : '_level0'; }
  slash() { return this.parent ? (this.parent.parent ? this.parent.slash() : '') + '/' + this.name : '/'; }
  toStage() { let m = this.m; for (let n = this.parent; n; n = n.parent) m = mul(n.m, m); return m; }
  // position, size and turn are kept as the numbers the code set, since they cannot all be read back from the matrix
  turn() { if (!this.turned) { const [a, b, c, d] = this.m, r1 = Math.atan2(b, a), r2 = Math.atan2(-c, d); this.turned = { sx: Math.hypot(a, b) * 100, sy: Math.hypot(c, d) * 100, r: r1 / RAD, skew: r2 - r1 }; if (Math.abs(this.turned.skew) > Math.PI / 2 + 0.01 && Math.abs(Math.sin(this.turned.skew)) < 1e-3) { this.turned.skew = 0; this.turned.sy *= -1; } } return this.turned; }
  retune() { const { sx, sy, r, skew } = this.turned, a = r * RAD, b = a + skew; this.m = [Math.cos(a) * sx / 100, Math.sin(a) * sx / 100, -Math.sin(b) * sy / 100, Math.cos(b) * sy / 100, this.m[4], this.m[5]]; this.mine = true; this.touch(); }
  setMatrix(m) { this.m = m.slice(); this.turned = null; this.touch(); }
  own() { return null; }                                   // its own drawing as [left, right, top, bottom]
  bounds(m = ONE, b = NEW()) { const r = this.own(); if (r && r[1] >= r[0]) grow(b, m, r); return b; }
  hits(x, y, m, shape) { const r = this.own(); if (!r) return false; const [X, Y] = at(inv(m), x, y); return X >= r[0] && X <= r[1] && Y >= r[2] && Y <= r[3]; }
  leave() { this.parent?.drop(this); }
}

export class Shape extends Node {
  constructor(p, def, movie) { super(p, def, movie, 'shape'); this.ratio = 0; }
  get look() { return this.def.kind === 'morph' ? this.def.at[this.ratio] ?? this.def.at[0] : this.def; }
  own() { return this.look?.bounds; }
  hits(x, y, m) { return super.hits(x, y, m) && this.player.draw.inShape(this.look, this.movie, ...at(inv(m), x, y)); }
}
export class Letters extends Node { constructor(p, def, movie) { super(p, def, movie, 'text'); } own() { return this.def.bounds; } }

export class Field extends Node {
  constructor(p, def, movie) {
    super(p, def, movie, 'field'); const [l, r, t, b] = def.bounds;
    Object.assign(this, { box: [l, t, r - l, b - t], html: !!def.html, multi: def.multi | 0, wrap: def.wrap | 0, input: !def.ro, selectable: !def.nosel, password: !!def.pass, auto: 'none', max: def.max ?? null, border: !!def.border, back: false, backColor: [255, 255, 255, 1], borderColor: [0, 0, 0, 1], scroll: 1, hscroll: 0, vAlign: 'none', fit: 'none', from: 0, to: 0, laid: null, restrict: null, bound: null,
      base: { size: def.size ?? 12, color: def.color ?? [0, 0, 0, 1], align: def.align ?? 0, lead: def.lead ?? 0, ml: def.ml ?? 0, mr: def.mr ?? 0, ind: def.ind ?? 0 } });
    if (def.auto) this.auto = ['left', 'right', 'center'][this.base.align] ?? 'left';
    const say = p.words(def.text ?? ''); this.runs = def.html ? fromHtml(say, this.base) : say ? [[say.replace(/\r\n?/g, '\n'), this.base]] : [];
  }
  get plain() { return this.runs.map((r) => r[0]).join(''); }
  put(runs) { this.runs = runs; this.again(); }
  setText(s) { s = s.replace(/\r\n?/g, '\n').replace(/^(\w+)##Unknown$/, (_, k) => this.player.words('S##' + k)); const f = this.runs[0]?.[1] ?? this.base; this.put(s ? [[s, this.html ? f : this.base]] : []); }
  setHtml(s) { if (this.html) this.put(fromHtml(s, this.base)); else this.setText(s); }
  again() { this.laid = null; if (this.multi) this.player.fresh.add(this); if (this.auto !== 'none') this.resize(); this.touch(); }
  lay() {
    if (this.laid) return this.laid; if (this.multi) this.player.fresh.add(this); const { wide, high } = { wide: this.box[2] - 4, high: this.box[3] - 4 }, font = this.player.font, runs = this.password ? this.runs.map(([t, f]) => ['*'.repeat(t.length), f]) : this.runs;
    const go = (scale) => layout(runs, font, { wide, wrap: this.wrap && !(this.auto !== 'none' && !this.wrap), multi: this.multi, base: this.base, scale }); let l = go(1);
    if (this.fit === 'shrink' && this.auto === 'none') for (let k = 0.95; k > 0.3 && (l.h > high + 1 || l.w > wide + 1); k -= 0.05) l = go(k);
    else if (this.fit === 'fit' && this.auto === 'none') { const over = (q) => q.h > high + 1 || q.w > wide + 1; let k = 1; if (over(l)) while (k > 0.3 && over(l)) l = go(k -= 0.05); }
    return this.laid = l;
  }
  resize() { const l = this.lay(), w = this.box[2]; if (!this.wrap) { const n = l.w + 4; if (this.auto === 'center') this.box[0] += (w - n) / 2; else if (this.auto === 'right') this.box[0] += w - n; this.box[2] = n; this.laid = null; } this.box[3] = this.lay().h + 4; }
  own() { return [this.box[0], this.box[0] + this.box[2], this.box[1], this.box[1] + this.box[3]]; }
  top() { const l = this.lay(), room = this.box[3] - 4 - l.h; if (this.auto !== 'none') return 0; return this.vAlign === 'center' ? Math.max(room / 2, 0) : this.vAlign === 'bottom' ? Math.max(room, 0) : 0; }
  shown() { const l = this.lay(); let y = 0, n = 0; for (let i = this.scroll - 1; i < l.lines.length; i++) { y += l.lines[i].h; if (y > this.box[3] - 4 + 1 && n) break; n++; y += l.lines[i].lead; } return Math.max(n, 1); }
  maxScroll() { const l = this.lay().lines, high = this.box[3] - 4 + 1; let y = 0, i = l.length; while (i > 0) { y += l[i - 1].h; if (y > high) break; y += i > 1 ? l[i - 2].lead : 0; i--; } return Math.min(i + 1, l.length); }
  setScroll(n) { n = Math.max(1, Math.min(Math.trunc(n) || 1, this.maxScroll())); if (n !== this.scroll) { this.scroll = n; this.touch(); this.player.R.cm(this.o, 'broadcastMessage', 'onScroller', this.o); } }
  spot(x, y) { const l = this.lay(), top = l.lines[this.scroll - 1]?.y ?? 0; y -= this.box[1] + 2 + this.top() - top; x -= this.box[0] + 2 - this.hscroll; let line = l.lines.find((q) => y < q.y + q.h + q.lead) ?? l.lines.at(-1); x -= shift(line, this.box[2] - 4); for (const c of line.letters) if (x < c.x + c.w / 2) return c.i; return line.to; }
  linkAt(x, y) { const l = this.lay(), top = l.lines[this.scroll - 1]?.y ?? 0; y -= this.box[1] + 2 + this.top() - top; x -= this.box[0] + 2; for (const q of l.lines) if (y >= q.y && y < q.y + q.h) { const s = shift(q, this.box[2] - 4); return q.letters.find((c) => x >= s + c.x && x < s + c.x + c.w)?.f.url ?? null; } return null; }
  replace(a, b, s, f) { const n = this.plain.length; f ??= cut(this.runs, Math.max(a - 1, 0), Math.max(a, 1))[0]?.[1] ?? this.base; this.put(join(cut(this.runs, 0, a), s ? [[s, f]] : [], cut(this.runs, b, n))); }
}

export class Clip extends Node {
  constructor(p, def, movie) {
    super(p, def, movie, 'clip'); Object.assign(this, { kids: [], frame: 0, playing: true, ready: false, art: null, down: false, drag: null, Z: null, isRoot: false, picture: null, loads: 0, bytes: def.bytes ?? 1000, seen: new Set() });
  }
  get total() { return Math.max(this.def.total ?? this.def.frames.length, 1); }
  own() { return this.art?.bounds ?? (this.picture ? [0, this.picture.width, 0, this.picture.height] : null); }
  bounds(m = ONE, b = NEW()) { super.bounds(m, b); for (const k of this.kids) k.bounds(mul(m, k.m), b); return b; }
  hits(x, y, m, shape) {
    if (this.picture && super.hits(x, y, m)) return true; if (this.art && super.hits(x, y, m) && this.player.draw.inShape(this.art, this.movie, ...at(inv(m), x, y))) return true;
    let to = 0, open = true; for (const k of this.kids) { if (k.clipTo) { to = k.clipTo; open = k.hits(x, y, mul(m, k.m), shape); continue; } if (to && k.depth > to) { to = 0; open = true; } if (open && k.visible && !k.maskFor && k.hits(x, y, mul(m, k.m), shape)) return true; } return false;
  }
  at(d) { return this.kids.find((k) => k.depth === d); }
  put(k, d) { k.parent = this; k.depth = d; let i = this.kids.findIndex((x) => x.depth > d); if (i < 0) i = this.kids.length; this.kids.splice(i, 0, k); this.touch(); }
  called(k, name) { if (k.name && k.o && this.o[k.name] === k.o) delete this.o[k.name]; k.name = name; if (k.o && name) { const now = Object.getOwnPropertyDescriptor(this.o, name); if (!now || now.value?.$ ) Object.defineProperty(this.o, name, { value: k.o, writable: true, enumerable: true, configurable: true }); } }
  drop(k) {
    const i = this.kids.indexOf(k); if (i < 0) return; const quit = (n) => { if (n.gone) return; if (n.kind === 'clip') { n.event('unload', true); for (const q of [...n.kids]) quit(q); this.player.clips.delete(n); } n.gone = true; if (this.player.focus === n) this.player.focus = null; };
    quit(k); this.kids.splice(this.kids.indexOf(k), 1); if (k.mask) k.mask.maskFor = null; if (k.maskFor) k.maskFor.mask = null; if (k.kind === 'field' && k.tl && k.name) (this.fields ??= new Map()).set(k.name, k.o); if (k.name && this.o[k.name] === k.o) { delete this.o[k.name]; const other = this.kids.find((x) => x.name === k.name && x.o); if (other) this.called(other, k.name); } this.touch();
  }

  // ---- frames ----
  place(op, f) {
    const d = op.d - 16384, old = this.at(d);
    if (op.move && op.id === undefined) { if (old) this.apply(old, op); return; }
    if (op.move && old) { if (old.kind === 'shape' && old.def.id === op.id) { this.apply(old, op); return; } const keep = { m: old.m, cx: old.cx, name: old.name }; this.drop(old); this.fresh({ m: keep.m, cx: keep.cx, n: keep.name || undefined, ...op }, d, f); return; }
    if (old) return; this.fresh(op, d, f);
  }
  apply(k, op) {
    if (!k.mine) { if (op.m) { k.m = op.m.slice(); k.turned = null; } if (op.cx !== undefined) k.cx = op.cx; }
    if (op.r !== undefined && k.kind === 'shape') k.ratio = op.r; if (op.filters) k.filters = op.filters; if (op.blend) k.blend = op.blend; k.touch();
  }
  fresh(op, d, f) {
    const k = this.player.create(op.id, this.movie); if (!k) return null;
    if (op.m) k.m = op.m.slice(); if (op.cx) k.cx = op.cx; if (op.r !== undefined) k.ratio = op.r; if (op.clip) k.clipTo = op.clip - 16384; if (op.filters) k.filters = op.filters; if (op.blend) k.blend = op.blend; if (op.on) { k.on = op.on; k.onCode = this.movie.code; }
    k.frameAt = f; k.tl = true; this.put(k, d); this.player.born(k, op.n, {}); return k;
  }
  step(f) { for (const op of this.def.frames[f - 1]?.ops ?? []) { if (op.d !== undefined) this.place(op, f); else if (op.rm !== undefined) { const k = this.at(op.rm - 16384); if (k) this.drop(k); } else this.run(op); } }
  run(op) { if (op.s === undefined) return; const f = () => this.movie.code(op.s).call(this.o, this.Z); if (op.init !== undefined) { if (!this.movie.did.has(op)) { this.movie.did.add(op); this.player.queue(0, this, f); } } else this.player.queue(2, this, f); }
  actions(f) { for (const op of this.def.frames[f - 1]?.ops ?? []) this.run(op); }
  first() { this.player.queue(2, this, () => this.event('load')); this.ready = true; this.frame = 1; this.step(1); }
  tick() {
    if (!this.ready) { this.first(); return; }
    if (this.has('enterFrame')) this.player.queue(2, this, () => this.event('enterFrame'));
    if (this.playing && this.total > 1) { if (this.frame < this.total) this.step(++this.frame); else this.move(1); }
  }
  label(s) { const l = this.def.labels ??= Object.fromEntries(this.def.frames.map((f, i) => [f.label?.toLowerCase(), i + 1]).filter((x) => x[0]).reverse()); return l[s.toLowerCase()]; }
  // Jumps: works out what the timeline shows at that frame and changes only what differs.
  move(f) {
    f = Math.max(1, Math.min(f, this.total)); if (f === this.frame) return; const back = f < this.frame, want = new Map(), from = back ? 1 : this.frame + 1;
    if (!back) { for (const k of this.kids) if (k.tl && k.depth < 0) want.set(k.depth, { keep: k, up: {} }); }
    for (let i = from; i <= f; i++) for (const op of this.def.frames[i - 1]?.ops ?? []) {
      if (op.rm !== undefined) want.delete(op.rm - 16384); else if (op.d !== undefined) { const d = op.d - 16384, w = want.get(d); const set = (o, x) => { for (const n of ['m', 'cx', 'r', 'filters', 'blend']) if (x[n] !== undefined) o[n] = x[n]; };
        if (op.id === undefined) { if (w) set(w.up, op); } else if (!w) want.set(d, { op, at: i, up: { ...op } }); else if (op.move) { const old = w.keep ? { m: w.keep.m, cx: w.keep.cx, n: w.keep.name || undefined } : { m: w.up.m, cx: w.up.cx, n: w.up.n }; want.set(d, { op, at: i, up: { ...old, ...w.up, ...Object.fromEntries(Object.entries(op).filter((x) => x[1] !== undefined)), move: undefined } }); } } }
    this.frame = f;
    for (const k of [...this.kids]) if (k.tl && k.depth < 0) { const w = want.get(k.depth); if (!w || (!w.keep && !(k.def.id === w.op.id && k.frameAt === w.at)) || (w.keep && w.keep !== k)) this.drop(k); }
    for (const [d, w] of [...want].sort((a, b) => a[1].at - b[1].at)) { const k = this.at(d); if (k) this.apply(k, back ? { m: ONE, cx: null, filters: [], blend: 1, ...w.up } : w.up); else if (!w.keep) this.fresh({ ...w.up, id: w.op.id }, d, w.at); }
    this.actions(f);
  }
  // a name the clip does not have changes nothing, not even whether it plays
  goto(f, play) { let n = typeof f === 'string' ? this.label(f) ?? (/^\d+$/.test(f) ? +f : undefined) : Math.trunc(f); if (n === undefined) return; if (play !== null) this.playing = play; if (n >= 1) this.move(n); }
  play() { this.playing = true; } stop() { this.playing = false; } nextFrame() { this.playing = false; if (this.frame < this.total) this.move(this.frame + 1); } prevFrame() { this.playing = false; if (this.frame > 1) this.move(this.frame - 1); }

  // ---- events ----
  has(n) { return typeof this.o[handler(n)] === 'function' || !!this.on?.some((e) => e.ev & EV[n]); }
  event(n, late) { if (this.gone && !late) return; const { R } = this.player; if (this.on) for (const e of this.on) if (e.ev & EV[n]) this.player.guard(() => this.onCode(e.s).call(this.o, this.Z)); if (typeof this.o[handler(n)] === 'function') this.player.guard(() => R.cm(this.o, handler(n))); }
  isButton() { const o = this.o; if (o.enabled === false) return false; for (const h of HANDLERS) if (o[h]) return true; return !!this.on?.some((e) => e.ev & 0x1fc00); }
  pick(x, y, m) {
    if (this.mask && !this.mask.hits(x, y, this.mask.toStage())) return null;
    if (!this.isRoot && this.isButton()) { const h = this.o.hitArea?.$; if (h && !h.gone ? h.hits(x, y, h.toStage()) : this.hits(x, y, m)) return this; }
    const masks = this.kids.filter((k) => k.clipTo);
    for (let i = this.kids.length; i--;) { const k = this.kids[i]; if (!k.visible || k.clipTo || k.maskFor || (k.kind !== 'clip' && k.kind !== 'field' && k.kind !== 'button')) continue; if (masks.some((q) => k.depth > q.depth && k.depth <= q.clipTo && !q.hits(x, y, mul(m, q.m)))) continue;
      const km = mul(m, k.m); if (k.kind === 'clip') { const r = k.pick(x, y, km); if (r) return r; } else if (k.kind === 'button') { if (k.o.enabled !== false && k.touches(x, y, km)) return k; } else if ((k.selectable || k.input) && k.hits(x, y, km)) return k; else if (k.html && k.hits(x, y, km) && k.linkAt(...at(inv(km), x, y)) !== null) return k; } return null;
  }
}

// The few old-style buttons: four looks, and code tied to what happens to them.
export class Button extends Clip {
  constructor(p, def, movie) { super(p, { id: def.id, frames: [], total: 1 }, movie); this.kind = 'button'; this.button = def; this.state = 0; }
  first() { this.ready = true; this.look(1); } tick() { if (!this.ready) this.first(); }
  look(s) { if (s === this.state) return; this.state = s; for (const k of [...this.kids]) this.drop(k); for (const q of this.button.states) if (q.st & s) this.fresh({ id: q.id, m: q.m, cx: q.cx, filters: q.filters, blend: q.blend }, q.d - 16384, 1); }
  touches(x, y, m) { for (const q of this.button.states) if (q.st & 8) { const k = this.player.create(q.id, this.movie); if (k?.kind === 'shape' && k.hits(x, y, mul(m, q.m))) return true; if (k?.kind === 'clip') return this.hits(x, y, m); } return false; }
  has(n) { return typeof this.o[handler(n)] === 'function'; } isButton() { return this.o.enabled !== false; }
  event(n) { this.look({ rollOver: 2, press: 4, release: 2, dragOver: 4 }[n] ?? 1); const bit = { rollOver: 1, rollOut: 2, press: 4, release: 8, dragOut: 16, dragOver: 32, releaseOutside: 64 }[n]; for (const e of this.button.on) if (e.ev & bit) this.player.guard(() => this.movie.code(e.s).call(this.parent.o, this.parent.Z)); if (typeof this.o[handler(n)] === 'function') this.player.guard(() => this.player.R.cm(this.o, handler(n))); }
}

// ---- the classes the code sees: MovieClip, TextField, Button ----
export function createClasses(player) {
  const { R } = player, { num, str, bool, cls, arr, make } = R, N = (o) => o?.$, I = (v, d = 0) => { const n = num(v); return n === n ? Math.trunc(n) : d; };
  const node = (v) => (R.isObj(v) ? v.$ : typeof v === 'string' ? R.gv({ o: player.root.o, up: R.top, c: player.root }, v)?.$ : null) ?? null;
  const prop = (P, n, g, s) => access(P, n, function () { const k = N(this); return k ? g(k) : undefined; }, s ? function (v) { const k = N(this); if (k) { s(k, v); } } : () => {});
  const number = (f) => (k, v) => { const n = num(v); if (n === n && Math.abs(n) !== Infinity) f(k, n); };
  const size = (k) => k.bounds(k.kind === 'field' ? [k.m[0], k.m[1], k.m[2], k.m[3], 0, 0] : [k.m[0], k.m[1], k.m[2], k.m[3], 0, 0]), span = (b, i) => (b[i + 1] >= b[i] ? b[i + 1] - b[i] : 0);
  const common = (P) => {
    prop(P, '_x', (k) => (k.kind === 'field' ? k.m[4] + k.box[0] : k.m[4]), number((k, n) => { if (k.kind === 'field') n -= k.box[0]; if (k.m[4] === n) { k.mine = true; return; } k.m[4] = n; k.mine = true; k.touch(); }));
    prop(P, '_y', (k) => (k.kind === 'field' ? k.m[5] + k.box[1] : k.m[5]), number((k, n) => { if (k.kind === 'field') n -= k.box[1]; if (k.m[5] === n) { k.mine = true; return; } k.m[5] = n; k.mine = true; k.touch(); }));
    prop(P, '_xscale', (k) => k.turn().sx, number((k, n) => { if (k.turn().sx !== n) { k.turned.sx = n; k.retune(); } })); prop(P, '_yscale', (k) => k.turn().sy, number((k, n) => { if (k.turn().sy !== n) { k.turned.sy = n; k.retune(); } }));
    prop(P, '_rotation', (k) => { let r = k.turn().r % 360; if (r > 180) r -= 360; if (r < -180) r += 360; return r; }, number((k, n) => { if (k.turn().r !== n) { k.turned.r = n; k.retune(); } }));
    prop(P, '_alpha', (k) => (k.cx ? k.cx[3] * 100 : 100), number((k, n) => { n /= 100; if ((k.cx ? k.cx[3] : 1) === n) return; k.cx = k.cx ? k.cx.slice() : [1, 1, 1, 1, 0, 0, 0, 0]; k.cx[3] = n; k.mine = true; k.touch(); }));
    prop(P, '_visible', (k) => k.visible, (k, v) => { const n = num(v); if (n !== n) return; v = n !== 0; if (k.visible !== v) { k.visible = v; k.touch(); } });
    // How wide or high it is, to stretch it from. Something once made 0 wide can be made wider again, as in Flash: from its full size.
    const unfold = (k, way, from) => { const w = span(size(k), from); if (w || k.turn()[way]) return w; k.turned[way] = 100; k.retune(); return span(size(k), from); };
    prop(P, '_width', (k) => (k.kind === 'field' ? k.box[2] * Math.abs(k.turn().sx) / 100 : span(size(k), 0)), number((k, n) => { if (k.kind === 'field') { if (k.box[2] !== n) { k.box[2] = Math.max(n, 0); k.laid = null; k.touch(); } return; } const w = unfold(k, 'sx', 0); if (w) { k.turn(); k.turned.sx = (k.turned.sx || 100) * n / w; k.retune(); } }));
    prop(P, '_height', (k) => (k.kind === 'field' ? k.box[3] * Math.abs(k.turn().sy) / 100 : span(size(k), 2)), number((k, n) => { if (k.kind === 'field') { if (k.box[3] !== n) { k.box[3] = Math.max(n, 0); k.laid = null; k.touch(); } return; } const h = unfold(k, 'sy', 2); if (h) { k.turn(); k.turned.sy = (k.turned.sy || 100) * n / h; k.retune(); } }));
    prop(P, '_name', (k) => k.name, (k, v) => k.parent?.called(k, str(v))); prop(P, '_parent', (k) => k.parent?.o); prop(P, '_root', (k) => k.root().o); prop(P, '_level0', () => player.root.o); prop(P, '_target', (k) => k.slash()); prop(P, '_url', (k) => k.root().url ?? player.url0); prop(P, '_quality', () => 'HIGH', () => {}); prop(P, '_highquality', () => 1, () => {}); prop(P, '_soundbuftime', () => 5, () => {});
    prop(P, '_xmouse', (k) => at(inv(k.toStage()), player.mx, player.my)[0]); prop(P, '_ymouse', (k) => at(inv(k.toStage()), player.mx, player.my)[1]);
    prop(P, 'filters', (k) => arr((k.filters ?? []).map(filterOut)), (k, v) => { k.filters = R.isObj(v) ? R.list(v).map(filterIn).filter(Boolean) : null; if (!k.filters?.length) k.filters = null; k.touch(); }); prop(P, 'blendMode', (k) => BLEND[k.blend] ?? 'normal', (k, v) => { const i = typeof v === 'number' ? v : BLEND.indexOf(v); k.blend = i > 0 ? i : 1; k.touch(); }); prop(P, 'cacheAsBitmap', () => false, () => {});
    prop(P, 'transform', (k) => { const o = make(R.global.flash.geom.Transform.prototype); hide(o, { $k: k }); return o; }, (k, v) => { if (v?.$k) { k.setMatrix(v.$k.m); k.cx = v.$k.cx; } });
  };
  const BLEND = ['normal', 'normal', 'layer', 'multiply', 'screen', 'lighten', 'darken', 'difference', 'add', 'subtract', 'invert', 'alpha', 'erase', 'overlay', 'hardlight'];
  const F = { shadow: 'DropShadowFilter', glow: 'GlowFilter', blur: 'BlurFilter', color: 'ColorMatrixFilter' };
  const filterOut = (f) => { const C = R.global.flash.filters[F[f.t] ?? 'BlurFilter'], o = make(C.prototype); if (f.c) { o.color = hex(f.c); o.alpha = f.c[3]; } if (f.bx !== undefined) { o.blurX = f.bx; o.blurY = f.by; } if (f.k !== undefined) o.strength = f.k; if (f.a !== undefined) { o.angle = f.a / RAD; o.distance = f.d; } if (f.m) o.matrix = arr([...f.m]); o.quality = 1; hide(o, { $f: f.t, $q: f.f }); return o; };
  const filterIn = (o) => { const t = o?.$f; if (!t) return null; const c = o.color === undefined ? null : rgb(num(o.color)); if (c) c[3] = o.alpha === undefined ? 1 : num(o.alpha); return { t, c, bx: num(o.blurX) || 0, by: num(o.blurY) || 0, k: o.strength === undefined ? 1 : num(o.strength), a: (num(o.angle) || 0) * RAD, d: num(o.distance) || 0, m: o.matrix ? R.list(o.matrix).map(num) : null, f: o.$q ?? 0 }; };

  // ---- MovieClip ----
  const add = (p, k, name, d, init, first) => { const old = p.at(d); if (old) p.drop(old); p.put(k, d); player.born(k, name, { init, now: true }); return k.o; };
  const copy = (to, from) => { if (R.isObj(from)) for (const n of R.enumerable(from).reverse()) to[n] = from[n]; };
  const paint = (k) => { if (!k.art) { k.art = player.draw.canvasArt(); } k.touch(); return k.art; };
  const MC = cls('MovieClip', function () {}, {
    attachMovie(id, name, d, init) { const p = N(this), c = player.exported(str(id), p?.movie); if (!p || !c) return undefined; const k = player.create(c.id, c.movie); return k ? add(p, k, str(name), I(d), (o) => copy(o, init)) : undefined; },
    createEmptyMovieClip(name, d) { const p = N(this); return p && add(p, new Clip(player, { frames: [{ ops: [] }], total: 1 }, p.movie), str(name), I(d)); },
    createTextField(name, d, x, y, w, h) { const p = N(this); if (!p) return undefined; const k = new Field(player, { bounds: [0, Math.max(num(w), 0), 0, Math.max(num(h), 0)], ro: 1, nosel: 0, size: 12, color: [0, 0, 0, 1], text: '' }, p.movie); k.m[4] = num(x) || 0; k.m[5] = num(y) || 0; return add(p, k, str(name), I(d)); },
    duplicateMovieClip(name, d, init) { const k = N(this), p = k?.parent; if (!p) return undefined; const c = k.def.id === undefined ? new Clip(player, k.def, k.movie) : player.create(k.def.id, k.movie); c.m = k.m.slice(); c.cx = k.cx; c.filters = k.filters; c.blend = k.blend; c.on = k.on; c.onCode = k.onCode; c.art = k.art?.copy?.() ?? k.art; c.picture = k.picture; c.visible = true; return add(p, c, str(name), I(d), (o) => copy(o, init)); },
    removeMovieClip() { const k = N(this); if (k && k.depth >= 0) k.leave(); }, unloadMovie() { const k = N(this); if (k) { empty(k); k.playing = false; k.o.onEnterFrame = undefined; } },
    swapDepths(t) { const k = N(this), p = k?.parent; if (!p) return; const d = R.isObj(t) ? N(t)?.depth : typeof t === 'number' ? I(t) : p.kids.find((x) => x.name === str(t))?.depth; if (d === undefined || d === k.depth) return; const o = p.at(d), was = k.depth; p.kids.splice(p.kids.indexOf(k), 1); if (o) { p.kids.splice(p.kids.indexOf(o), 1); p.put(o, was); } p.put(k, d); k.mine = true; },
    getDepth() { return N(this)?.depth; }, getNextHighestDepth() { const k = N(this)?.kids.at(-1); return k ? Math.max(k.depth + 1, 0) : 0; }, getInstanceAtDepth(d) { return N(this)?.at(I(d))?.o ?? undefined; }, getSWFVersion() { return N(this)?.movie.ver ?? 8; },
    getBounds(t) { const k = N(this); if (!k) return undefined; const to = t === undefined ? k : node(t); let m = ONE; if (to && to !== k) { m = k.m; let n = k.parent; for (; n && n !== to; n = n.parent) m = mul(n.m, m); if (!n) m = mul(inv(to.toStage()), k.toStage()); }      // inside `to` the stage does not matter: it may be squeezed to nothing there
      const b = k.bounds(m), o = make(), ok = b[1] >= b[0]; o.xMin = ok ? b[0] : 6710886.35; o.xMax = ok ? b[1] : 6710886.35; o.yMin = ok ? b[2] : 6710886.35; o.yMax = ok ? b[3] : 6710886.35; return o; }, getRect(t) { return R.cm(this, 'getBounds', t); },
    hitTest(a, b, shape) { const k = N(this); if (!k) return false; if (b === undefined) { const q = node(a); if (!q) return false; const x = k.bounds(k.toStage()), y = q.bounds(q.toStage()); return x[0] <= y[1] && y[0] <= x[1] && x[2] <= y[3] && y[2] <= x[3]; } const X = num(a), Y = num(b); if (bool(shape)) return k.hits(X, Y, k.toStage()); const q = k.bounds(k.toStage()); return X >= q[0] && X <= q[1] && Y >= q[2] && Y <= q[3]; },
    localToGlobal(p) { const k = N(this); if (k && p) [p.x, p.y] = at(k.toStage(), num(p.x), num(p.y)); }, globalToLocal(p) { const k = N(this); if (k && p) [p.x, p.y] = at(inv(k.toStage()), num(p.x), num(p.y)); },
    gotoAndPlay(f) { N(this)?.goto(f, true); }, gotoAndStop(f) { N(this)?.goto(f, false); }, play() { N(this)?.play(); }, stop() { N(this)?.stop(); }, nextFrame() { N(this)?.nextFrame(); }, prevFrame() { N(this)?.prevFrame(); },
    loadMovie(u) { const k = N(this); if (k) player.loadInto(k, str(u), null); }, loadVariables() {}, getURL(u, t) { player.url(null, str(u), t, 0); }, getBytesLoaded() { const k = N(this); return k ? (k.loads ? 0 : k.bytes) : undefined; }, getBytesTotal() { const k = N(this); return k ? k.bytes : undefined; },
    setMask(m) { const k = N(this), q = node(m); if (!k) return; if (k.mask) k.mask.maskFor = null; if (q?.maskFor) q.maskFor.mask = null; k.mask = q; if (q) q.maskFor = k; k.touch(); },
    startDrag(lock, l, t, r, b) { const k = N(this); if (!k) return; const [x, y] = at(inv(k.parent?.toStage() ?? ONE), player.mx, player.my); player.drag = { k, dx: bool(lock) ? 0 : k.m[4] - x, dy: bool(lock) ? 0 : k.m[5] - y, box: l === undefined ? null : [num(l), num(r), num(t), num(b)] }; }, stopDrag() { player.drag = null; },
    clear() { const k = N(this); if (k) { k.art = null; k.touch(); } }, beginFill(c, a) { paint(N(this)).fill(rgb(num(c) || 0), a === undefined ? 1 : num(a) / 100); }, endFill() { N(this)?.art?.end(); N(this)?.touch(); }, moveTo(x, y) { paint(N(this)).move(num(x), num(y)); }, lineTo(x, y) { paint(N(this)).line(num(x), num(y)); }, curveTo(a, b, c, d) { paint(N(this)).curve(num(a), num(b), num(c), num(d)); },
    lineStyle(w, c, a) { paint(N(this)).pen(w === undefined ? null : Math.max(num(w), 1), rgb(num(c) || 0), a === undefined ? 1 : num(a) / 100); }, beginGradientFill(t, cs, as, rs, m) { paint(N(this)).gradient(str(t), R.list(cs).map(num), R.list(as).map(num), R.list(rs).map(num), m); }, beginBitmapFill() { paint(N(this)).fill([0, 0, 0], 0); }, attachBitmap() {}, toString() { return N(this)?.path() ?? '[object Object]'; },
  });
  common(MC.prototype); const empty = (k) => { for (const q of [...k.kids]) k.drop(q); k.art = k.picture = null; k.touch(); }; player.empty = empty;
  prop(MC.prototype, '_currentframe', (k) => Math.max(k.frame, 1)); prop(MC.prototype, '_totalframes', (k) => k.total); prop(MC.prototype, '_framesloaded', (k) => (k.loads ? 0 : k.total)); prop(MC.prototype, '_droptarget', () => ''); prop(MC.prototype, '_lockroot', (k) => k.isRoot, () => {}); prop(MC.prototype, 'scale9Grid', () => undefined, () => {}); prop(MC.prototype, 'scrollRect', () => undefined, () => {});
  const Btn = cls('Button', function () {}, { getDepth() { return N(this)?.depth; } }); common(Btn.prototype);

  // ---- TextField and TextFormat ----
  const FMT = { size: ['size', num, (v) => v], color: ['color', (v) => rgb(num(v)), hex], bold: ['b', (v) => (bool(v) ? 1 : 0), Boolean], italic: ['i', (v) => (bool(v) ? 1 : 0), Boolean], underline: ['u', (v) => (bool(v) ? 1 : 0), Boolean], align: ['align', (v) => Math.max(['left', 'right', 'center', 'justify'].indexOf(str(v)), 0), (v) => ['left', 'right', 'center', 'justify'][v]], leading: ['lead', num, (v) => v], leftMargin: ['ml', num, (v) => v], rightMargin: ['mr', num, (v) => v], letterSpacing: ['sp', num, (v) => v], url: ['url', str, (v) => v] };
  const style = (f) => { const s = {}; for (const [n, [k, to]] of Object.entries(FMT)) if (f?.[n] !== undefined && f[n] !== null) s[k] = to(f[n]); return s; };
  const TFm = cls('TextFormat', function (font, size, color, bold, italic, underline, url, target, align, ml, mr, indent, leading) { const a = { font, size, color, bold, italic, underline, url, target, align, leftMargin: ml, rightMargin: mr, indent, leading }; for (const n of Object.keys(a)) this[n] = a[n] === undefined ? null : a[n]; },
    { getTextExtent(s, w) { const r = layout([[str(s), { size: 12, color: [0, 0, 0, 1], ...style(this) }]], player.font, { wide: num(w) || 0, wrap: w !== undefined, multi: 1, base: { size: 12, color: [0, 0, 0, 1] } }), o = make(), l = r.lines[0]; const t = (v) => Math.floor(v * 20 + 1e-6) / 20;      /* in twips, as the fields are measured: or a line does not fit its own field */ o.width = t(r.w); o.height = t(r.h); o.textFieldWidth = o.width + 4; o.textFieldHeight = o.height + 4; o.ascent = l.asc; o.descent = l.desc; return o; } });
  const format = (s) => { const o = make(TFm.prototype); o.font = '$MainFont'; for (const [n, [k, , from]] of Object.entries(FMT)) o[n] = s[k] === undefined ? (n === 'bold' || n === 'italic' || n === 'underline' ? false : n === 'url' ? '' : null) : from(s[k]); return o; };
  const TF = cls('TextField', function () {}, {
    setTextFormat(a, b, c) { const k = N(this); if (!k) return; const f = c ?? b ?? a, n = k.plain.length, i = f === a ? 0 : I(a), j = f === a ? n : f === b ? i + 1 : I(b), s = style(f); k.put(join(cut(k.runs, 0, i), cut(k.runs, i, j).map(([t, g]) => [t, { ...g, ...s }]), cut(k.runs, j, n))); if (!n) k.base = { ...k.base, ...s }; },
    getTextFormat(a, b) { const k = N(this); if (!k) return undefined; const r = a === undefined ? k.runs : cut(k.runs, I(a), b === undefined ? I(a) + 1 : I(b)); return format(r[0]?.[1] ?? k.base); }, setNewTextFormat(f) { const k = N(this); if (k) k.base = { ...k.base, ...style(f) }; }, getNewTextFormat() { const k = N(this); return k && format(k.base); },
    replaceSel(s) { const k = N(this); if (k) { const a = Math.min(k.from, k.to), b = Math.max(k.from, k.to); k.replace(a, b, str(s)); k.from = k.to = a + str(s).length; } }, replaceText(a, b, s) { N(this)?.replace(I(a), I(b), str(s)); }, removeTextField() { N(this)?.leave(); }, getDepth() { return N(this)?.depth; },
    getCharIndexAtPoint(x, y) { return N(this)?.spot(num(x), num(y)) ?? -1; }, getLineIndexAtPoint() { return 0; }, setImageSubstitutions() {}, updateImageSubstitution() {}, appendText(s) { const k = N(this); if (k) k.put(join(k.runs, [[str(s), k.runs.at(-1)?.[1] ?? k.base]])); }, appendHtml(s) { const k = N(this); if (k) k.put(join(k.runs, fromHtml(str(s), k.base))); },
  }); common(TF.prototype); const P = TF.prototype, flag = (n, f) => prop(P, n, (k) => !!k[f], (k, v) => { k[f] = typeof k[f] === 'number' ? +bool(v) : bool(v); k.again(); });
  prop(P, 'text', (k) => k.plain.replace(/\n/g, '\r'), (k, v) => { const s = str(v); if (k.plain !== s) { k.setText(s); k.from = k.to = Math.min(k.to, k.plain.length); if (k.scroll > 1) k.setScroll(k.scroll); } }); prop(P, 'htmlText', (k) => (k.html ? toHtml(k.runs) : k.plain), (k, v) => { k.setHtml(str(v)); if (k.scroll > 1) k.setScroll(k.scroll); }); prop(P, 'length', (k) => k.plain.length);
  flag('html', 'html'); flag('multiline', 'multi'); flag('wordWrap', 'wrap'); flag('selectable', 'selectable'); flag('password', 'password'); flag('border', 'border'); flag('background', 'back');
  prop(P, 'type', (k) => (k.input ? 'input' : 'dynamic'), (k, v) => { k.input = str(v) === 'input'; }); prop(P, 'autoSize', (k) => k.auto, (k, v) => { k.auto = v === true ? 'left' : ['left', 'right', 'center'].includes(v) ? v : 'none'; k.again(); }); prop(P, 'textColor', (k) => hex(k.runs[0]?.[1].color ?? k.base.color), number((k, n) => { const c = rgb(n); k.base = { ...k.base, color: c }; k.runs = k.runs.map(([t, f]) => [t, { ...f, color: c }]); k.laid = null; k.touch(); }));
  prop(P, 'borderColor', (k) => hex(k.borderColor), number((k, n) => { k.borderColor = rgb(n); k.touch(); })); prop(P, 'backgroundColor', (k) => hex(k.backColor), number((k, n) => { k.backColor = rgb(n); k.touch(); })); prop(P, 'maxChars', (k) => k.max, (k, v) => { k.max = v === null || v === undefined ? null : I(v); }); prop(P, 'restrict', (k) => k.restrict, (k, v) => { k.restrict = v === null || v === undefined ? null : str(v); });
  prop(P, 'textWidth', (k) => k.lay().w); prop(P, 'textHeight', (k) => k.lay().h); prop(P, 'numLines', (k) => k.lay().lines.length); prop(P, 'scroll', (k) => k.scroll, number((k, n) => k.setScroll(n))); prop(P, 'maxscroll', (k) => k.maxScroll()); prop(P, 'bottomScroll', (k) => k.scroll + k.shown() - 1); prop(P, 'hscroll', (k) => k.hscroll, number((k, n) => { k.hscroll = Math.max(0, n); k.touch(); })); prop(P, 'maxhscroll', (k) => Math.max(0, k.lay().w - k.box[2] + 4));
  prop(P, 'verticalAlign', (k) => k.vAlign, (k, v) => { k.vAlign = str(v); k.touch(); }); prop(P, 'verticalAutoSize', () => 'none', () => {}); prop(P, 'textAutoSize', (k) => k.fit, (k, v) => { k.fit = str(v); k.again(); }); prop(P, 'embedFonts', () => true, () => {}); prop(P, 'antiAliasType', () => 'advanced', () => {}); prop(P, 'mouseWheelEnabled', () => true, () => {}); prop(P, 'condenseWhite', () => false, () => {}); prop(P, 'variable', (k) => k.bound, (k, v) => { k.bound = v ? str(v) : null; });
  return { MC, TF, Btn, node };
}
