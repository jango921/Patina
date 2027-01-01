// Extract the web-usable subset of the CWA packs into extracted/<ext>/<name>.
import { mkdirSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { join, extname } from 'node:path';
import { buildIndex } from './pack.mjs';

const PACK_DIR = join(import.meta.dirname, '../CWA_pack');
const OUT = join(import.meta.dirname, '../extracted');

// Extensions worth keeping for a web build.
const KEEP = new Set([
  '.dds', '.mp3', '.ogg', '.wav',               // textures + audio
  '.dme', '.dma', '.adr', '.cdt', '.gr2',       // models / materials / actors
  '.gcnk', '.gck2', '.gzne',                    // terrain / zones
  '.xml', '.lst', '.eco', '.dsk', '.sfl', '.thm', '.ltr', '.txt', '.ini', '.css', // data
  '.swf',                                       // Flash (UI + minigames)
  '.png', '.tga', '.jpg', '.gif',               // misc art
]);
// Drop non-English localized duplicates (keep base + _en_us).
const LOCALE = /_(de_DE|es_ES|es_MX|fr_FR|pt_BR)(?=\.[^.]+$)/i;

const index = buildIndex(PACK_DIR);
console.log(`Indexed ${index.size} unique files across packs.`);

mkdirSync(OUT, { recursive: true });
const dirCache = new Set();
const catalog = {};
let kept = 0, kbytes = 0, skippedExt = 0, skippedLocale = 0;
const byExt = {};

// Group entries by source pack so each pack is opened once.
const byPack = new Map();
for (const e of index.values()) {
  const ext = extname(e.name).toLowerCase();
  if (!KEEP.has(ext)) { skippedExt++; continue; }
  if (LOCALE.test(e.name)) { skippedLocale++; continue; }
  if (!byPack.has(e.pack)) byPack.set(e.pack, []);
  byPack.get(e.pack).push({ ...e, ext });
}

for (const [pack, list] of byPack) {
  const fd = openSync(pack, 'r');
  try {
    for (const e of list) {
      const ext = e.ext;
      const sub = ext.slice(1);
      const dir = join(OUT, sub);
      if (!dirCache.has(dir)) { mkdirSync(dir, { recursive: true }); dirCache.add(dir); }
      const buf = Buffer.allocUnsafe(e.size);
      readSync(fd, buf, 0, e.size, e.offset);
      writeFileSync(join(dir, e.name), buf);
      catalog[e.name] = { ext: sub, size: e.size };
      kept++; kbytes += e.size;
      byExt[sub] = (byExt[sub] || 0) + 1;
      if (kept % 5000 === 0) console.log(`  ...${kept} files, ${(kbytes/1048576).toFixed(0)} MB`);
    }
  } finally { closeSync(fd); }
}

writeFileSync(join(OUT, 'catalog.json'), JSON.stringify({
  generated: new Date().toISOString(),
  totalFiles: kept,
  totalBytes: kbytes,
  byExt,
  files: catalog,
}, null, 0));

console.log(`\nDone. Extracted ${kept} files (${(kbytes/1048576).toFixed(1)} MB).`);
console.log(`Skipped: ${skippedExt} by extension, ${skippedLocale} localized dupes.`);
console.log('By extension:', Object.fromEntries(Object.entries(byExt).sort((a,b)=>b[1]-a[1])));
