// Object definitions (.adr): nested records of  tag u8, length (1 byte, or 2 with the top bit set), payload.
// Read here: which model to use, textures swapped in per material, animations, and attached particle effects.
import { readFileSync } from 'node:fs';

function fields(b, at, end) {                            // null unless the bytes parse exactly
  const out = [];
  while (at < end) {
    const tag = b[at++]; let len = b[at++];
    if (len === undefined) return null;
    if (len & 128) len = (len & 127) << 8 | b[at++];
    if (at + len > end) return null;
    out.push([tag, at, at + len]); at += len;
  }
  return out;
}
const text = (b, [, a, z]) => b.toString('latin1', a, z).replace(/\0.*$/s, '');
const mask = (b, [, a, z]) => b.subarray(a, z).reduce((n, x) => n * 256 + x, 0);   // numbers are written without their leading zeros
const COLOR = 0xcdc75f30, AO = 0xad497645, GLOW = 0xc0ca3136;

export function readAdr(file) {
  const b = readFileSync(file), all = b.toString('latin1');
  const swaps = {}, effects = [], clips = [...new Set([...all.matchAll(/[A-Za-z0-9_-]+\.gr2/gi)].map((m) => m[0]))];
  for (let i = 0; i + 4 < b.length; i++) {
    if (b[i] !== 1) continue;
    let len = b[i + 1], at = i + 2;
    if (len & 128) len = (len & 127) << 8 | b[at++];
    if (len < 12 || at + len > b.length) continue;
    const f = fields(b, at, at + len);
    if (!f) continue;
    const get = (t) => f.find((x) => x[0] === t), num = (t) => { const x = get(t); return x && x[2] - x[1] === 4 ? b.readFloatBE(x[1]) : 0; };
    const last = get(10), tex = get(5), hash = get(3), index = get(2);
    if (last && /\.xml$/i.test(text(b, last)) && get(2)) {
      effects.push({ file: text(b, last), bone: hash && /^\w+\0?$/.test(text(b, hash)) ? text(b, hash) : text(b, get(2)), yaw: num(4), pitch: num(5), roll: num(6), position: [num(7), num(8), num(9)] });
    } else if (tex && hash && hash[2] - hash[1] === 4 && /\.(dds|swf|tga)$/i.test(text(b, tex))) {
      const slot = { [COLOR]: 'texture', [AO]: 'ao', [GLOW]: 'glow' }[b.readUInt32BE(hash[1])];
      const m = index && index[2] - index[1] === 1 ? b[index[1]] : 0, label = get(4) ? text(b, get(4)) : '';
      const hide = get(6);
      if (slot) (swaps[m] ??= []).push({ slot, name: text(b, tex), label, ...(hide && { hides: mask(b, hide) }) });
    }
  }
  const top = fields(b, 0, b.length)?.find((x) => x[0] === 14), own = top && fields(b, top[1], top[2])?.find((x) => x[0] === 2);
  return { hides: own ? mask(b, own) : 0,             // regions of the body this item covers (dme.mjs REGION); a look can have its own list
    model: /([A-Za-z0-9_-]+\.dme)/i.exec(all)?.[1], swaps, effects, clips };
}

// Apply one look to a parsed model (default: the first one listed).
export function dress(model, { swaps }, label) {
  model.meshes.forEach((mesh) => {
    const list = swaps[mesh.materialIndex] ?? [];
    for (const slot of ['texture', 'ao', 'glow']) {
      const mine = list.filter((s) => s.slot === slot), pick = mine.find((s) => s.label === label) ?? mine[0];
      if (!pick) continue;
      if (slot === 'texture') mesh.texture = pick.name; else if (mesh.material) mesh.material = { ...mesh.material, [slot]: pick.name };
    }
  });
}
