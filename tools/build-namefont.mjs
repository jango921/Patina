// The lettering for the names over the heads: letter shapes of Bombardier, which the game's shared font library
// (gfxfontlib.swf) exports as $MainFont, and the name colours from StringHashToValue.txt. -> web/assets/ui/namefont.json
// And the emblem of the lifetime members beside their names -> web/assets/ui/lifetime.png
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), SWF = join(ROOT, 'extracted/swf');
function* tags(d) {
  let p = Math.ceil((5 + 4 * (d[0] >> 3)) / 8) + 4;
  while (p + 2 <= d.length) {
    const c = d.readUInt16LE(p); p += 2;
    let n = c & 63; if (n === 63) { n = d.readUInt32LE(p); p += 4; }
    if (!(c >> 6)) return;
    yield [c >> 6, d.subarray(p, p + n)]; p += n;
  }
}
let best = null;
for (const f of ['gfxfontlib.swf']) {
  const b = readFileSync(join(SWF, f)), kind = b.toString('latin1', 0, 3);
  if (kind !== 'CWS' && kind !== 'FWS') continue;
  try {
    for (const [tag, t] of tags(kind === 'CWS' ? inflateSync(b.subarray(8)) : b.subarray(8))) {
      if (tag !== 48 && tag !== 75) continue;
      const name = t.toString('latin1', 5, 5 + t[4]).replace(/\0/g, ''), count = t.readUInt16LE(5 + t[4]);
      if (name === 'Bombardier' && t[2] & 128 && count > (best?.count ?? 0)) best = { f, tag, t: Buffer.from(t), count };
    }
  } catch { /* a damaged file */ }
}
const { t, count, tag } = best, wide = t[2] & 8, unit = tag === 75 ? 20480 : 1024;
let p = 7 + t[4]; const table = p, step = wide ? 4 : 2, off = (i) => (wide ? t.readUInt32LE(table + i * 4) : t.readUInt16LE(table + i * 2));
const codes = table + off(count), layout = codes + count * 2, advances = layout + 6;

function shape(at) {
  let bit = at * 8;
  const u = (n) => { let v = 0; while (n--) { v = v * 2 + (t[bit >> 3] >> (7 - (bit & 7)) & 1); bit++; } return v; };
  const s = (n) => { const v = u(n); return n && v >= 2 ** (n - 1) ? v - 2 ** n : v; };
  const fill = u(4), line = u(4), r = (v) => +(v / unit).toFixed(4); let x = 0, y = 0, out = '';
  for (;;) {
    if (!u(1)) {                                          // style change, or the end
      const f = u(5); if (!f) return out;
      if (f & 1) { const n = u(5); x = s(n); y = s(n); out += `M${r(x)} ${r(y)}`; }
      if (f & 2) u(fill); if (f & 4) u(fill); if (f & 8) u(line);
    } else if (u(1)) {                                    // straight
      const n = u(4) + 2;
      if (u(1)) { x += s(n); y += s(n); } else if (u(1)) y += s(n); else x += s(n);
      out += `L${r(x)} ${r(y)}`;
    } else {
      const n = u(4) + 2, cx = x + s(n), cy = y + s(n); x = cx + s(n); y = cy + s(n);
      out += `Q${r(cx)} ${r(cy)} ${r(x)} ${r(y)}`;
    }
  }
}
const glyphs = {};
for (let i = 0; i < count; i++) glyphs[String.fromCharCode(t.readUInt16LE(codes + i * 2))] = [+(t.readInt16LE(advances + i * 2) / unit).toFixed(4), shape(table + off(i))];
const values = readFileSync(join(ROOT, 'extracted/txt/StringHashToValue.txt'), 'latin1');
const color = (k) => '#' + new RegExp(`Display\\.NameColor${k}\\^0xFF([0-9A-F]{6})`).exec(values)[1];
const colors = { npc: color('Npc'), player: color('Pc'), member: color('MemberPc'), enforcer: color('Enforcer') };
writeFileSync(join(ROOT, 'web/assets/ui/namefont.json'), JSON.stringify({ font: 'Bombardier', from: best.f, ascent: +(t.readUInt16LE(layout) / unit).toFixed(4), descent: +(t.readUInt16LE(layout + 2) / unit).toFixed(4), colors, glyphs }));
console.log(best.f, count, 'glyphs', colors, 'A', glyphs.A, 'missing:', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789- '].filter((c) => !glyphs[c]).join(''));
const id = /Display\.LifetimeMemberIconImageId\^(\d+)/.exec(values)[1], file = new RegExp(`^${id}\\^(\\S+)`, 'm').exec(readFileSync(join(ROOT, 'extracted/txt/Images.txt'), 'latin1'))[1];
execFileSync('magick', [join(ROOT, 'extracted/dds', file) + '[0]', join(ROOT, 'web/assets/ui/lifetime.png')]); console.log('emblem', file);
