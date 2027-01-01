// Turns the original windows, minigames and wall screens (extracted/swf) into files the page runs by itself, without Flash:
//   web/assets/movies/<name>.js   layout, frames and the original code as JavaScript (tools/avm.mjs)
//   web/assets/movies/<name>.bin  its pictures, one after another
//   web/assets/movies/font.json   the game's letters
// node tools/build-flash.mjs [name ...]      without names: everything the page uses
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSwf } from './swf.mjs';
import { script } from './avm.mjs';
import { repaint, trim } from './currency.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), SWF = join(ROOT, 'extracted/swf'), OUT = join(ROOT, 'web/assets/movies');
const n3 = (v) => +(v).toFixed(3), px = (v) => n3(v / 20);

// ---- outlines ----
function loops(edges) {                                    // edges [x0,y0,(cx,cy,)x1,y1] joined into closed runs
  const from = new Map(), key = (x, y) => x + ',' + y; for (const e of edges) { const k = key(e[0], e[1]); (from.get(k) ?? from.set(k, []).get(k)).push(e); } const out = []; let left = edges.length; const used = new Set();
  for (const e0 of edges) { if (used.has(e0)) continue; const run = []; let e = e0; while (e) { used.add(e); left--; run.push(e); const l = from.get(key(e.at(-2), e.at(-1))); let nx = null; while (l?.length) { const c = l.pop(); if (!used.has(c)) { nx = c; break; } } e = nx; } out.push(run); } return out;
}
const draw = (runs, k = 20) => runs.map((r) => { let s = `M${n3(r[0][0] / k)} ${n3(r[0][1] / k)}`; for (const e of r) s += e.length === 4 ? `L${n3(e[2] / k)} ${n3(e[3] / k)}` : `Q${n3(e[2] / k)} ${n3(e[3] / k)} ${n3(e[4] / k)} ${n3(e[5] / k)}`; const l = r.at(-1); return s + (l.at(-2) === r[0][0] && l.at(-1) === r[0][1] ? 'Z' : ''); }).join('');
const flip = (e) => (e.length === 4 ? [e[2], e[3], e[0], e[1]] : [e[4], e[5], e[2], e[3], e[0], e[1]]);
const rectOf = (runs) => { if (runs.length !== 1) return null; const r = runs[0].filter((e) => e.length === 4); if (r.length !== runs[0].length || r.length < 4) return null; if (r.some((e) => e[0] !== e[2] && e[1] !== e[3])) return null; const X = new Set(r.map((e) => e[0])), Y = new Set(r.map((e) => e[1])); if (X.size !== 2 || Y.size !== 2 || r.at(-1)[2] !== r[0][0] || r.at(-1)[3] !== r[0][1]) return null; const x = [...X].sort((a, b) => a - b), y = [...Y].sort((a, b) => a - b); return [px(x[0]), px(x[1]), px(y[0]), px(y[1])]; };
const col = (c) => [c[0], c[1], c[2], n3(c[3])];
const fillOut = (f) => (f.c ? { c: col(f.c) } : f.g ? { g: f.g, m: f.m, stops: f.stops.map(([a, c]) => [n3(a), col(c)]), ...(f.focal !== undefined ? { focal: f.focal } : {}) } : { b: f.b, m: [f.m[0] / 20, f.m[1] / 20, f.m[2] / 20, f.m[3] / 20, f.m[4], f.m[5]], ...(f.rep ? { rep: 1 } : {}) });
function look(layers) {
  const fills = [], lines = [];
  for (const L of layers) {
    const e = L.e.filter(Boolean);
    (L.fills ?? []).forEach((f, i) => { const mine = []; for (const q of e) { const g = q.slice(3); if (q[0] === q[1]) continue; if (q[1] === i + 1) mine.push(g); if (q[0] === i + 1) mine.push(flip(g)); } if (!mine.length || f.b === 65535) return; const runs = loops(mine), r = rectOf(runs); fills.push({ ...fillOut(f), p: draw(runs), ...(r ? { rect: r } : {}) }); });
    (L.lines ?? []).forEach((l, i) => { const runs = []; let run = null; for (const q of L.e) { if (!q || q[2] !== i + 1) { run = null; continue; } const g = q.slice(3); if (run && run.at(-1).at(-2) === g[0] && run.at(-1).at(-1) === g[1]) run.push(g); else runs.push(run = [g]); } if (runs.length) lines.push({ p: draw(runs), w: l.w, c: col(l.c ?? l.f?.c ?? l.f?.stops?.[0]?.[1] ?? [0, 0, 0, 1]), cap: l.cap ?? 0, join: l.join ?? 0 }); });
  }
  return { fills, lines };
}
const mix = (a, b, t) => a + (b - a) * t, mixes = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
function morphAt(c, t) {
  const a = c.a.filter(Boolean), b = c.b.filter(Boolean), e = []; let last = null, k = 0;
  for (const q of c.a) { if (!q) { e.push(null); continue; } const w = b[k++]; if (!w) break; const A = q.slice(3), B = w.slice(3), curve = A.length === 6 || B.length === 6, up = (z) => (curve && z.length === 4 ? [z[0], z[1], (z[0] + z[2]) / 2, (z[1] + z[3]) / 2, z[2], z[3]] : z), m = mixes(up(A), up(B), t).map(Math.round); e.push([q[0], q[1], q[2], ...m]); }
  const fills = c.fills.map((f) => (f.c ? { c: mixes(f.c, f.c2, t) } : f.g ? { ...f, m: mixes(f.m, f.m2, t), stops: f.stops.map((s) => [mix(s[0], s[2], t), mixes(s[1], s[3], t)]) } : { ...f, m: mixes(f.m, f.m2, t) })), lines = c.lines.map((l) => ({ ...l, w: mix(l.w, l.w2, t), c: l.c ? mixes(l.c, l.c2, t) : undefined }));
  return { bounds: mixes(c.bounds, c.b2, t).map(px), ...look([{ fills, lines, e }]) };
}

// ---- pictures ----
const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
function png(w, h, p) {
  const row = w * 4, raw = Buffer.alloc((row + 1) * h), t = [Buffer.alloc(row), Buffer.alloc(row), Buffer.alloc(row)];
  for (let y = 0; y < h; y++) { let best = 0, least = Infinity; for (let k = 0; k < 3; k++) { let s = 0; for (let x = 0; x < row; x++) { const i = y * row + x, a = x > 3 ? p[i - 4] : 0, b = y ? p[i - row] : 0; const v = p[i] - (k === 0 ? a : k === 1 ? b : (a + b) >> 1) & 255; t[k][x] = v; s += v < 128 ? v : 256 - v; } if (s < least) { least = s; best = k; } } raw[y * (row + 1)] = best + 1; t[best].copy(raw, y * (row + 1) + 1); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const jpegSize = (d) => { let p = 2; while (p < d.length) { if (d[p] !== 255) { p++; continue; } const m = d[p + 1]; if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [d.readUInt16BE(p + 7), d.readUInt16BE(p + 5)]; if (m === 255 || m === 0xd8 || (m >= 0xd0 && m <= 0xd9)) { p += m === 255 ? 1 : 2; continue; } p += 2 + d.readUInt16BE(p + 2); } throw new Error('no size'); };
const pixels = (d) => new Promise((ok, no) => { const q = spawn('magick', ['jpg:-', '-depth', '8', 'rgba:-']), l = []; q.stdout.on('data', (x) => l.push(x)); q.on('error', no); q.on('close', (c) => (c ? no(new Error('magick ' + c)) : ok(Buffer.concat(l)))); q.stdin.on('error', () => {}); q.stdin.end(d); });
async function pictureOf(c) {
  if (c.px) return ['image/png', png(c.w, c.h, c.px)]; if (c.file[0] === 137) return ['image/png', c.file]; if (c.file[0] === 71) return ['image/gif', c.file]; if (!c.alpha) return ['image/jpeg', c.file];
  const [w, h] = jpegSize(c.file), p = await pixels(c.file); for (let i = 0; i < w * h; i++) { const a = c.alpha[i] ?? 255, o = i * 4; p[o + 3] = a; if (a && a < 255) for (let k = 0; k < 3; k++) p[o + k] = Math.min(255, Math.round(p[o + k] * 255 / a)); } return ['image/png', png(w, h, p)];
}

const fontOut = (f) => ({ em: f.em, ascent: f.ascent ?? f.em * 0.8, descent: f.descent ?? f.em * 0.2, glyphs: f.glyphs.map((g) => ({ ch: g.ch, adv: g.adv ?? 0, p: draw(loops(g.e.filter(Boolean).map((q) => q.slice(3))), 1) })) });

// the red sign of the credits, from the help page about them
let sign = null; const creditsSign = () => sign ??= pictureOf(Object.values(readSwf(readFileSync(join(SWF, 'HowtoCreditsVsStationCash.swf'))).chars).find((c) => c.kind === 'pic' && c.id === 39)).then((x) => x[1]);

export async function convert(name) {
  const s = readSwf(readFileSync(join(SWF, name + '.swf'))), scripts = [], known = new Map(), ratios = {}, bad = [];
  const code = (b) => { const k = b.toString('latin1'); if (known.has(k)) return known.get(k); let t; try { t = script(b).replace(/(R\.cm\(\w+,"VOnServerSetStageIdMsg",)(\w+)\)/g, '$1R.stage($2))').replace(/("setData","GameId\|[^"#]*#endheader#)[^"]*"/g, '$1"').replace(/R\.add\("FPS: ",\w+\)/g, '""').replace(/R\.add\("player",(\w+)\)/g, 'R.player($1)')
    // Slots of the action bar: their cooldown stayed on as a sliver when its end came by data. Hidden while there is none, as the slots for consumables beside them do.
    .replace(/(R\.get\((\w+),"m_isCoolingDown"\);(?:t\d+=!R\.bool\(t\d+\);){2}if\(R\.bool\(t\d+\)\)\{p=2;continue;\}\s*case 1:)return undefined;/g, '$1R.set(R.get($2,"m_coolDownMovie"),"_visible",false);return undefined;'); } catch (e) { bad.push(e.message); t = 'function(){}'; } scripts.push(t); known.set(k, scripts.length - 1); return scripts.length - 1; };
  const frames = (l) => l.map((f) => ({ ...(f.label ? { label: f.label } : {}), ops: f.ops.map((o) => { const q = { ...o }; if (q.code) { q.s = code(q.code); delete q.code; } if (q.m) q.m = q.m.map((v) => +v.toFixed(5)); if (q.cx) q.cx = q.cx.map(n3); if (q.on) q.on = q.on.map((e) => ({ ev: e.ev, s: code(e.code), ...(e.key ? { key: e.key } : {}) })); if (q.r !== undefined) { q.r = +q.r.toFixed(3); if (q.id !== undefined) at.set(q.d, q.id); const id = at.get(q.d); if (s.chars[id]?.kind === 'morph') (ratios[id] ??= new Set([0])).add(q.r); else if (!s.chars[id]) delete q.r; } else if (q.id !== undefined) at.set(q.d, q.id); return q; }) }));
  let at = new Map(); const main = frames(s.frames), chars = {}, pics = [], bins = []; let size = 0;
  for (const c of Object.values(s.chars)) if (c.kind === 'clip') { at = new Map(); chars[c.id] = { kind: 'clip', total: c.total, frames: frames(c.frames) }; }
  const art = Object.values(s.chars).filter((c) => c.kind === 'pic'), made = []; let i = 0; await Promise.all(Array.from({ length: 6 }, async () => { for (let k; (k = i++) < art.length;) made[k] = await pictureOf(art[k]).catch((e) => { bad.push('picture ' + art[k].id + ' ' + e.message); return null; }); }));
  for (let k = 0; k < made.length; k++) { const m = made[k] && await repaint(name, art[k].id, made[k][1], creditsSign); if (m) made[k] = ['image/png', png(m.w, m.h, m.p)]; }
  made.forEach((m, k) => { if (!m) return; pics.push([art[k].id, size, m[1].length, m[0]]); bins.push(m[1]); size += m[1].length; });
  for (const c of Object.values(s.chars)) {
    if (c.kind === 'shape') chars[c.id] = { kind: 'shape', bounds: c.bounds.map(px), ...look(c.layers) }; else if (c.kind === 'morph') chars[c.id] = { kind: 'morph', at: Object.fromEntries([...(ratios[c.id] ?? [0])].map((r) => [r, morphAt(c, r)])) };
    else if (c.kind === 'edit') chars[c.id] = { ...c, bounds: c.bounds.map(px), id: undefined }; else if (c.kind === 'text') chars[c.id] = { ...c, bounds: c.bounds.map(px), id: undefined }; else if (c.kind === 'font') { if (c.glyphs.length) chars[c.id] = { kind: 'font', ...fontOut(c) }; } else if (c.kind === 'button') chars[c.id] = { kind: 'button', states: c.states, on: c.on.map((e) => ({ ev: e.ev, s: code(e.code) })) };
  }
  const data = { ver: s.ver, w: s.w, h: s.h, x: s.x, y: s.y, rate: s.rate, exports: s.exports, grids: s.grids ?? {}, chars, frames: main }; trim(name, data);
  mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, name + '.bin'), Buffer.concat(bins));
  // every script on its own, so the browser prepares each when it is first needed instead of all in one long go
  const quoted = (t) => "'" + t.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') + "'", codeLines = `export const code=[${scripts.map((f) => '(R)=>' + f).join(',\n')}];\n`;
  writeFileSync(join(OUT, name + '.js'), `// made by tools/build-flash.mjs from ${name}.swf\nexport const pics=${JSON.stringify(pics)};\nexport const data=()=>JSON.parse(${quoted(JSON.stringify(data))});\n${codeLines}`);
  return { name, scripts: scripts.length, pics: pics.length, kb: Math.round(size / 1024), bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? text(join(d, e.name)) : /\.js$/.test(e.name) ? [readFileSync(join(d, e.name), 'utf8')] : [])).join('\n'), src = text(join(ROOT, 'web/src'));
  const part = process.argv[2] === '--part'; let names = process.argv.slice(part ? 3 : 2);
  if (!names.length) {
    const all = new Set(readdirSync(SWF).filter((f) => f.endsWith('.swf')).map((f) => f.slice(0, -4))), pick = new Set([...src.matchAll(/([A-Za-z0-9_]+)\.swf/g)].map((m) => m[1])); for (const m of src.matchAll(/'(How[tT]o\w+|\w+)'/g)) if (all.has(m[1])) pick.add(m[1]);
    for (const n of all) if (/Anim\d?$|^loadingscreen|^Howto|^HowTo|Screens$|_Stage\d+$|^RepublicGunship_|_HoloBoard_/.test(n)) pick.add(n);
    const opened = (n) => { const d = readFileSync(join(SWF, n + '.swf')); return (d[0] === 67 ? inflateSync(d.subarray(8)) : d).toString('latin1'); };
    for (const n of pick) if (all.has(n)) for (const m of opened(n).matchAll(/(\w+)\.swf/g)) pick.add(m[1]);       // and what those load by themselves
    names = [...pick].filter((n) => all.has(n) && n !== 'gfxfontlib');
  }
  if (!part) { const lib = readSwf(readFileSync(join(SWF, 'gfxfontlib.swf'))); mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, 'font.json'), JSON.stringify(fontOut(Object.values(lib.chars).find((c) => c.kind === 'font' && c.glyphs.length)))); }
  const PARTS = 8; if (!part && names.length > PARTS) {            // the largest first, shared out over several cores
    names.sort((a, b) => statSync(join(SWF, b + '.swf')).size - statSync(join(SWF, a + '.swf')).size);
    await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((ok) => spawn(process.execPath, [fileURLToPath(import.meta.url), '--part', ...names.filter((_, k) => k % PARTS === i)], { stdio: 'inherit' }).on('close', (c) => { if (c) process.exitCode = 1; ok(); })))); process.exit();
  }
  let n = 0, pics = 0, kb = 0; for (const name of names) { try { const r = await convert(name); n++; pics += r.pics; kb += r.kb; if (r.bad.length) console.log(name, r.bad.slice(0, 3)); } catch (e) { console.log('FAILED', name, e.message); } } console.log(`${n} of ${names.length} files, ${pics} pictures, ${Math.round(kb / 1024)} MB`);
}
