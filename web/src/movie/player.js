// Runs one original window without Flash: its frames and code were translated beforehand (tools/build-flash.mjs), here they
// get a stage, a clock, the mouse and keyboard, and the "SoeGui" object the game client used to provide.
import { access, createValues, hide } from './values.js';
import { at, Button, Clip, createClasses, Field, inv, Letters, mul, Shape } from './stage.js';
import { Draw } from './draw.js';
import { toHtml } from './text.js';

const HOME = '/assets/movies/', BASE = '/packs/swf/';
const once = (map, key, f) => { let v = map.get(key); if (!v) { v = f(); map.set(key, v); v.catch?.(() => map.delete(key)); } return v; };
const modules = new Map(), pictures = new Map();
let fontReady = null;
const fontOf = (d) => { const f = { em: d.em, ascent: d.ascent, descent: d.descent, adv: new Map(), glyphs: new Map(), list: [] }; for (const g of d.glyphs) { const p = g.p ? new Path2D(g.p) : null; f.list.push(p); f.adv.set(String.fromCharCode(g.ch), g.adv); if (p) f.glyphs.set(String.fromCharCode(g.ch), p); } return f; };
export const gameFont = () => fontReady ??= fetch(HOME + 'font.json').then((r) => r.json()).then(fontOf);

// The file itself is shared; every window that runs it gets its own copy of the frames, tied to its own code.
async function read(name) {
  // the pictures come a few at a time: hundreds in one go hold everything up
  const mod = await once(modules, name, async () => { const [m, bin] = await Promise.all([import(HOME + name + '.js'), fetch(HOME + name + '.bin').then((r) => (r.ok ? r.blob() : null))]);
    const pics = new Map(await Promise.all(m.pics.map(async ([id, from, size, type], i) => { if (i > 11) await new Promise((r) => setTimeout(r, Math.floor(i / 12) * 4)); const p = await createImageBitmap(bin.slice(from, from + size, type), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }).catch(() => null); return [id, p]; }))); return { m, pics }; });
  return mod;
}
export const preload = (file) => Promise.all([read(file.replace(/\.swf$/i, '')).then((mod) => { mod.data ??= settle(mod.m.data()); }), gameFont()]).catch(() => {});
// The player's own portrait (imgps:) keeps its address when he changes clothes, so it is always read anew.
const picture = (url) => once(url.startsWith('imgps:') ? new Map() : pictures, url, async () => { if (/\/(undefined|null)$/.test(url)) throw new Error('no picture yet');      // a window drawn before it has read its table of pictures
  let r = await fetch(url); if (!r.ok && /\.dds$/i.test(url)) r = await fetch(url.replace(/\.dds$/i, '.png')); if (!r.ok) throw new Error('no picture ' + url); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); });

function settle(d) {
  const fonts = new Map(); for (const [id, c] of Object.entries(d.chars)) { c.id = +id; if (c.kind === 'clip') c.grid = d.grids[id]; if (c.kind === 'font') fonts.set(+id, fontOf(c)); }
  return { ...d, fonts, names: new Map(Object.entries(d.exports).map(([n, id]) => [id, n])), def: { frames: d.frames, total: d.frames.length, bytes: 1000 } };
}
const SPAN = 1.5;                                         // ms of work in one go; what is left goes on in the next picture, and shows once it is done

export class Player {
  constructor({ external = () => null, command = null, words = (s) => s, list = [] }) {
    Object.assign(this, { external, command, words, list, classes: new Map(), clips: new Set(), lines: [[], [], [], []], left: false, shares: false, put: 0, waiting: null, running: false, dirty: true, focus: null, active: false, blink: true, drag: null, mx: 0, my: 0, count: 0, timers: new Map(), fresh: new Set(), timer: 0, born0: performance.now(), base: [1, 0, 0, 1, 0, 0], mode: 'showAll', align: '', over: null, held: null, down: false, keys: new Set(), key: 0, ascii: 0, closed: false, paused: false, url0: '', hideMouse: false });
    this.R = createValues(this); this.draw = new Draw(this); this.kinds = createClasses(this); createWorld(this);
  }
  now() { return performance.now() - this.born0; }
  guard(f) { try { return f(); } catch (e) { this.R.clear(); if (!this.closed) { const s = String(e?.stack ?? e).slice(0, 400); if (!this.said?.has(s)) { (this.said ??= new Set()).add(s); console.warn('window code', this.url0, s); } } return undefined; } }

  // ---- the file ----
  async load(name) {
    const [mod, font] = await Promise.all([read(name), gameFont()]); if (this.closed) return; this.font = font; this.url0 = name + '.swf';
    const movie = this.bind(mod); this.movie = movie; const c = this.canvas = document.createElement('canvas'); c.className = 'movie'; c.tabIndex = -1; c.style.outline = 'none'; this.g = c.getContext('2d');
    const root = this.root = new Clip(this, movie.def, movie); root.isRoot = true; root.o = this.R.make(this.kinds.MC.prototype); hide(root.o, { $: root }); root.Z = { o: root.o, up: this.R.top, c: root, w: false }; this.clips.add(root); this.startWords(); this.listen(); this.period = 1000 / movie.rate;
  }
  // What a file holds is read once and shared by all its windows; the code is made anew for each, as it keeps that window's own values.
  bind(mod) {
    const { m, pics } = mod, d = mod.data ??= settle(m.data()); const made = [], R = this.R; return { ...d, pics, code: (i) => made[i] ??= m.code[i](R), did: new Set() };
  }
  create(id, movie) { const d = movie.chars[id]; if (!d) return null; return d.kind === 'clip' ? new Clip(this, d, movie) : d.kind === 'shape' || d.kind === 'morph' ? new Shape(this, d, movie) : d.kind === 'edit' ? new Field(this, d, movie) : d.kind === 'text' ? new Letters(this, d, movie) : d.kind === 'button' ? new Button(this, d, movie) : null; }
  exported(name, movie) {
    for (const m of [movie, this.movie]) if (m && name in m.exports) return { id: m.exports[name], movie: m };
    const low = String(name).toLowerCase(); for (const m of [movie, this.movie]) { const n = m && Object.keys(m.exports).find((k) => k.toLowerCase() === low); if (n) return { id: m.exports[n], movie: m }; }   // capitals do not count
    return null;
  }
  // Something new is on the stage: gives it its script object, its name, and its class.
  born(k, name, { init, now = false }) {
    if (k.kind === 'shape' || k.kind === 'text') return; const { R } = this, { MC, TF, Btn } = this.kinds;
    const kind = k.kind === 'field' ? TF : k.kind === 'button' ? Btn : MC, was = k.kind === 'field' && name && k.parent.fields?.get(name);
    // Code that holds on to a text means the one of that name: when another frame brings a new one, it takes the old one's place.
    if (was) k.parent.fields.delete(name);
    const o = k.o = was || R.make(kind.prototype); hide(o, { $: k }); name ||= 'instance' + ++this.count; k.parent.called(k, name);
    if (k.kind === 'field') { hide(o, { _listeners: R.arr([o]), addListener: R.global.$addListener, removeListener: R.global.$removeListener, broadcastMessage: R.global.$broadcastMessage }); if (k.def.v) k.bound = k.def.v; return; }
    this.clips.add(k); k.Z = { o, up: R.top, c: k, w: false }; if (k.kind === 'button') { k.first(); return; }
    let C = null; const find = () => { C = this.classes.get(k.movie.names.get(k.def.id)); }, before = () => { if (k.on) for (const e of k.on) if (e.ev & 0x40200) this.guard(() => k.onCode(e.s).call(o, k.Z)); }, build = () => { if (C) this.guard(() => { R.sup(o, { __constructor__: C, __proto__: C.prototype }, []); }); };
    if (now) { find(); if (C) Object.setPrototypeOf(o, C.prototype); init?.(o); k.first(); before(); build(); } else { this.queue(1, k, () => { find(); if (C) Object.setPrototypeOf(o, C.prototype); before(); build(); }); k.first(); }
  }

  // ---- order of code ----
  queue(level, k, f) { this.lines[level].push([k, f]); }
  // A window that shares its time (see start) leaves work behind once its span is over: "busy". Until that is done it neither ticks nor draws,
  // and calls from the page wait their turn, so everything still happens in the same order.
  get busy() { return this.left || this.lines.some((q) => q.length > 0); }
  flush(until = this.shares ? performance.now() + SPAN : Infinity) {
    if (this.running) return; this.running = true;
    try { for (let n = 0; n < 20000; n++) { const l = this.lines.find((q) => q.length); if (!l) break; const [k, f] = l.shift(); if (!k.gone && !this.closed) this.guard(f); if (until !== Infinity && performance.now() > until) break; } } finally { this.running = false; }
    if (!this.busy && this.waiting) { const w = this.waiting; this.waiting = null; for (const f of w) f(); }
  }
  act(f) {
    if (this.closed) return undefined; if (this.running) return this.guard(f); if (this.shares && this.busy) { this.queue(3, this.root, f); return undefined; }
    const until = this.shares ? performance.now() + SPAN : Infinity; this.running = true; let r; try { r = this.guard(f); } finally { this.running = false; } this.flush(until); return r;
  }
  work(until) { this.flush(until); if (this.left && !this.lines.some((q) => q.length)) { this.left = false; this.settle(); this.flush(until); } return !this.busy; }
  finish() { while (this.busy && !this.closed && !this.running) this.work(Infinity); }
  done() { return new Promise((r) => { if (this.closed || !this.busy) r(); else (this.waiting ??= []).push(r); }); }
  tick() { for (const k of [...this.clips].reverse()) if (!k.gone) k.tick(); this.left = true; this.work(this.shares ? performance.now() + SPAN : Infinity); }
  // after the code of a tick
  settle() { for (const k of this.bounds ?? []) k(); if (this.fresh.size) { const l = [...this.fresh]; this.fresh.clear(); for (const k of l) { if (k.gone || !k.o?._listeners?.length) continue; const n = k.maxScroll(); if (n !== k.most) { k.most = n; if (k.scroll > n) k.scroll = n; this.act(() => this.R.cm(k.o, 'broadcastMessage', 'onScroller', k.o)); } } } }
  runTimers(t) { for (const [id, q] of [...this.timers]) { if (this.busy) return; if (!this.timers.has(id) || t < q.due) continue; if (q.once) this.timers.delete(id); else q.due = Math.max(q.due + q.every, t); this.act(q.f); } }

  // ---- size and picture ----
  // A window that lays itself out needs at least the size in "least"; on a smaller screen all of it is drawn smaller.
  get shrink() { const c = this.canvas; return this.least && c?.clientWidth ? Math.min(1, c.clientWidth / this.least[0], c.clientHeight / this.least[1]) : 1; }
  measure() {
    const c = this.canvas, w = this.own?.[0] ?? c.clientWidth, h = this.own?.[1] ?? c.clientHeight, z = this.own ? 1 : devicePixelRatio || 1; if (!w || !h) return; const W = Math.round(w * z), H = Math.round(h * z), m = this.movie; let a = z, d = z, x = 0, y = 0;
    if (this.mode === 'exactFit') { a = W / m.w; d = H / m.h; } else if (this.mode === 'noScale') { a = d = z * this.shrink; } else { a = d = this.mode === 'noBorder' ? Math.max(W / m.w, H / m.h) : Math.min(W / m.w, H / m.h); }
    const al = this.align.toUpperCase(); x = al.includes('L') ? 0 : al.includes('R') ? W - m.w * a : (W - m.w * a) / 2; y = al.includes('T') ? 0 : al.includes('B') ? H - m.h * d : (H - m.h * d) / 2;
    const base = [a, 0, 0, d, x - m.x * a, y - m.y * d], same = c.width === W && c.height === H; if (!same) { c.width = W; c.height = H; } if (!same || base.join() !== this.base.join()) { this.base = base; this.dirty = true; } const s = w + 'x' + h; if (this.size !== undefined && this.size !== s && this.mode === 'noScale') { this.size = s; this.act(() => this.R.cm(this.R.global.Stage, 'broadcastMessage', 'onResize')); } this.size = s;
  }
  render() { if (!this.dirty) return false; if (this.shares && this.put < 25 && !this.draw.warm(performance.now() + SPAN)) { this.put++; return false; } this.put = 0; this.dirty = false; const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; this.draw.all(g, this.base); return true; }

  // ---- mouse and keyboard ----
  listen() {
    const c = this.canvas, stop = this.stop = new AbortController(), on = (o, n, f, x = {}) => o.addEventListener(n, f, { signal: stop.signal, ...x });
    const place = (e) => { const r = c.getBoundingClientRect(), z = devicePixelRatio || 1; [this.mx, this.my] = at(inv(this.base), (e.clientX - r.left) * z, (e.clientY - r.top) * z); };
    on(c, 'pointermove', (e) => { place(e); this.move(true); }); on(c, 'pointerleave', () => { if (!this.down) { this.mx = this.my = -1e5; this.move(true); } });
    on(c, 'pointerdown', (e) => { if (e.button) return; place(e); c.focus({ preventScroll: true }); this.active = true; try { c.setPointerCapture(e.pointerId); } catch { /* gone */ } this.move(true); this.press(); }); on(window, 'pointerup', (e) => { if (e.button || !this.down) return; place(e); this.move(true); this.release(); }); on(c, 'pointercancel', () => { if (this.down) this.release(); });
    on(c, 'wheel', (e) => { place(e); const d = e.deltaY < 0 ? 3 : -3; this.act(() => { const k = this.under(); this.R.cm(this.R.global.Mouse, 'broadcastMessage', 'onMouseWheel', d, k?.o); if (k?.kind === 'field' && k.multi) k.setScroll(k.scroll - d); }); }, { passive: true });
    on(c, 'focus', () => { this.active = true; this.dirty = true; }); on(c, 'blur', () => { this.active = false; this.keys.clear(); this.dirty = true; });
    on(c, 'keydown', (e) => this.typed(e)); on(c, 'keyup', (e) => { this.keys.delete(e.keyCode); this.key = e.keyCode; this.act(() => { this.R.cm(this.R.global.Key, 'broadcastMessage', 'onKeyUp'); this.each('keyUp'); }); }); on(c, 'paste', (e) => { const s = e.clipboardData?.getData('text'); if (s) this.write(s.replace(/[\r\n]+/g, ' ')); });
  }
  each(n) { for (const k of [...this.clips]) if (!k.gone && k.kind === 'clip' && k.has(n)) k.event(n); }
  under() { return this.mx < -9e4 ? null : this.root.pick(this.mx, this.my, this.root.m); }
  move(told) {
    this.act(() => {
      if (this.drag) { const { k, dx, dy, box } = this.drag; if (k.gone) this.drag = null; else { let [x, y] = at(inv(k.parent?.toStage() ?? [1, 0, 0, 1, 0, 0]), this.mx, this.my); x += dx; y += dy; if (box) { x = Math.max(box[0], Math.min(box[1], x)); y = Math.max(box[2], Math.min(box[3], y)); } k.o._x = x; k.o._y = y; } }
      if (told) { this.R.cm(this.R.global.Mouse, 'broadcastMessage', 'onMouseMove'); this.each('mouseMove'); if (this.down && this.held?.kind === 'field' && this.held === this.focus) { this.held.to = this.spotIn(this.held); this.dirty = true; } }
      const k = this.under(), was = this.over?.gone ? null : this.over; this.over = k; if (k === was) return; const real = (q) => q && q.kind !== 'field';
      if (this.down) { if (real(was) && was === this.held) was.event('dragOut'); if (real(k) && k === this.held) k.event('dragOver'); } else { if (real(was)) was.event('rollOut'); if (real(k)) k.event('rollOver'); }
    }); this.cursor();
  }
  cursor() { const k = this.over, s = this.hideMouse ? 'none' : k?.kind === 'field' && (k.input || k.selectable) && !k.html ? 'text' : ''; if (this.canvas.style.cursor !== s) this.canvas.style.cursor = s; }
  spotIn(k) { return k.spot(...at(inv(k.toStage()), this.mx, this.my)); }
  press() { this.down = true; this.act(() => { this.R.cm(this.R.global.Mouse, 'broadcastMessage', 'onMouseDown'); this.each('mouseDown'); const k = this.held = this.over?.gone ? null : this.over; if (k?.kind === 'field') { const u = k.html ? k.linkAt(...at(inv(k.toStage()), this.mx, this.my)) : null; if (u) this.url(k.parent.Z, u, '', 0); if (k.selectable || k.input) { this.setFocus(k); k.from = k.to = this.spotIn(k); this.blink = true; this.dirty = true; } } else { if (this.focus && !this.focus.gone && this.focus.kind === 'field') this.setFocus(null); if (k) k.event('press'); } }); }
  release() { this.down = false; this.act(() => { this.R.cm(this.R.global.Mouse, 'broadcastMessage', 'onMouseUp'); this.each('mouseUp'); const k = this.held; this.held = null; if (k && !k.gone && k.kind !== 'field') { if (this.over === k) k.event('release'); else { k.event('releaseOutside'); const o = this.over; if (o && !o.gone && o.kind !== 'field') o.event('rollOver'); } } }); }
  setFocus(k) { const was = this.focus?.gone ? null : this.focus; if (was === k) return; this.focus = k; const { cm, global } = this.R; if (was) cm(was.o, 'onKillFocus', k?.o ?? null); if (k) { if (k.kind === 'field') k.from = k.to = Math.min(k.to, k.plain.length); cm(k.o, 'onSetFocus', was?.o ?? null); } cm(global.Selection, 'broadcastMessage', 'onSetFocus', was?.o ?? null, k?.o ?? null); this.dirty = true; }
  typed(e) {
    const mod = e.ctrlKey || e.metaKey; if (mod && e.code === 'KeyV') return; const field = this.focus?.kind === 'field' && !this.focus.gone ? this.focus : null;
    if (!mod && !/^F\d+$|^Escape$/.test(e.code)) e.preventDefault(); this.keys.add(e.keyCode); this.key = e.keyCode; this.ascii = e.key.length === 1 ? e.key.charCodeAt(0) : { Enter: 13, Backspace: 8, Tab: 9, Escape: 27 }[e.key] ?? 0;
    this.act(() => { this.R.cm(this.R.global.Key, 'broadcastMessage', 'onKeyDown'); this.each('keyDown'); }); const k = field; if (!k || k !== this.focus || k.gone) return;
    const n = k.plain.length, a = Math.min(k.from, k.to), b = Math.max(k.from, k.to), go = (i) => { k.to = Math.max(0, Math.min(n, i)); if (!e.shiftKey) k.from = k.to; this.blink = true; this.dirty = true; };
    if (mod && e.code === 'KeyA') { e.preventDefault(); k.from = 0; k.to = n; this.dirty = true; } else if (mod && /^Key[CX]$/.test(e.code)) { navigator.clipboard?.writeText(k.plain.slice(a, b)).catch(() => {}); if (e.code === 'KeyX') this.write(''); }
    else if (e.key === 'ArrowLeft') go(!e.shiftKey && b > a ? a : k.to - 1); else if (e.key === 'ArrowRight') go(!e.shiftKey && b > a ? b : k.to + 1); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(n);
    else if (e.key === 'Backspace') { if (a === b) k.from = Math.max(0, a - 1), k.to = a; this.write(''); } else if (e.key === 'Delete') { if (a === b) k.from = a, k.to = Math.min(n, a + 1); this.write(''); } else if (e.key === 'Enter') { if (k.multi) this.write('\n'); } else if (e.key.length === 1 && !mod) this.write(e.key);
  }
  write(s) {
    const k = this.focus; if (!k || k.kind !== 'field' || !k.input) return; const a = Math.min(k.from, k.to), b = Math.max(k.from, k.to);
    if (k.restrict !== null) { const r = k.restrict, no = r[0] === '^', set = (no ? r.slice(1) : r).replace(/[\]\\]/g, '\\$&'); try { const x = new RegExp(`[${no ? '^' : ''}${set}]`); s = [...s].filter((c) => x.test(c)).join(''); } catch { /* any */ } }
    if (k.max) s = s.slice(0, Math.max(0, k.max - k.plain.length + b - a)); if (!s && a === b) return; k.replace(a, b, s); k.from = k.to = a + s.length; this.blink = true; this.act(() => this.R.cm(k.o, 'broadcastMessage', 'onChanged', k.o));
  }

  // for the page: finds "_root.a.b"; a dot inside a name is written as \u2024. Plain lists and records become the window's own kind.
  find(path) { let v; path.split('.').forEach((n, i) => { n = n.replaceAll('\u2024', '.'); v = i ? this.R.get(v, n) : n === '_global' ? this.R.global : n === '_root' ? this.root.o : this.R.gv(this.root.Z, n); }); return v; }
  give(v) { if (Array.isArray(v)) return this.R.arr(v.map((x) => this.give(x))); if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.assign(this.R.make(), Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.give(x)]))); return v; }

  // ---- addresses ----
  url(Z, u, t, flags) {
    if (/^fscommand:/i.test(u)) { const name = u.slice(10), args = this.R.str(t); if (this.command) this.command(name, args); if (name === 'FR_tooltip') this.external('tip', args); return; }
    if (/^asfunction:/i.test(u)) { const [f, ...a] = u.slice(11).split(','); this.R.cf(Z ?? this.root.Z, f.trim(), a.join(',')); return; }
    if (flags & 0x40 || flags & 2) { const k = this.R.isObj(t) ? t.$ : this.kinds.node(this.R.str(t)); if (k) u ? this.loadInto(k, u, null) : this.empty(k); }
  }
  where(u) { return new URL(u.replace(/\\/g, '/'), new URL(BASE, location.href)).href; }
  async loadInto(k, u, tell) {
    const say = (n, ...a) => { if (tell && !this.closed) this.act(() => this.R.cm(tell, 'broadcastMessage', n, k.o, ...a)); };
    const again = k.asked === u && !/\.swf$/i.test(u) && (k.picture || k.loads); k.asked = u; if (!again) this.empty(k); k.loads++;      // some ask for the same picture in every frame: it stays meanwhile
    try {
      const url = this.where(u), swf = /([^/]+)\.swf$/i.exec(url); const got = swf ? await read(decodeURIComponent(swf[1])) : await picture(url); k.loads--; if (k.gone || this.closed) return; say('onLoadStart'); say('onLoadProgress', 1000, 1000);
      if (swf) { const m = this.bind(got); Object.assign(k, { movie: m, def: m.def, frame: 0, ready: false, playing: true, url: u }); this.act(() => k.first()); } else { k.picture = got; k.touch(); } k.touch(); say('onLoadComplete', 200); say('onLoadInit');
    } catch (e) { k.loads = Math.max(0, k.loads - 1); if (!this.closed && /\.swf$/i.test(u)) console.warn('window part missing', this.url0, u); if (!this.closed) say('onLoadError', 'URLNotFound', 404); }
  }
  startWords() { if (!this.list.length) return; const { R, list } = this; let f; access(this.root.o, 'OnString', () => f, (g) => { f = g; if (typeof g === 'function') for (const [k, t] of list) this.R.cm(g, undefined, String(k), t); }); }
  close() { this.closed = true; for (const f of this.waiting ?? []) f(); this.waiting = null; this.stop?.abort(); this.timers.clear(); this.clips.clear(); this.canvas?.remove(); }
}

// Every window goes through the tables of picture numbers line by line at start. The lists it makes of them are filled in here at once
// instead, with the same contents, and it gets a text without lines.
const rows = new Map();
function pictureNames(p, url, text) {
  const table = /Images[\\/]+(images|ImageSetMappings)\.txt$/i.exec(url), sets = table?.[1].length > 6, list = table && p.root.o[sets ? 'internalImageSets' : 'internalImageFiles']; if (!text || !Array.isArray(list)) return text;
  let l = rows.get(text); if (!l) { l = text.split('\r\n').map((q) => q.split('^')).filter((q) => q.length > 1 && !isNaN(p.R.num(q[0]))); if (!sets) l = l.map(([id, n]) => [id, n.slice(0, n.lastIndexOf('.')) + '.png']); rows.set(text, l); }
  if (sets) for (const [id, size, pic] of l) (list[id] ??= p.R.arr([]))[size] = pic; else for (const [id, n] of l) list[id] = n; return '-^-';
}

// ---- everything else the code expects to find ----
function createWorld(p) {
  const { R } = p, { global, cls, num, str, bool, arr, make, natives, cm } = R, G = (n, o) => { hide(global, { [n]: o }); return o; }, thing = (table = {}) => natives(make(), table);
  const Key = R.caster(G('Key', thing({ isDown: (k) => p.keys.has(num(k)), getCode: () => p.key, getAscii: () => p.ascii, isToggled: () => false }))); hide(Key, { BACKSPACE: 8, CAPSLOCK: 20, CONTROL: 17, DELETEKEY: 46, DOWN: 40, END: 35, ENTER: 13, ESCAPE: 27, HOME: 36, INSERT: 45, LEFT: 37, PGDN: 34, PGUP: 33, RIGHT: 39, SHIFT: 16, SPACE: 32, TAB: 9, UP: 38 });
  R.caster(G('Mouse', thing({ hide() { p.hideMouse = true; p.cursor(); return 0; }, show() { p.hideMouse = false; p.cursor(); return 1; }, getTopMostEntity: () => p.under()?.o, setCursorType() {} })));
  const Stage = R.caster(G('Stage', make())), z = () => devicePixelRatio || 1; access(Stage, 'width', () => (p.mode === 'noScale' && p.canvas?.clientWidth ? p.canvas.clientWidth / p.shrink : p.movie?.w ?? 0)); access(Stage, 'height', () => (p.mode === 'noScale' && p.canvas?.clientHeight ? p.canvas.clientHeight / p.shrink : p.movie?.h ?? 0)); access(Stage, 'scaleMode', () => p.mode, (v) => { if (p.fixed) return; const was = p.mode; p.mode = ['exactFit', 'noScale', 'noBorder', 'showAll'].find((m) => m.toLowerCase() === str(v).toLowerCase()) ?? 'showAll'; p.measure(); if (was !== p.mode && (was === 'noScale' || p.mode === 'noScale')) p.queue(2, p.root, () => cm(Stage, 'broadcastMessage', 'onResize')); }); access(Stage, 'align', () => p.align, (v) => { p.align = str(v); p.measure(); }); access(Stage, 'showMenu', () => false); access(Stage, 'displayState', () => 'normal');
  const field = () => (p.focus && !p.focus.gone && p.focus.kind === 'field' ? p.focus : null);
  R.caster(G('Selection', thing({ setFocus(t) { p.setFocus(t === null || t === undefined ? null : p.kinds.node(t)); return true; }, getFocus: () => (p.focus && !p.focus.gone ? p.focus.path() : null), setSelection(a, b) { const k = field(); if (k) { const n = k.plain.length; k.from = Math.max(0, Math.min(n, num(a) | 0)); k.to = b === undefined ? n : Math.max(0, Math.min(n, num(b) | 0)); p.dirty = true; } }, getBeginIndex: () => (field() ? Math.min(field().from, field().to) : -1), getEndIndex: () => (field() ? Math.max(field().from, field().to) : -1), getCaretIndex: () => field()?.to ?? -1, captureFocus() {} })));
  const every = (one) => (...a) => { let f, id, ms; if (R.isObj(a[0]) && typeof a[0] !== 'function') { const [o, n, t, ...r] = a; ms = num(t); f = () => { if (o.$?.gone) p.timers.delete(id); else cm(o, str(n), ...r); }; }      // the timer of something no longer on the stage does nothing, as in Flash
    else { const [g, t, ...r] = a; if (typeof g !== 'function') return undefined; ms = num(t); f = () => cm(g, undefined, ...r); } ms = Math.max(ms || 0, 10); id = ++p.timer; p.timers.set(id, { f, every: ms, due: performance.now() + ms, once: one }); return id; };
  const over = (id) => { p.timers.delete(num(id)); }; natives(global, { setInterval: every(false), setTimeout: every(true), clearInterval: over, clearTimeout: over, getTimer: () => Math.floor(p.now()), updateAfterEvent() { p.dirty = true; }, fscommand(c, a) { p.command?.(str(c), str(a)); }, eval: (n) => R.gv(p.root.Z, n), getVersion: () => 'WIN 9,0,0,0' });

  // files: tables and texts
  const fetchText = (u, done) => { fetch(p.where(u)).then((r) => (r.ok ? r.text() : undefined)).catch(() => undefined).then((t) => { if (!p.closed) p.act(() => done(t)); }); };
  const Vars = cls('LoadVars', function () {}, { load(u) { this.loaded = false; fetchText(str(u), (t) => { hide(this, { $size: t?.length ?? 0 }); cm(this, 'onData', pictureNames(p, str(u), t)); }); return true; }, onData(t) { if (t === undefined) { cm(this, 'onLoad', false); return; } cm(this, 'decode', t); this.loaded = true; cm(this, 'onLoad', true); }, decode(t) { for (const q of str(t).split('&')) { const i = q.indexOf('='); if (i > 0) try { this[decodeURIComponent(q.slice(0, i).replace(/\+/g, ' '))] = decodeURIComponent(q.slice(i + 1).replace(/\+/g, ' ')); } catch { /* not text of that kind */ } } }, onLoad() {}, getBytesLoaded() { return this.$size; }, getBytesTotal() { return this.$size; }, send() {}, sendAndLoad() {}, toString() { return ''; } }); Vars.prototype;
  cls('XML', function () { this.childNodes = arr([]); this.firstChild = null; }, { load(u) { fetchText(str(u), (t) => cm(this, 'onData', t)); return true; }, onData(t) { if (t === undefined) { cm(this, 'onLoad', false); return; } cm(this, 'parseXML', t); this.loaded = true; cm(this, 'onLoad', true); }, parseXML() {}, toString: () => '', onLoad() {} }); cls('XMLNode', function () {}); cls('XMLSocket', function () {}, { connect: () => false, send() {}, close() {} }); cls('LocalConnection', function () {}, { connect: () => true, send: () => true, close() {} });
  cls('MovieClipLoader', function () { R.caster(this); this._listeners.push(this); }, { loadClip(u, t) { const k = typeof t === 'number' ? null : p.kinds.node(t); if (!k) return false; p.loadInto(k, str(u), this); return true; }, unloadClip(t) { const k = p.kinds.node(t); if (k) p.empty(k); return true; }, getProgress() { const o = make(); o.bytesLoaded = o.bytesTotal = 1000; return o; } });
  cls('Sound', function () { hide(this, { $v: 100 }); }, { attachSound() {}, start() {}, stop() {}, loadSound() {}, setVolume(v) { this.$v = num(v); }, getVolume() { return this.$v; }, setPan() {}, getPan: () => 0, setTransform() {} }); access(global.Sound.prototype, 'duration', () => 0); access(global.Sound.prototype, 'position', () => 0);
  cls('SharedObject', function () { this.data = make(); }, { flush: () => true, clear() {}, close() {} }); natives(global.SharedObject, { getLocal() { return R.nw(global.SharedObject, []); } });
  cls('Color', function (t) { hide(this, { $k: p.kinds.node(t) }); }, { setRGB(c) { const k = this.$k, n = num(c); if (k) { k.cx = [0, 0, 0, k.cx?.[3] ?? 1, n >> 16 & 255, n >> 8 & 255, n & 255, k.cx?.[7] ?? 0]; k.mine = true; k.touch(); } }, getRGB() { const c = this.$k?.cx; return c ? (c[4] << 16 | c[5] << 8 | c[6]) >>> 0 : 0; }, setTransform(t) { const k = this.$k; if (!k || !t) return; const c = k.cx?.slice() ?? [1, 1, 1, 1, 0, 0, 0, 0]; ['ra', 'ga', 'ba', 'aa'].forEach((n, i) => { if (t[n] !== undefined) c[i] = num(t[n]) / 100; }); ['rb', 'gb', 'bb', 'ab'].forEach((n, i) => { if (t[n] !== undefined) c[4 + i] = num(t[n]); }); k.cx = c; k.mine = true; k.touch(); }, getTransform() { const c = this.$k?.cx ?? [1, 1, 1, 1, 0, 0, 0, 0], o = make(); ['ra', 'ga', 'ba', 'aa'].forEach((n, i) => { o[n] = c[i] * 100; }); ['rb', 'gb', 'bb', 'ab'].forEach((n, i) => { o[n] = c[4 + i]; }); return o; } });
  const caps = make(); Object.assign(caps, { screenResolutionX: 1024, screenResolutionY: 768, language: 'en', version: 'WIN 9,0,0,0', hasAudio: true, isDebugger: false }); const Sys = G('System', thing({ useCodepage() {} })); hide(Sys, { capabilities: caps, security: thing({ allowDomain() {}, loadPolicyFile() {} }) });

  // flash.*
  const flash = G('flash', make()), pack = (n) => { const o = make(); hide(flash, { [n]: o }); return o; }, geom = pack('geom'), fl = pack('filters'), ext = pack('external'), disp = pack('display'); pack('net'); pack('text');
  cls('Point', function (x, y) { this.x = x === undefined ? 0 : x; this.y = y === undefined ? 0 : y; }, { add(q) { return R.nw(geom.Point, [this.x + q.x, this.y + q.y]); }, subtract(q) { return R.nw(geom.Point, [this.x - q.x, this.y - q.y]); }, clone() { return R.nw(geom.Point, [this.x, this.y]); }, equals(q) { return !!q && q.x === this.x && q.y === this.y; }, offset(x, y) { this.x += x; this.y += y; }, normalize(n) { const l = Math.hypot(this.x, this.y); if (l) { this.x *= n / l; this.y *= n / l; } }, toString() { return `(x=${this.x}, y=${this.y})`; } }, { distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y), interpolate: (a, b, f) => R.nw(geom.Point, [b.x + (a.x - b.x) * f, b.y + (a.y - b.y) * f]), polar: (l, a) => R.nw(geom.Point, [l * Math.cos(a), l * Math.sin(a)]) }, geom); access(geom.Point.prototype, 'length', function () { return Math.hypot(this.x, this.y); });
  const Rect = cls('Rectangle', function (x = 0, y = 0, w = 0, h = 0) { Object.assign(this, { x, y, width: w, height: h }); }, { contains(x, y) { return x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.height; }, containsPoint(q) { return this.contains(q.x, q.y); }, clone() { return R.nw(Rect, [this.x, this.y, this.width, this.height]); }, intersects(q) { return q.x < this.x + this.width && this.x < q.x + q.width && q.y < this.y + this.height && this.y < q.y + q.height; }, offset(x, y) { this.x += x; this.y += y; }, inflate(x, y) { this.x -= x; this.y -= y; this.width += 2 * x; this.height += 2 * y; }, isEmpty() { return this.width <= 0 || this.height <= 0; } }, {}, geom); access(Rect.prototype, 'left', function () { return this.x; }); access(Rect.prototype, 'top', function () { return this.y; }); access(Rect.prototype, 'right', function () { return this.x + this.width; }); access(Rect.prototype, 'bottom', function () { return this.y + this.height; });
  const M = (o) => [num(o.a), num(o.b), num(o.c), num(o.d), num(o.tx), num(o.ty)], put = (o, m) => { [o.a, o.b, o.c, o.d, o.tx, o.ty] = m; return o; }; const Mat = cls('Matrix', function (a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0) { put(this, [a, b, c, d, tx, ty]); }, { identity() { put(this, [1, 0, 0, 1, 0, 0]); }, clone() { return R.nw(Mat, M(this)); }, concat(q) { put(this, mul(M(q), M(this))); }, invert() { put(this, inv(M(this))); }, translate(x, y) { this.tx += x; this.ty += y; }, scale(x, y) { put(this, mul([x, 0, 0, y, 0, 0], M(this))); }, rotate(r) { put(this, mul([Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0], M(this))); }, transformPoint(q) { return R.nw(geom.Point, at(M(this), q.x, q.y)); }, createGradientBox(w, h, r = 0, x = 0, y = 0) { const c = Math.cos(r), s = Math.sin(r); put(this, [c * w / 1638.4, s * h / 1638.4, -s * w / 1638.4, c * h / 1638.4, x + w / 2, y + h / 2]); } }, {}, geom);
  const CT = cls('ColorTransform', function (...a) { ['redMultiplier', 'greenMultiplier', 'blueMultiplier', 'alphaMultiplier', 'redOffset', 'greenOffset', 'blueOffset', 'alphaOffset'].forEach((n, i) => { this[n] = a[i] === undefined ? (i < 4 ? 1 : 0) : num(a[i]); }); }, {}, {}, geom), cxOf = (o) => ['redMultiplier', 'greenMultiplier', 'blueMultiplier', 'alphaMultiplier', 'redOffset', 'greenOffset', 'blueOffset', 'alphaOffset'].map((n) => num(o[n])); access(CT.prototype, 'rgb', function () { return (this.redOffset << 16 | this.greenOffset << 8 | this.blueOffset) >>> 0; }, function (c) { c = num(c); this.redMultiplier = this.greenMultiplier = this.blueMultiplier = 0; this.redOffset = c >> 16 & 255; this.greenOffset = c >> 8 & 255; this.blueOffset = c & 255; });
  const Tr = cls('Transform', function (t) { hide(this, { $k: p.kinds.node(t) }); }, {}, {}, geom); access(Tr.prototype, 'matrix', function () { return this.$k && R.nw(Mat, this.$k.m); }, function (m) { if (this.$k && m) { this.$k.setMatrix(M(m)); this.$k.mine = true; } }); access(Tr.prototype, 'colorTransform', function () { return R.nw(CT, this.$k?.cx ?? []); }, function (c) { if (this.$k && c) { this.$k.cx = cxOf(c); this.$k.mine = true; this.$k.touch(); } }); access(Tr.prototype, 'concatenatedMatrix', function () { return this.$k && R.nw(Mat, this.$k.toStage()); });
  const filter = (name, t, names, base) => { const C = cls(name, function (...a) { names.forEach((n, i) => { this[n] = a[i] === undefined ? base[i] : a[i]; }); hide(this, { $f: t, $q: (bool(this.inner) ? 128 : 0) | (bool(this.knockout) ? 64 : 0) | 32 | (num(this.quality) || 1) & 31 }); }, { clone() { return R.nw(C, names.map((n) => this[n])); } }, {}, fl); };
  filter('GlowFilter', 'glow', ['color', 'alpha', 'blurX', 'blurY', 'strength', 'quality', 'inner', 'knockout'], [0xff0000, 1, 6, 6, 2, 1, false, false]); filter('DropShadowFilter', 'shadow', ['distance', 'angle', 'color', 'alpha', 'blurX', 'blurY', 'strength', 'quality', 'inner', 'knockout', 'hideObject'], [4, 45, 0, 1, 4, 4, 1, 1, false, false, false]); filter('BlurFilter', 'blur', ['blurX', 'blurY', 'quality'], [4, 4, 1]); filter('ColorMatrixFilter', 'color', ['matrix'], [null]); filter('BevelFilter', 'bevel', ['distance', 'angle'], [4, 45]);
  cls('BitmapData', function (w, h) { this.width = num(w); this.height = num(h); }, { draw() {}, dispose() {}, copyPixels() {}, fillRect() {}, getPixel: () => 0, setPixel() {} }, { loadBitmap: () => null }, disp);
  const EI = cls('ExternalInterface', function () {}, {}, { call: (n, ...a) => globalThis[str(n)]?.(...a) ?? null, addCallback: () => true }, ext); hide(EI, { available: true });

  // What the game client provided. Questions and news go to the page: external(kind, a, b, c).
  const ask = (kind, ...a) => { const v = p.external(kind, ...a); return v === undefined ? null : v; }, news = make(); hide(global, { cwaNews: news });
  const sign = (t, s, f) => { const old = news[t]; news[t] = R.native(() => { if (typeof old === 'function') old(); cm(s, str(f)); }); };
  global.SoeGui = thing({ FR_event(a) { if (R.eq(a?.[0], 'WrapperRequest')) { const r = ask('lua', R.str(a[2]) + ':' + R.str(a[3]), ...R.list(a).slice(4)); const w = global.soe?.wrappers?.CoreWrapper?.prototype; if (w) w.m_result = r; return 0; } return ask('event', a?.[0], a?.[1], a?.[2]); }, CallLua: (a) => ask('lua', ...R.list(a)), DSGetRowCount: (a) => ask('rows', a), DSGetData: (a, b, c) => ask('data', a, b, str(c)), DSGetRowByColumn: (a, b, c) => ask('find', a, str(b), c), DSAddUpdateListener: sign, DSAddDataChangedListener: sign, DSRemoveUpdateListener(t) { news[t] = R.native(() => {}); } });
}

// ---- one clock for all windows ----
const all = globalThis.cwaMovies = new Set(); let on = false, last = 0;
const took = (f) => { const t = performance.now(); f(); return performance.now() - t; };
function beat(t) {
  on = all.size > 0; if (on) requestAnimationFrame(beat); const gap = Math.min(t - last, 250); last = t;
  let spent = 0;
  // Who got no turn in the last picture is first in this one: else a busy window would keep a newer one from ever appearing.
  for (const p of [...all].sort((a, b) => (b.passed || 0) - (a.passed || 0))) {
    if (p.closed) { all.delete(p); continue; } if (p.paused || (p.still && p.ticks > 40)) continue; p.wait += gap; p.since += gap; if (p.since > 100) { p.since = 0; p.unseen = p.ticks > 60 && !(p.canvas.checkVisibility?.({ checkOpacity: true, opacityProperty: true }) ?? true); }
    if (p.busy) { if (spent < SHARE) { p.passed = 0; spent += took(() => p.work(performance.now() + SPAN)); } else p.passed = (p.passed || 0) + 1; if (p.busy) { p.wait = Math.min(p.wait, p.period); continue; } if (p.dirty) p.since = 1e3; }
    if (p.unseen) { if (p.wait > 250) { p.wait = 0; p.runTimers(performance.now()); p.tick(); } continue; }
    let n = 0; const t0 = performance.now(); if (p.timers.size) p.runTimers(t0); while (p.wait >= p.period - 0.2 && n++ < 3) { p.wait -= p.period; p.ticks++; p.tick(); if (p.busy) break; if (p.down || p.over || p.active) p.move(false); } spent += performance.now() - t0; if (p.wait > p.period) p.wait %= p.period;
    if (p.focus?.kind === 'field' && p.active) { const b = Math.floor(t / 530) % 2 === 0; if (b !== p.blink) { p.blink = b; p.dirty = true; } }
    if (p.dirty && !p.busy) { if (spent < SHARE) { p.passed = 0; spent += took(() => p.render()); } else p.passed = (p.passed || 0) + 1; }
  }
}
const SHARE = 2;                                        // ms for all unfinished windows together in one picture
export function start(p) { Object.assign(p, { shares: true, wait: 0, since: 0, ticks: 0, unseen: false }); p.measure(); const o = p.sizes = new ResizeObserver(() => { if (!p.closed) { p.measure(); if (p.dirty && !p.busy) p.render(); } }); o.observe(p.canvas); p.stop.signal.addEventListener('abort', () => o.disconnect()); p.tick(); if (!p.busy) p.render(); all.add(p); if (!on) { on = true; last = performance.now(); requestAnimationFrame(beat); } }
export { toHtml };
