// The game's mouse cursor. cursor_default.cur is not in the packs, but the tutorial animations carry a picture of it:
// intro_tutorial_anim01.swf, picture 12 (37 x 48, white arrow, blue outline, cyan glow). Writes web/assets/ui/cursor.png.
// The glow is left out. It has almost no red in it and the outline does, which tells the two apart, also where they blend at the edge.
import { deflateSync, inflateSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const file = readFileSync(join(ROOT, 'extracted/swf/intro_tutorial_anim01.swf'));
const b = file[0] === 0x43 ? inflateSync(file.subarray(8)) : file.subarray(8);
let p = Math.ceil((5 + (b[0] >> 3) * 4) / 8) + 4, pic;
while (p < b.length && !pic) {
  const v = b.readUInt16LE(p); let len = v & 63; p += 2;
  if (len === 63) { len = b.readUInt32LE(p); p += 4; }
  if (v >> 6 === 36 && b.readUInt16LE(p) === 12) pic = { w: b.readUInt16LE(p + 3), h: b.readUInt16LE(p + 5), argb: inflateSync(b.subarray(p + 7, p + len)) };
  p += len;
}
const at = (x, y) => (x < pic.w && y < pic.h ? pic.argb.subarray((y * pic.w + x) * 4, (y * pic.w + x) * 4 + 4) : [0, 0, 0, 0]);
const GLOW = 45, LINE = 95;                              // red in the glow and in the outline
const S = 32, dot = (x, y) => {
  const [a, ...c] = at(x, y), un = c.map((v) => (a ? Math.min(255, v * 255 / a) : 0));
  const part = a < 60 ? 0 : Math.min(1, Math.max(0, (un[0] - GLOW) / (LINE - GLOW)));
  return part < 1 ? [...OUTLINE, part * a] : [...un, a];
};
const seen = {};
for (let i = 0; i < pic.argb.length; i += 4) { const [a, r, g, b2] = pic.argb.subarray(i, i + 4); if (a > 250 && r >= LINE && r < LINE + 16) { const k = [r, g, b2]; seen[k] = (seen[k] ?? 0) + 1; } }
const OUTLINE = Object.entries(seen).sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
let x0 = 99, y0 = 99, x1 = 0, y1 = 0;
for (let y = 0; y < pic.h; y++) for (let x = 0; x < pic.w; x++) if (dot(x, y)[3] > 128) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const left = x0 - 1, top = y0, rows = Buffer.alloc(S * (S * 4 + 1));
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) rows.set(dot(x + left, y + top).map(Math.round), y * (S * 4 + 1) + 1 + x * 4);
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(t)); return Buffer.concat([n, t, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(S, 0); head.writeUInt32BE(S, 4); head.set([8, 6], 8);
writeFileSync(join(ROOT, 'web/assets/ui/cursor.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
console.log(`arrow ${x1 - x0 + 1} x ${y1 - y0 + 1}, outline ${OUTLINE}; click point ${x0 - left} ${y0 - top}`);
