// The rules of ActionScript where they differ from JavaScript, for the translated code of the original windows (tools/avm.mjs).
// Objects are ordinary JavaScript objects with the prototypes of their own window, so two windows never see each other.
import { NAME } from '../me.js';
const SUP = Symbol('uses super'), IMPL = Symbol('interfaces'), MAKE = Symbol('make');
class Super { constructor(self, home) { this.self = self; this.home = home; } }
const protoOf = Object.getPrototypeOf, setProto = Object.setPrototypeOf, own = (o, n) => Object.prototype.hasOwnProperty.call(o, n);
const isObj = (v) => v !== null && (typeof v === 'object' || typeof v === 'function');
export const hide = (o, table) => { for (const n of Reflect.ownKeys(table)) Object.defineProperty(o, n, { value: table[n], enumerable: false, writable: true, configurable: true }); return o; };
export const access = (o, n, get, set = () => {}) => Object.defineProperty(o, n, { get, set, enumerable: false, configurable: true });

export function createValues(player) {
  const ObjProto = Object.create(null), FuncProto = Object.create(ObjProto), global = Object.create(ObjProto);
  let HOME = null, limit = 0;
  const make = (p = ObjProto) => Object.create(p);
  const native = (f, sup) => { setProto(f, FuncProto); delete f.name; delete f.length; if (sup) f[SUP] = true; return f; };
  const natives = (o, table) => { for (const n of Object.keys(table)) native(table[n]); return hide(o, table); };
  Object.defineProperty(ObjProto, '__proto__', { get() { return protoOf(this); }, set(p) { if (isObj(p) || p === null) try { setProto(this, p); } catch { /* a circle */ } }, enumerable: false, configurable: true });

  const cls = (name, ctor, methods = {}, statics = {}, where = global, parent = ObjProto) => { native(ctor); ctor.prototype = hide(make(parent), { constructor: ctor }); natives(ctor.prototype, methods); natives(ctor, statics); hide(where, { [name]: ctor }); return ctor; };

  // ---- conversions ----
  const prim = (v, first = 'valueOf') => {
    if (!isObj(v)) return v;
    if (v.$) return first === 'toString' || v.$.kind !== 'clip' ? str(v) : NaN;
    const f = v[first]; let r = typeof f === 'function' ? Reflect.apply(f, v, []) : v; if (isObj(r) && first === 'valueOf') r = v instanceof Date ? v.getTime() : str(v); return r;
  };
  function num(v) {
    if (typeof v === 'number') return v; if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'string') { const s = v.trim(); return s === '' ? NaN : /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) || /^0x[\da-f]+$/i.test(s) ? Number(s) : NaN; }
    if (v === undefined || v === null || v.$) return NaN; const p = prim(v); return isObj(p) ? NaN : num(p);
  }
  const digits = (n) => { if (Number.isInteger(n) && Math.abs(n) < 1e15) return n === 0 ? '0' : String(n); if (n !== n) return 'NaN'; if (!isFinite(n)) return n > 0 ? 'Infinity' : '-Infinity'; return String(Number(n.toPrecision(15))); };
  function str(v) {
    if (typeof v === 'string') return v; if (typeof v === 'number') return digits(v); if (v === undefined) return 'undefined'; if (v === null) return 'null'; if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (v instanceof Super) return '[object Object]'; if (v.$) return v.$.path(); if (typeof v === 'function') return '[type Function]';
    const f = v.toString, r = typeof f === 'function' ? Reflect.apply(f, v, []) : '[type Object]'; return isObj(r) ? '[type Object]' : str(r);
  }
  const bool = (v) => (typeof v === 'number' ? v === v && v !== 0 : typeof v === 'string' ? v !== '' : v !== undefined && v !== null && v !== false);
  const same = (a, b) => a === b || (a !== a && b !== b);          // the original takes 'not a number' as equal to itself
  const eq = (a, b) => {
    if (a !== a && b !== b) return true;
    if (a === b) return true; if (a === undefined || a === null) return b === undefined || b === null; if (b === undefined || b === null) return false;
    const A = isObj(a), B = isObj(b); if (A && B) return false;
    if (A) return a.$ ? str(a) === b : eq(prim(a), b); if (B) return b.$ ? str(b) === a : eq(a, prim(b));
    if (typeof a === 'string' && typeof b === 'string') return false; return num(a) === num(b);
  };
  const less = (a, b) => { if (typeof a === 'number' && typeof b === 'number') return a < b; a = prim(a); b = prim(b); return typeof a === 'string' && typeof b === 'string' ? a < b : num(a) < num(b); };
  const add = (a, b) => { if (typeof a === 'number' && typeof b === 'number') return a + b; if (typeof a === 'string' && typeof b === 'string') return a + b; const s = (v) => (isObj(v) ? (v.$ || v instanceof Date ? str(v) : prim(v)) : v); a = s(a); b = s(b); return typeof a === 'string' || typeof b === 'string' || isObj(a) || isObj(b) ? str(a) + str(b) : num(a) + num(b); };
  const type = (v) => (v === null ? 'null' : typeof v === 'object' ? (v.$?.kind === 'clip' ? 'movieclip' : 'object') : typeof v);

  // ---- properties and calls ----
  const get = (o, n) => {
    if (o === undefined || o === null) return undefined;
    if (typeof o === 'object') { if (o instanceof Super) return Reflect.get(protoOf(o.home) ?? ObjProto, n, o.self); const v = o[n]; if (v === undefined && o.__resolve !== undefined && !(n in o)) return o.__resolve(n); return v; }
    if (typeof o === 'function') return o[n]; if (typeof o === 'string') return n === 'length' ? o.length : StrProto[n]; return (typeof o === 'number' ? NumProto : BoolProto)[n];
  };
  const set = (o, n, v) => { if (o === undefined || o === null || (typeof o !== 'object' && typeof o !== 'function')) return; if (o instanceof Super) o = o.self; if (n === 'length' && Array.isArray(o)) { o.length = Math.max(0, num(v) | 0); return; } o[n] = v; };
  const owner = (o, n) => { for (let p = o; p; p = protoOf(p)) if (own(p, n)) return p; return null; };
  const run = (f, self, a) => { if (++limit > 250) { limit--; throw new Error('too deep'); } try { return Reflect.apply(f, self, a); } finally { limit--; } };
  const cm = (o, n, ...a) => {
    if (o === undefined || o === null) return undefined;
    if (o instanceof Super) return n === undefined || n === '' || n === 'undefined' ? sup(o.self, o.home, a) : superCall(o, n, a);
    if (n === undefined || n === '') { if (typeof o !== 'function') return undefined; return run(o, undefined, a); }
    const f = get(o, n); if (typeof f !== 'function') return undefined;
    if (f[SUP]) HOME = isObj(o) ? owner(o, n) : null; return run(f, o, a);
  };
  function superCall({ self, home }, n, a) { const p = protoOf(home), f = p && Reflect.get(p, n, self); if (typeof f !== 'function') return undefined; if (f[SUP]) HOME = owner(p, n); return run(f, self, a); }
  function sup(self, home, a) { const C = home && home.__constructor__; if (typeof C !== 'function') return undefined; if (C[SUP]) HOME = protoOf(home); return run(C, self, a); }
  const home = (self) => { const h = HOME; HOME = null; return h ?? (isObj(self) ? protoOf(self) : null); };
  const nw = (F, a) => {
    if (typeof F !== 'function') return undefined; const P = isObj(F.prototype) ? F.prototype : ObjProto, mk = P[MAKE];
    const o = mk ? mk(a) : make(P); if (mk && protoOf(o) !== P) setProto(o, P); if (mk && own(P, MAKE)) return o;
    if (F[SUP]) HOME = P; run(F, o, a); return o;
  };
  const ext = (C, P) => { if (typeof C !== 'function' || typeof P !== 'function') return; const p = make(isObj(P.prototype) ? P.prototype : ObjProto); hide(p, { __constructor__: P, constructor: P }); C.prototype = p; };
  const isA = (o, C) => {
    if (!isObj(o) || typeof C !== 'function') return false; const P = C.prototype;
    for (let p = protoOf(o); p; p = protoOf(p)) { if (p === P) return true; if (own(p, IMPL)) for (const I of p[IMPL]) if (I === C || (isObj(I?.prototype) && (I.prototype === P || Object.prototype.isPrototypeOf.call(P, I.prototype)))) return true; } return false;
  };
  const arr = (l) => setProto(l, ArrProto), list = (o) => { const l = []; for (let i = 0, n = num(get(o, 'length')) || 0; i < n; i++) l.push(o[i]); return l; };
  const enumerable = (o) => { const out = [], seen = new Set(); for (let p = o; isObj(p); p = protoOf(p)) { const k = Object.keys(p); for (let i = k.length; i--;) if (!seen.has(k[i])) { seen.add(k[i]); out.push(k[i]); } for (const n of Object.getOwnPropertyNames(p)) seen.add(n); } return out; };

  // ---- variables: Z = { o: where they live, up: next, c: the clip } ----
  const top = { o: global, up: null, c: null };
  const scope = (o, up) => ({ o, up, c: up?.c ?? null, w: false });
  const far = (n) => typeof n === 'string' && /[.:/]/.test(n);
  const walk = (Z, path) => { const parts = path.replace(/^\/$/, '_root').replace(/^\//, '_root.').replace(/[:/]+/g, '.').split('.').filter(Boolean).map((p) => (p === '..' ? '_parent' : p)); let v = gv(Z, parts.shift()); for (const p of parts) v = get(v, p); return v; };
  function gv(Z, n) { for (let s = Z; s; s = s.up) if (n in s.o) return s.o[n]; if (far(n)) return walk(Z, n); return n === 'this' ? Z.c?.o : undefined; }
  function sv(Z, n, v) { if (far(n)) { const i = Math.max(n.lastIndexOf('.'), n.lastIndexOf(':'), n.lastIndexOf('/')); return set(walk(Z, n.slice(0, i) || '_root'), n.slice(i + 1), v); } for (let s = Z; s; s = s.up) if (s.c && s.o === s.c.o || n in s.o) { s.o[n] = v; return undefined; } if (Z.c) Z.c.o[n] = v; return undefined; }
  const at = (Z) => { while (Z.w) Z = Z.up; return Z.o; };
  const cf = (Z, n, ...a) => {
    if (typeof n === 'function') return run(n, undefined, a);
    for (let s = Z; s; s = s.up) if (n in s.o) { const f = s.o[n]; if (f instanceof Super) return sup(f.self, f.home, a); if (typeof f !== 'function') return undefined; if (f[SUP]) HOME = isObj(s.o) && s.o !== global ? owner(s.o, n) : null; return run(f, s.w || s.c && s.o === s.c.o ? s.o : undefined, a); }
    if (far(n)) { const i = n.lastIndexOf('.'); return cm(walk(Z, n.slice(0, i)), n.slice(i + 1), ...a); } return undefined;
  };
  const clip = (Z) => Z.c, find = (Z, t) => (isObj(t) ? t.$ : t === '' || t === undefined ? Z.c : walk(Z, str(t))?.$);

  const R = { global, ObjProto, FuncProto, top, make, native, natives, cls, num, str, bool, eq, same, less, add, type, get, set, cm, cf, nw, ext, isA, arr, list, sup, home, gv, sv, scope, clip, MAKE, prim, enumerable, digits, isObj,
    more: (a, b) => less(b, a), smore: (a, b) => str(a) > str(b), seq: (a, b) => a === b,
    impl(C, ...l) { if (typeof C === 'function' && isObj(C.prototype)) hide(C.prototype, { [IMPL]: 0 }), C.prototype[IMPL] = l; }, cast: (o, C) => (isA(o, C) ? o : null),
    fn(f, s) { setProto(f, FuncProto); delete f.name; delete f.length; if (s) f[SUP] = true; f.prototype = hide(make(), { constructor: f }); return f; },
    super: (self, h) => new Super(self, h), args: (a, f) => hide(arr(a), { callee: f }), root: (Z) => Z.c?.root().o, parent: (Z) => Z.c?.parent?.o,
    obj(l) { const o = make(); for (let i = 0; i < l.length; i += 2) o[l[i]] = l[i + 1]; return o; },
    dl(Z, n, v) { at(Z)[n] = v; }, dv(Z, n) { const o = at(Z); if (!own(o, n)) o[n] = undefined; },
    del: (o, n) => { if (!isObj(o) || !own(o, n)) return false; return Reflect.deleteProperty(o, n); }, delv: (Z, n) => { for (let s = Z; s; s = s.up) if (own(s.o, n)) return Reflect.deleteProperty(s.o, n); return false; },
    names(o, S) { S.push(null); if (isObj(o)) { const l = enumerable(o); for (let i = l.length; i--;) S.push(l[i]); } },
    stage: (n) => player.stage ?? n,                        // a minigame starts itself at a fixed stage when no server answers: this is the stage that was chosen
    player: (n) => (num(n) === 0 ? NAME : 'player' + str(n)),        // the two-player games call the player at this computer player0
    random: (n) => Math.floor(Math.random() * num(n)) || 0, time: () => Math.floor(player.now()), trace() {}, quiet() { player.quiet(); },
    within: (Z, o) => ({ o: isObj(o) ? o : make(), up: Z, c: Z.c, w: true }),
    jump(Z, f, play) { Z.c.goto(f, play === undefined ? null : !!play); }, url: (Z, u, t, fl) => player.url(Z, str(u), t, fl),
    oldget: (Z, t, i) => find(Z, t)?.o[OLD[num(i)]], oldset: (Z, t, i, v) => { const n = find(Z, t); if (n) n.o[OLD[num(i)]] = v; }, gone: (Z, t) => find(Z, t)?.leave(), twin: (Z, t, n, d) => { const c = find(Z, t); if (c) cm(c.o, 'duplicateMovieClip', n, num(d) - 16384); },
  };
  const OLD = ['_x', '_y', '_xscale', '_yscale', '_currentframe', '_totalframes', '_alpha', '_visible', '_width', '_height', '_rotation', '_target', '_framesloaded', '_name', '_droptarget', '_url', '_highquality', '_focusrect', '_soundbuftime', '_quality', '_xmouse', '_ymouse'];

  // ---- the built-in classes that only deal with values ----
  const spot = (f, self) => { for (let p = isObj(self) ? self : null; p; p = protoOf(p)) for (const n of Object.getOwnPropertyNames(p)) { const d = Object.getOwnPropertyDescriptor(p, n); if (d.value === f) return p; } return null; };
  natives(FuncProto, { call(self, ...a) { if (this[SUP]) HOME = spot(this, self); return run(this, self, a); }, apply(self, a) { if (this[SUP]) HOME = spot(this, self); return run(this, self, isObj(a) ? list(a) : []); } });
  const Obj = native(function (v) { return isObj(v) ? v : make(); }); Obj.prototype = ObjProto; hide(global, { Object: Obj }); hide(ObjProto, { constructor: Obj });
  natives(ObjProto, { toString() { return typeof this === 'function' ? '[type Function]' : '[object Object]'; }, toLocaleString() { return str(this); }, valueOf() { return this; }, hasOwnProperty(n) { return own(this, n); }, isPrototypeOf(o) { return isObj(o) && Object.prototype.isPrototypeOf.call(this, o); }, isPropertyEnumerable(n) { return Object.prototype.propertyIsEnumerable.call(this, n); },
    addProperty(n, g, s) { if (!n || typeof g !== 'function') return false; const supG = g[SUP], supS = s && s[SUP], o = this; Object.defineProperty(this, n, { get() { if (supG) HOME = o; return run(g, this, []); }, set: typeof s === 'function' ? function (v) { if (supS) HOME = o; run(s, this, [v]); } : () => {}, enumerable: true, configurable: true }); return true; },
    watch(n, f, data) { let v = this[n]; const o = this; Object.defineProperty(this, n, { get: () => v, set(x) { v = f.call(o, n, v, x, data); }, enumerable: true, configurable: true }); return true; }, unwatch(n) { const v = this[n]; delete this[n]; this[n] = v; return true; } });
  natives(Obj, { registerClass(n, C) { player.classes.set(str(n), C); return true; } });
  cls('Function', function () {}); global.Function.prototype = FuncProto;
  natives(global, { ASSetPropFlags(o, names, on, off = 0) { if (!isObj(o)) return; const l = names === null || names === undefined ? Object.getOwnPropertyNames(o) : typeof names === 'string' ? names.split(',') : list(names);
    for (const n of l) { const d = Object.getOwnPropertyDescriptor(o, n); if (!d?.configurable) continue; if (num(off) & 1) d.enumerable = true; if (num(on) & 1) d.enumerable = false; Object.defineProperty(o, n, d); } },
    parseInt(s, r) { return parseInt(str(s), r === undefined ? undefined : num(r)); }, parseFloat(s) { return parseFloat(str(s)); }, isNaN(v) { return Number.isNaN(num(v)); }, isFinite(v) { return Number.isFinite(num(v)); }, escape(s) { return encodeURIComponent(str(s)).replace(/[-_.!~*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()); }, unescape(s) { try { return decodeURIComponent(str(s)); } catch { return unescape(str(s)); } }, trace() {} });
  hide(global, { NaN, Infinity, _global: global, newline: '\n' });

  const StrProto = make(), NumProto = make(), BoolProto = make(), ArrProto = make();
  const wrap = (P, f) => { P.valueOf = native(function () { return isObj(this) ? this.v : this; }); hide(P, { valueOf: P.valueOf }); P[MAKE] = ([v]) => hide(make(P), { v: f(v) }); };
  const Str = native(function (v) { return v === undefined && !arguments.length ? '' : str(v); }), Num = native(function (v) { return arguments.length ? num(v) : 0; }), Bool = native(function (v) { return bool(v); }), Arr = native(function (...a) { return arr(a.length === 1 && typeof a[0] === 'number' ? new Array(a[0] | 0) : a); });
  Str.prototype = StrProto; Num.prototype = NumProto; Bool.prototype = BoolProto; Arr.prototype = ArrProto;
  hide(StrProto, { constructor: Str }); hide(NumProto, { constructor: Num }); hide(BoolProto, { constructor: Bool }); hide(ArrProto, { constructor: Arr }); hide(global, { String: Str, Number: Num, Boolean: Bool, Array: Arr });
  wrap(StrProto, (v) => (v === undefined ? '' : str(v))); wrap(NumProto, (v) => (v === undefined ? 0 : num(v))); wrap(BoolProto, bool); hide(ArrProto, { [MAKE]: (a) => Arr(...a), [Symbol.iterator]: Array.prototype.values });
  const S = (o) => (typeof o === 'string' ? o : isObj(o) && 'v' in o ? str(o.v) : str(o)), I = (v, d = 0) => { const n = num(v); return n !== n ? d : Math.trunc(n); };
  natives(StrProto, { toString() { return S(this); }, charAt(i) { return S(this).charAt(I(i)); }, charCodeAt(i) { return S(this).charCodeAt(I(i)); }, indexOf(x, i) { return S(this).indexOf(str(x), I(i)); }, lastIndexOf(x, i) { return S(this).lastIndexOf(str(x), i === undefined ? Infinity : I(i)); }, substr(i, n) { return S(this).substr(I(i), n === undefined ? undefined : I(n)); }, substring(a, b) { return S(this).substring(I(a), b === undefined ? undefined : I(b)); }, slice(a, b) { return S(this).slice(I(a), b === undefined ? undefined : I(b)); },
    split(d, n) { const l = d === undefined ? [S(this)] : S(this).split(str(d)); return arr(n === undefined ? l : l.slice(0, I(n))); }, toUpperCase() { return S(this).toUpperCase(); }, toLowerCase() { return S(this).toLowerCase(); }, concat(...a) { return S(this) + a.map(str).join(''); } });
  access(StrProto, 'length', function () { return S(this).length; }); natives(Str, { fromCharCode(...a) { return String.fromCharCode(...a.map(num)); } });
  natives(NumProto, { toString(r) { const v = isObj(this) ? this.v : this; return r === undefined || num(r) === 10 ? digits(v) : Math.trunc(v).toString(num(r)); } }); natives(BoolProto, { toString() { return String(isObj(this) ? this.v : this); } });
  hide(Num, { MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE, NaN, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity });
  const A = Array.prototype, order = (flags, desc) => { const f = flags | 0, s = (a, b) => { if (f & 16) { const x = num(a), y = num(b); return x < y ? -1 : x > y ? 1 : 0; } let x = str(a), y = str(b); if (f & 1) { x = x.toLowerCase(); y = y.toLowerCase(); } return x < y ? -1 : x > y ? 1 : 0; }; return f & 2 ? (a, b) => -s(a, b) : s; };
  natives(ArrProto, { push(...a) { return A.push.apply(this, a); }, pop() { return A.pop.call(this); }, shift() { return A.shift.call(this); }, unshift(...a) { return A.unshift.apply(this, a); }, reverse() { return A.reverse.call(this); }, slice(a, b) { return arr(list(this).slice(I(a), b === undefined ? undefined : I(b))); }, splice(...a) { const l = [...this], r = l.splice(I(a[0]), a.length > 1 ? I(a[1]) : l.length, ...a.slice(2)); this.length = 0; for (const v of l) A.push.call(this, v); return arr(r); },
    concat(...a) { return arr([...list(this), ...a.flatMap((x) => (Array.isArray(x) ? [...x] : [x]))]); }, join(d) { return list(this).map(str).join(d === undefined ? ',' : str(d)); }, toString() { return list(this).map(str).join(','); },
    sort(...a) { const f = typeof a[0] === 'function' ? a.shift() : null, fl = num(a[0]) || 0, c = f ? (x, y) => (num(run(f, undefined, [x, y])) || 0) * (fl & 2 ? -1 : 1) : order(fl); if (fl & 8) return arr([...A.keys.call(this)].sort((x, y) => c(this[x], this[y]))); const l = [...this].sort((x, y) => (x === undefined || y === undefined ? (x === y ? 0 : x === undefined ? 1 : -1) : c(x, y))); l.forEach((v, i) => { this[i] = v; }); return this; },
    sortOn(k, fl) { const ks = Array.isArray(k) ? [...k] : [k], fs = ks.map((_, i) => num(Array.isArray(fl) ? fl[i] : fl) || 0), cs = fs.map((f) => order(f)), c = (x, y) => { for (let i = 0; i < ks.length; i++) { const r = cs[i](get(x, ks[i]), get(y, ks[i])); if (r) return r; } return 0; }; if (fs[0] & 8) return arr([...A.keys.call(this)].sort((x, y) => c(this[x], this[y]))); const l = [...this].sort(c); l.forEach((v, i) => { this[i] = v; }); return this; } });
  hide(Arr, { CASEINSENSITIVE: 1, DESCENDING: 2, UNIQUESORT: 4, RETURNINDEXEDARRAY: 8, NUMERIC: 16 });
  const M = make(); hide(global, { Math: M }); for (const n of ['abs', 'acos', 'asin', 'atan', 'atan2', 'ceil', 'cos', 'exp', 'floor', 'log', 'pow', 'sin', 'sqrt', 'tan']) natives(M, { [n]: (...a) => Math[n](...a.map(num)) });
  // by comparing, not with JavaScript's own: with those, a list measured while it had no columns yet gets a scroll position that is no number and keeps it, and so stays empty (tabs of HouseSelect, categories of HouseEditWindow)
  natives(M, { max(...a) { return a.length ? a.map(num).reduceRight((y, x) => (x > y ? x : y)) : -Infinity; }, min(...a) { return a.length ? a.map(num).reduceRight((y, x) => (x < y ? x : y)) : Infinity; }, round(v) { return Math.floor(num(v) + 0.5); }, random() { return Math.random(); } }); hide(M, { PI: Math.PI, E: Math.E, LN2: Math.LN2, LN10: Math.LN10, LOG2E: Math.LOG2E, LOG10E: Math.LOG10E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2 });
  const Dat = cls('Date', function () { return new Date().toString(); }); hide(Dat.prototype, { [MAKE]: (a) => { a = a.map(num); if (a.length > 1 && a[0] >= 0 && a[0] < 100) a[0] += 1900; return new Date(...a); } });
  for (const n of Object.getOwnPropertyNames(Date.prototype)) if (/^(get|set|to(String|UTC)|valueOf)/.test(n)) natives(Dat.prototype, { [n](...a) { return Date.prototype[n].apply(this, a.map(num)); } }); natives(Dat.prototype, { getYear() { return this.getFullYear() - 1900; } }); natives(Dat, { UTC(...a) { return Date.UTC(...a.map(num)); } });

  // ---- listeners ----
  const cast = { addListener(l) { cm(this, 'removeListener', l); (this._listeners ??= arr([])).push(l); return true; }, removeListener(l) { const a = this._listeners, i = a ? A.indexOf.call(a, l) : -1; if (i < 0) return false; this._listeners = arr([...a].filter((x) => x !== l)); return true; }, broadcastMessage(n, ...a) { for (const l of [...(this._listeners ?? [])]) cm(l, n, ...a); return true; } };
  natives(global, Object.fromEntries(Object.entries(cast).map(([n, f]) => ['$' + n, f])));
  R.caster = (o) => { hide(o, { addListener: global.$addListener, removeListener: global.$removeListener, broadcastMessage: global.$broadcastMessage, _listeners: arr([]) }); return o; };
  hide(global, { AsBroadcaster: make() }); natives(global.AsBroadcaster, { initialize(o) { R.caster(o); } });
  R.clear = () => { limit = 0; HOME = null; };
  return R;
}
