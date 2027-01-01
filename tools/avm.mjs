// Translates the code of the original files (ActionScript bytecode) into JavaScript functions, see build-flash.mjs.
// Values stay as they are in JavaScript; what behaves differently goes through the helpers of web/src/movie/values.js (R.*).
const J = JSON.stringify;
const EVERY = { 0x47: 'add', 0x49: 'eq', 0x48: 'less', 0x67: 'more', 0x68: 'smore' };
const NUM = { 0x0b: '-', 0x0c: '*', 0x0d: '/', 0x3f: '%' }, BIT = { 0x60: '&', 0x61: '|', 0x62: '^', 0x63: '<<', 0x64: '>>', 0x65: '>>>' };

function decode(b, from, to) {
  const l = []; let p = from;
  while (p < to) { const at = p, op = b[p++]; if (!op) { l.push({ at, op: 0, end: to }); break; } let n = 0; if (op >= 128) { n = b.readUInt16LE(p); p += 2; } const i = { at, op, d: p, n, end: p + n };
    if (op === 0x9b || op === 0x8e) { const q = header(b, op, p); i.fn = q; i.end = q.end; } l.push(i); p = i.end; }
  return l;
}
const zstr = (b, p) => { const e = b.indexOf(0, p); return [b.toString('utf8', p, e), e + 1]; };
function header(b, op, p) {
  let name, n, flags = 0, regs = 4, args = []; [name, p] = zstr(b, p); n = b.readUInt16LE(p); p += 2;
  if (op === 0x8e) { regs = b[p++]; flags = b.readUInt16LE(p); p += 2; }
  while (n--) { let r = 0, a; if (op === 0x8e) r = b[p++]; [a, p] = zstr(b, p); args.push([r, a]); }
  const size = b.readUInt16LE(p); p += 2; return { name, flags, regs, args, from: p, end: p + size, two: op === 0x8e };
}
const bool = (x) => /^(true|false)$|^!|^R\.(eq|less|more|smore|seq|has|isA)\(/.test(x) ? x : `R.bool(${x})`;
const num = (x) => (/^-?[\d.]+(e[+-]?\d+)?$/.test(x) ? (x[0] === '-' ? `(${x})` : x) : `R.num(${x})`);
const pure = (x) => /^(-?[\d.]+(e[+-]?\d+)?|"([^"\\]|\\.)*"|true|false|null|undefined|NaN|Infinity|-Infinity|r\d+|t\d+|this)$/.test(x);

// Returns the source of one function body. Blocks between jumps become the cases of a switch; values on the stack become variables.
function body(b, from, to, pool, ctx) {
  const code = decode(b, from, to), index = new Map(code.map((i, k) => [i.at, k])), starts = new Set([from]), ends = new Map();
  let dynamic = false;
  for (const i of code) {
    if (i.op === 0x99 || i.op === 0x9d) { i.to = i.end + b.readInt16LE(i.d); starts.add(i.to); starts.add(i.end); }
    if (i.op === 0x46 || i.op === 0x55) dynamic = true;                    // "for in" leaves as many values on the stack as there are names
    if (i.op === 0x94) { const e = i.end + b.readUInt16LE(i.d); ends.set(e, (ends.get(e) ?? 0) + 1); starts.add(e); }
    if (i.op === 0x3e || i.op === 0) starts.add(i.end);
  }
  for (const s of starts) if (s < to && !index.has(s)) throw new Error('jump into the middle of an instruction');
  const order = [...starts].filter((s) => s < to).sort((x, y) => x - y), caseOf = new Map(order.map((s, k) => [s, k]));
  const run = (dyn) => {
    const depth = new Map([[from, 0]]), text = []; let temps = 0, slots = 0; const regs = new Set();
    let bad = false, uses = { L: false };
    const todo = [from], done = new Map();
    while (todo.length) {
      const start = todo.shift(); if (done.has(start)) continue;
      const o = [], st = []; if (!dyn) for (let i = 0; i < depth.get(start); i++) st.push(`s${i}`);
      const pop = () => (st.length ? st.pop() : dyn ? hold('S.pop()') : 'undefined');
      const hold = (x) => { const t = 't' + temps++; o.push(`${t}=${x};`); return t; };
      const act = (x) => { st.push(hold(x)); };
      const settle = () => { for (let i = 0; i < st.length; i++) if (!pure(st[i])) st[i] = hold(st[i]); };
      const goes = (x) => { if (x >= to) return; if (depth.has(x)) { if (!dyn && depth.get(x) !== st.length) bad = true; } else depth.set(x, st.length); todo.push(x); };
      const spill = () => { if (dyn) { if (st.length) o.push(`S.push(${st.join(',')});`); st.length = 0; return; }
        const clash = st.some((x, i) => /^s\d+$/.test(x) && x !== `s${i}`); if (clash) for (let i = 0; i < st.length; i++) if (/^s\d+$/.test(st[i]) && st[i] !== `s${i}`) st[i] = hold(st[i]);
        st.forEach((x, i) => { if (x !== `s${i}`) o.push(`s${i}=${x};`); st[i] = `s${i}`; }); slots = Math.max(slots, st.length); };
      const jump = (x) => (x >= to ? 'return;' : `p=${caseOf.get(x)};continue;`);
      const args = () => { const n = Number(pop()), l = []; if (!Number.isInteger(n)) { bad = true; return []; } for (let i = 0; i < n; i++) l.push(pop()); return l; };
      const k = index.get(start); let i, stop = false;
      for (let e = ends.get(start) ?? 0; e--;) o.push('Z=Z.up;');
      for (let q = k; q < code.length && !stop; q++) {
        i = code[q]; if (q !== k && starts.has(i.at)) { spill(); goes(i.at); o.push(`p=${caseOf.get(i.at)};`, '//fall'); stop = true; break; }
        const { op, d } = i;
        if (op === 0x96) {
          for (let p = d; p < i.end;) { const t = b[p++];
            if (t === 0) { const [s, e] = zstr(b, p); st.push(J(s)); p = e; } else if (t === 1) { st.push(String(b.readFloatLE(p))); p += 4; } else if (t === 2) st.push('null'); else if (t === 3) st.push('undefined');
            else if (t === 4) { const r = b[p++]; regs.add(r); st.push('r' + r); } else if (t === 5) st.push(b[p++] ? 'true' : 'false');
            else if (t === 6) { const v = Buffer.concat([b.subarray(p + 4, p + 8), b.subarray(p, p + 4)]).readDoubleLE(0); st.push(Object.is(v, -0) ? '0' : String(v)); p += 8; } else if (t === 7) { st.push(String(b.readInt32LE(p))); p += 4; }
            else if (t === 8) st.push(J(pool.l[b[p++]] ?? '')); else if (t === 9) { st.push(J(pool.l[b.readUInt16LE(p)] ?? '')); p += 2; } else throw new Error('push ' + t); }
        } else if (op === 0x88) { const l = []; let n = b.readUInt16LE(d), p = d + 2, s; while (n--) { [s, p] = zstr(b, p); l.push(s); } pool.l = l; }
        else if (op === 0x87) { const r = b[d]; regs.add(r); let v = pop(); if (!pure(v)) v = hold(v); for (let x = 0; x < st.length; x++) if (st[x] === 'r' + r) st[x] = hold(st[x]); if (v !== 'r' + r) o.push(`r${r}=${v};`); st.push(v === 'r' + r ? v : /^[rs]\d/.test(v) ? 'r' + r : v); }
        else if (op === 0x17) { if (st.length) st.pop(); else if (dyn) o.push('S.pop();'); }
        else if (op === 0x4c) { const v = pop(); st.push(v, v); } else if (op === 0x4d) { const x = pop(), y = pop(); st.push(x, y); }
        else if (op === 0x1c) { const n = pop(); act(n === '"this"' ? 'this' : `R.gv(Z,${n})`); }
        else if (op === 0x1d) { const v = pop(), n = pop(); o.push(`R.sv(Z,${n},${v});`); }
        else if (op === 0x3c) { const v = pop(), n = pop(); o.push(`R.dl(Z,${n},${v});`); } else if (op === 0x41) o.push(`R.dv(Z,${pop()});`);
        else if (op === 0x4e) { const n = pop(), x = pop(); act(`R.get(${x},${n})`); } else if (op === 0x4f) { const v = pop(), n = pop(), x = pop(); o.push(`R.set(${x},${n},${v});`); }
        else if (op === 0x3d) { const n = pop(), a = args(); act(n === '"super"' && ctx.sup ? `R.sup(this,H,[${a}])` : `R.cf(Z,${[n, ...a]})`); }
        else if (op === 0x52) { const n = pop(), x = pop(), a = args(); act(`R.cm(${[x, n, ...a]})`); }
        else if (op === 0x40) { const n = pop(), a = args(); act(`R.nw(R.gv(Z,${n}),[${a}])`); }
        else if (op === 0x53) { const n = pop(), x = pop(), a = args(); act(`R.nw(${n === '""' || n === 'undefined' ? x : `R.get(${x},${n})`},[${a}])`); }
        else if (op === 0x42) act(`R.arr([${args()}])`);
        else if (op === 0x43) { const n = Number(pop()), l = []; for (let x = 0; x < n; x++) { const v = pop(), m = pop(); l.unshift(m, v); } act(`R.obj([${l}])`); }
        else if (EVERY[op]) { const y = pop(), x = pop(); act(`R.${EVERY[op]}(${x},${y})`); }
        else if (NUM[op]) { const y = pop(), x = pop(); act(`${num(x)}${NUM[op]}${num(y)}`); } else if (op === 0x0a) { const y = pop(), x = pop(); act(`${num(x)}+${num(y)}`); }
        else if (BIT[op]) { const y = pop(), x = pop(); act(op === 0x65 ? `(${num(x)}>>>${num(y)})|0` : `${num(x)}${BIT[op]}${num(y)}`); }
        else if (op === 0x66) { const y = pop(), x = pop(); act(`R.same(${x},${y})`); } else if (op === 0x12) act(`!${bool(pop())}`);
        else if (op === 0x10) { const y = pop(), x = pop(); act(`${bool(x)}&&${bool(y)}`); } else if (op === 0x11) { const y = pop(), x = pop(); act(`${bool(x)}||${bool(y)}`); }
        else if (op === 0x50) act(`${num(pop())}+1`); else if (op === 0x51) act(`${num(pop())}-1`); else if (op === 0x18) act(`Math.trunc(${num(pop())})||0`);
        else if (op === 0x4a) act(num(pop())); else if (op === 0x4b) act(`R.str(${pop()})`); else if (op === 0x21) { const y = pop(), x = pop(); act(`R.str(${x})+R.str(${y})`); }
        else if (op === 0x44) act(`R.type(${pop()})`); else if (op === 0x54) { const y = pop(), x = pop(); act(`R.isA(${x},${y})`); } else if (op === 0x2b) { const x = pop(), y = pop(); act(`R.cast(${x},${y})`); }
        else if (op === 0x2c) { const c = pop(); const l = args(); o.push(`R.impl(${[c, ...l]});`); }
        else if (op === 0x69) { const p2 = pop(), c = pop(); o.push(`R.ext(${c},${p2});`); }
        else if (op === 0x3a) { const n = pop(), x = pop(); act(`R.del(${x},${n})`); } else if (op === 0x3b) act(`R.delv(Z,${pop()})`);
        else if (op === 0x46) { const n = pop(); spill(); o.push(`R.names(R.gv(Z,${n}),S);`); } else if (op === 0x55) { const n = pop(); spill(); o.push(`R.names(${n},S);`); }
        else if (op === 0x30) act(`R.random(${pop()})`); else if (op === 0x34) act('R.time()'); else if (op === 0x26) o.push(`R.trace(${pop()});`);
        else if (op === 0x32) act(`String.fromCharCode(${num(pop())})`); else if (op === 0x33) act(`R.str(${pop()}).charCodeAt(0)`);
        else if (op === 0x06) o.push('R.clip(Z).play();'); else if (op === 0x07) o.push('R.clip(Z).stop();'); else if (op === 0x04) o.push('R.clip(Z).nextFrame();'); else if (op === 0x05) o.push('R.clip(Z).prevFrame();'); else if (op === 0x09) o.push('R.quiet();');
        else if (op === 0x81) o.push(`R.jump(Z,${b.readUInt16LE(d) + 1});`); else if (op === 0x8c) o.push(`R.jump(Z,${J(zstr(b, d)[0])});`);
        else if (op === 0x9f) o.push(`R.jump(Z,${pop()},${b[d] & 1});`);
        else if (op === 0x83) { const [u, p2] = zstr(b, d); o.push(`R.url(Z,${J(u)},${J(zstr(b, p2)[0])},0);`); } else if (op === 0x9a) { const t = pop(), u = pop(); o.push(`R.url(Z,${u},${t},${b[d]});`); }
        else if (op === 0x22) { const n = pop(), x = pop(); act(`R.oldget(Z,${x},${n})`); } else if (op === 0x23) { const v = pop(), n = pop(), x = pop(); o.push(`R.oldset(Z,${x},${n},${v});`); }
        else if (op === 0x25) o.push(`R.gone(Z,${pop()});`); else if (op === 0x24) { const dd = pop(), n = pop(), x = pop(); o.push(`R.twin(Z,${x},${n},${dd});`); }
        else if (op === 0x94) o.push(`Z=R.within(Z,${pop()});`);
        else if (op === 0x9b || op === 0x8e) { const src = func(b, i.fn, pool, ctx); if (i.fn.name) o.push(`R.dl(Z,${J(i.fn.name)},${src});`); else act(src); }
        else if (op === 0x3e) { o.push(`return ${pop()};`); stop = true; } else if (op === 0) { o.push('return;'); stop = true; }
        else if (op === 0x99) { spill(); goes(i.to); o.push(jump(i.to)); stop = true; }
        else if (op === 0x9d) { const c = bool(pop()); let cc = c; if (!dyn && /\bs\d+\b/.test(c)) cc = bool(hold(c)); spill(); goes(i.to); goes(i.end); o.push(`if(${cc}){${jump(i.to)}}`, i.end >= to ? 'return;' : `p=${caseOf.get(i.end)};`, i.end >= to ? '' : '//fall'); stop = true; }
        else throw new Error('op ' + op.toString(16));
        if (st.length > 400) throw new Error('stack');
      }
      if (!stop) o.push('return;'); done.set(start, o);
    }
    const vars = []; for (const r of regs) if (!ctx.given?.has(r)) vars.push('r' + r); for (let i = 0; i < temps; i++) vars.push('t' + i); for (let i = 0; i < slots; i++) vars.push('s' + i); if (dyn) vars.push('S=[]');
    // blocks in the order of the file, so that most of them simply run on into the next
    const list = order.filter((s) => done.has(s)); let src;
    const lines = list.map((s, n) => { const o = done.get(s); if (o.at(-1) === '//fall') { o.pop(); const next = list[n + 1]; if (o.at(-1) === `p=${caseOf.get(next)};`) o.pop(); else o.push('continue;'); } return o.join(''); });
    if (!list.length) src = ''; else if (list.length === 1 && !/continue;/.test(lines[0])) src = lines[0].replace(/return;$/, ''); else { vars.push('p=0'); src = 'for(;;)switch(p){' + list.map((s, n) => `case ${caseOf.get(s)}:${lines[n]}`).join('\n') + '}'; }
    return { bad, src: (vars.length ? `let ${vars.join(',')};` : '') + src };
  };
  const keep = pool.l; let r = dynamic ? { bad: true } : run(false); if (r.bad) { pool.l = keep; r = run(true); }
  return r.src;
}

function func(b, f, pool, up) {
  const given = new Set(), pre = []; let r = 1; const F = f.flags, sup = f.two ? !(F & 8) : true;
  const uses = b.subarray(f.from, f.end);
  if (f.two) {                                             // which registers start with what
    const give = (x) => { given.add(r); pre.push(`r${r++}=${x}`); };
    if (F & 1) give('this'); if (F & 4) give('R.args(A,F)'); if (F & 16) give('R.super(this,H)'); if (F & 64) give('R.root(Z)'); if (F & 128) give('R.parent(Z)'); if (F & 256) give('R.global');
  }
  const names = []; f.args.forEach(([reg, name], i) => { if (reg) { if (given.has(reg)) pre.push(`r${reg}=A[${i}]`); else { given.add(reg); pre.push(`r${reg}=A[${i}]`); } } else names.push([name, i]); });
  const inner = body(b, f.from, f.end, { l: pool.l }, { given, sup });
  const wantH = /\bH\b/.test(inner) || pre.some((x) => /\bH\b/.test(x)), wantSuperVar = f.two ? sup && !(F & 16) && /R\.gv\(Z,"super"\)/.test(inner) : /R\.gv\(Z,"super"\)/.test(inner);
  const wantArgs = /R\.gv\(Z,"arguments"\)/.test(inner), wantF = wantArgs || pre.some((x) => /R\.args/.test(x)), home = wantH || wantSuperVar;
  const scope = `const L=Object.create(null);let Z=R.scope(L,Z0);${names.map(([n, i]) => `L[${J(n)}]=A[${i}];`).join('')}${wantArgs ? 'L.arguments=R.args(A,F);' : ''}${wantSuperVar ? 'L.super=R.super(this,H);' : ''}`;
  const needs = /\bZ\b/.test(inner) || pre.some((x) => /\bZ\b/.test(x)) || names.length;
  return `R.fn(function ${wantF ? 'F' : ''}(...A){${home ? 'const H=R.home(this);' : ''}${needs ? scope : ''}${pre.length ? `let ${pre.join(',')};` : ''}${inner}},${home ? 1 : 0},Z)`.replace(/Z0/g, 'Z1').replace(/^R\.fn\(/, needs ? 'R.fn((Z1=>' : 'R.fn(').replace(/},(\d),Z\)$/, needs ? '})(Z),$1,Z)' : '},$1,Z)');
}
// A script of a frame or an event: runs with `this` = the clip and Z = its scope.
export const script = (b) => `function(Z){${body(b, 0, b.length, { l: [] }, { sup: false })}}`;
