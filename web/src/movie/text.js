// Text fields: reading the simple HTML of the original windows, breaking lines, and measuring with the game's own letters.
export const rgb = (n) => [n >> 16 & 255, n >> 8 & 255, n & 255, 1];
export const hex = (c) => (c[0] << 16 | c[1] << 8 | c[2]) >>> 0;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const plain = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (all, k) => (k[0] === '#' ? String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENT[k.toLowerCase()] ?? all));
const same = (a, b) => a.size === b.size && a.align === b.align && a.u === b.u && a.b === b.b && a.url === b.url && a.lead === b.lead && a.color.join() === b.color.join();

// Text with styles is a list of [text, style]; "\n" ends a paragraph.
export function fromHtml(s, base) {
  const out = [], stack = []; let f = base;
  const put = (t, g = f) => { if (!t) return; const l = out.at(-1); if (l && same(l[1], g)) l[0] += t; else out.push([t, g]); };
  for (const [, tag, text] of String(s).matchAll(/<([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) { put(plain(text.replace(/\r\n?/g, '\n'))); continue; }
    const m = /^(\/?)\s*(\w+)/.exec(tag); if (!m) continue; const n = m[2].toLowerCase(), at = (k) => { const x = new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag); return x ? x[1] ?? x[2] ?? x[3] : null; };
    if (n === 'br' || n === 'sbr') { put('\n'); continue; }
    if (m[1]) { const i = stack.findLastIndex((x) => x[0] === n); if (i >= 0) { f = stack[i][1]; stack.length = i; if (n === 'p' || n === 'li') put('\n'); } continue; }
    if (tag.endsWith('/')) continue; stack.push([n, f]);
    if (n === 'font') { const c = at('color'), z = at('size'); f = { ...f }; if (c && /^#?[\da-f]+$/i.test(c)) f.color = rgb(parseInt(c.replace('#', ''), 16)); if (z) f.size = /^[+-]/.test(z) ? f.size + +z : +z || f.size; }
    else if (n === 'p') { const a = at('align'); if (a) f = { ...f, align: { left: 0, right: 1, center: 2, justify: 3 }[a.toLowerCase()] ?? 0 }; } else if (n === 'b') f = { ...f, b: 1 }; else if (n === 'i') f = { ...f, i: 1 }; else if (n === 'u') f = { ...f, u: 1 };
    else if (n === 'a') f = { ...f, url: at('href') ?? '' }; else if (n === 'textformat') { const l = at('leading'); if (l) f = { ...f, lead: +l }; } else if (n === 'li') put('\u2022 ');
  }
  if (out.length && /<\/p>\s*$/i.test(s) && out.at(-1)[0].endsWith('\n')) { out.at(-1)[0] = out.at(-1)[0].slice(0, -1); if (!out.at(-1)[0]) out.pop(); }
  return out;
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function toHtml(runs) {
  const paras = [[]]; for (const [t, f] of runs) t.split('\n').forEach((x, i) => { if (i) paras.push([]); if (x) paras.at(-1).push([x, f]); });
  return paras.map((p) => { const a = p[0]?.[1]; return `<P ALIGN="${['LEFT', 'RIGHT', 'CENTER', 'JUSTIFY'][a?.align ?? 0]}">` + p.map(([x, f]) => `<FONT FACE="$MainFont" SIZE="${f.size}" COLOR="#${hex(f.color).toString(16).padStart(6, '0').toUpperCase()}">${f.b ? '<B>' : ''}${f.url !== undefined ? `<A HREF="${f.url}">` : ''}${esc(x)}${f.url !== undefined ? '</A>' : ''}${f.b ? '</B>' : ''}</FONT>`).join('') + '</P>'; }).join('');
}
export const cut = (runs, a, b) => { const out = []; let i = 0; for (const [t, f] of runs) { const s = t.slice(Math.max(a - i, 0), Math.max(b - i, 0)); if (s) out.push([s, f]); i += t.length; } return out; };
export const join = (...l) => { const out = []; for (const r of l) for (const [t, f] of r) { const p = out.at(-1); if (p && same(p[1], f)) p[0] += t; else out.push([t, f]); } return out; };

// Breaks the text into lines for a field `wide` pixels wide (without its margins). A letter = { ch, x, w, f, i }.
export function layout(runs, font, { wide, wrap, multi, base, scale = 1 }) {
  const lines = []; let letters = [], i = 0, f = base;
  const adv = (ch, g) => (font.adv.get(ch) ?? font.adv.get('?') ?? font.em / 2) / font.em * g.size * scale + (g.sp || 0);
  const end = (last) => { let big = 0, lead = 0, g0 = letters[0]?.f ?? f; for (const l of letters) big = Math.max(big, l.f.size * scale); if (!big) big = f.size * scale; lead = g0.lead ?? 0; lines.push({ letters, from: letters[0]?.i ?? i, to: i, asc: font.ascent / font.em * big, desc: font.descent / font.em * big, lead, align: g0.align ?? 0, para: last, ind: g0 }); letters = []; };
  for (const [t, g] of runs) for (const ch0 of t) {
    f = g; const ch = ch0;
    if (ch === '\n' || ch === '\r') { if (multi) { end(true); i++; lines.at(-1).to = i - 1; continue; } i += ch0.length; continue; }
    letters.push({ ch, w: adv(ch, g), f: g, i }); i += ch0.length;
    if (wrap && wide > 0) {
      let w = 0; for (const l of letters) w += l.w; const room = wide - (g.ml ?? 0) - (g.mr ?? 0) + 0.05; if (w > room && letters.length > 1 && ch !== ' ') {
        let k = letters.length - 1; while (k > 0 && letters[k - 1].ch !== ' ' && letters[k - 1].ch !== '-') k--; if (k === 0) k = letters.length - 1;
        const rest = letters.splice(k), keep = i; i = rest[0].i; end(false); i = keep; letters = rest; } }
  }
  end(true);
  let y = 0, most = 0;
  for (const l of lines) { let w = 0; const n = l.letters; let e = n.length; if (!l.para) while (e && n[e - 1].ch === ' ') e--; for (let k = 0; k < n.length; k++) { n[k].x = w; w += n[k].w; } l.w = e < n.length ? n[e].x : w; l.y = y; l.h = l.asc + l.desc; y += l.h + l.lead; most = Math.max(most, l.w + (l.ind.ml ?? 0) + (l.ind.mr ?? 0)); }
  const lastLead = lines.at(-1).lead; return { lines, w: most, h: y - lastLead, length: i };
}
export const shift = (l, wide) => { const f = l.ind, room = wide - (f.ml ?? 0) - (f.mr ?? 0) - l.w; return (f.ml ?? 0) + (l.align === 1 ? room : l.align === 2 ? room / 2 : 0); };
