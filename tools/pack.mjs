// SOE PACK format reader (big-endian), shared by all tools.
// Layout: u32 nextChunkOffset, u32 fileCount,
//   per file: u32 nameLen, name[nameLen], u32 dataOffset, u32 dataSize, u32 crc32
// Chunks chain via nextChunkOffset until it is 0.
import { readdirSync, openSync, readSync, closeSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function readPackIndex(packPath) {
  const fd = openSync(packPath, 'r');
  try {
    const entries = [];
    const u32 = (off) => {
      const b = Buffer.allocUnsafe(4);
      readSync(fd, b, 0, 4, off);
      return b.readUInt32BE(0);
    };
    let chunkOff = 0;
    while (true) {
      const next = u32(chunkOff);
      const count = u32(chunkOff + 4);
      let p = chunkOff + 8;
      for (let i = 0; i < count; i++) {
        const nameLen = u32(p); p += 4;
        const nameBuf = Buffer.allocUnsafe(nameLen);
        readSync(fd, nameBuf, 0, nameLen, p); p += nameLen;
        const name = nameBuf.toString('latin1');
        const offset = u32(p); p += 4;
        const size = u32(p); p += 4;
        const crc = u32(p); p += 4;
        entries.push({ name, offset, size, crc, pack: packPath });
      }
      if (!next) break;
      chunkOff = next;
    }
    return entries;
  } finally {
    closeSync(fd);
  }
}

// Build a combined index over every *.pack in a directory.
// Later packs win on duplicate names (matches game load order well enough).
export function buildIndex(packDir) {
  const packs = readdirSync(packDir).filter(f => f.endsWith('.pack')).sort();
  const index = new Map();
  for (const pf of packs) {
    const full = join(packDir, pf);
    for (const e of readPackIndex(full)) index.set(e.name, e);
  }
  return index;
}

export function readEntry(entry) {
  const fd = openSync(entry.pack, 'r');
  try {
    const buf = Buffer.allocUnsafe(entry.size);
    readSync(fd, buf, 0, entry.size, entry.offset);
    return buf;
  } finally {
    closeSync(fd);
  }
}
