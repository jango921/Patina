// The speech bubble over the heads, from the original client: client_original/Resources/chatbubble_*.dds (DXT5, no mipmaps).
// Writes web/assets/ui/bubble.png, 36 x 108: fill, border and shine one under the other, each made of its 9 pieces
// (16, 4, 16 wide and high; the shine has only the top three), and copies the client's lettering to web/assets/ui/bombardier.ttf.
import { deflateSync, crc32 } from 'node:zlib';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), FROM = join(ROOT, 'client_original'), W = 36, H = 108;
const rows = Buffer.alloc(H * (W * 4 + 1));
function piece(name, left, top) {
  const b = readFileSync(join(FROM, 'Resources', `chatbubble_${name}.dds`)), h = b.readUInt32LE(12), w = b.readUInt32LE(16);
  if (b.toString('latin1', 84, 88) !== 'DXT5') throw new Error(name + ' is not DXT5');
  for (let by = 0, p = 128; by < h; by += 4) for (let bx = 0; bx < w; bx += 4, p += 16) {
    const a0 = b[p], a1 = b[p + 1], alpha = [a0, a1];
    for (let i = 1; i < (a0 > a1 ? 7 : 5); i++) alpha.push(Math.round(a0 > a1 ? ((7 - i) * a0 + i * a1) / 7 : ((5 - i) * a0 + i * a1) / 5));
    if (a0 <= a1) alpha.push(0, 255);
    const bits = b.readUIntLE(p + 2, 6), pick = b.readUInt32LE(p + 12);
    const c = [8, 10].map((o) => { const v = b.readUInt16LE(p + o); return [(v >> 11) * 255 / 31, (v >> 5 & 63) * 255 / 63, (v & 31) * 255 / 31]; });
    c.push(c[0].map((v, i) => (2 * v + c[1][i]) / 3), c[0].map((v, i) => (v + 2 * c[1][i]) / 3));
    for (let i = 0; i < 16; i++) rows.set([...c[pick >>> 2 * i & 3].map(Math.round), alpha[Math.floor(bits / 8 ** i) % 8]], (top + by + (i >> 2)) * (W * 4 + 1) + 1 + (left + bx + i % 4) * 4);
  }
}
['fill', 'border', 'innershadow'].forEach((kind, k) => { for (let i = 0; i < (k < 2 ? 9 : 3); i++) piece(`${kind}_0${i + 1}`, [0, 16, 20][i % 3], k * 36 + [0, 16, 20][Math.floor(i / 3)]); });
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(t)); return Buffer.concat([n, t, c]); };
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 6], 8);
writeFileSync(join(ROOT, 'web/assets/ui/bubble.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]));
copyFileSync(join(FROM, 'UI/Resource/Fonts/CloneWars.ttf'), join(ROOT, 'web/assets/ui/bombardier.ttf'));
