// Sounds an object definition (.adr) carries: section 10 lists them per animation with their times.
import { readFileSync } from 'node:fs';

export function records(b, at, end) {                           // [tag, from, to]; null unless the bytes parse exactly
  const out = [];
  while (at < end) {
    const tag = b[at++]; let len = b[at++];
    if (len === undefined) return null;
    if (len === 255) { if (at + 4 > end) return null; len = b.readUInt32BE(at); at += 4; } else if (len & 128) len = (len & 127) << 8 | b[at++];
    if (at + len > end) return null;
    out.push([tag, at, at + len]); at += len;
  }
  return out;
}
export const text = (b, r) => b.toString('latin1', r[1], r[2]).replace(/\0.*$/s, '');
const id = (b, r) => b.readUIntBE(r[1], r[2] - r[1]);

export function readSounds(file) {
  const b = readFileSync(file), top = records(b, 0, b.length) ?? [], anims = {};
  const section = (n) => { const s = top.find((r) => r[0] === n); return s ? records(b, s[1], s[2]) ?? [] : []; };
  for (const a of section(10).filter((r) => r[0] === 1)) {
    const parts = records(b, a[1], a[2]) ?? [], name = parts.find((r) => r[0] === 2);
    if (!name) continue;
    for (const e of parts.filter((r) => r[0] === 1)) {
      const f = records(b, e[1], e[2]) ?? [], sound = f.find((r) => r[0] === 5);
      if (!sound) continue;
      const times = f.filter((r) => r[0] === 1).map((r) => (records(b, r[1], r[2]) ?? []).find((x) => x[0] === 1)).map((x) => x && x[2] - x[1] === 4 ? +b.readFloatBE(x[1]).toFixed(3) : 0);
      (anims[text(b, name).toLowerCase()] ??= []).push({ sound: id(b, sound), times });
    }
  }
  const files = {};                                      // animation name -> its .gr2
  for (const a of section(9).filter((r) => r[0] === 1)) {
    const f = records(b, a[1], a[2]) ?? [], name = f.find((r) => r[0] === 1), gr2 = f.find((r) => r[0] === 2);
    if (name && gr2) files[text(b, name).toLowerCase()] = text(b, gr2).replace(/\.gr2$/i, '').toLowerCase();
  }
  return { anims, files };
}
