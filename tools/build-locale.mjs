// Decodes the game's own text file (client_original/locale/en_us_data.dat) into client_original/decoded/texts.json:
// { ids: { textId: text }, names: { ui_name: textId } }. A line is <hash>\t<kind>\t<text>, where the hash is Jenkins' lookup2 of
// "Global.Text.<id>"; the names come from CodeStringMappings.txt. The texts the page needs go to web/assets/ui/texts.js: those with a name
// (but the card game's) and the numbers named in web/src/text.js, web/src/ranks.js and web/src/talks.js.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { words } from './currency.mjs';
import { RANK_TEXTS } from '../web/src/ranks.js';
import { ANSWERS, TALKS } from '../web/src/talks.js';
const root = new URL('..', import.meta.url).pathname, C = root + 'client_original/';

export function lookup2(key, seed = 0) {
  const k = Buffer.from(key), n = k.length; let a = 0x9e3779b9 | 0, b = a, c = seed | 0, p = 0, len = n;
  const mix = () => {
    a = a - b - c ^ c >>> 13; b = b - c - a ^ a << 8; c = c - a - b ^ b >>> 13; a = a - b - c ^ c >>> 12; b = b - c - a ^ a << 16; c = c - a - b ^ b >>> 5;
    a = a - b - c ^ c >>> 3; b = b - c - a ^ a << 10; c = c - a - b ^ b >>> 15;
  };
  const w = (o) => (k[o] | 0) + ((k[o + 1] | 0) << 8) + ((k[o + 2] | 0) << 16) + ((k[o + 3] | 0) << 24);
  while (len >= 12) { a = a + w(p) | 0; b = b + w(p + 4) | 0; c = c + w(p + 8) | 0; mix(); p += 12; len -= 12; }
  c = c + n | 0; a = a + w(p) | 0; b = b + w(p + 4) | 0;
  c = c + ((k[p + 8] | 0) << 8) + ((k[p + 9] | 0) << 16) + ((k[p + 10] | 0) << 24) | 0; mix();
  return c >>> 0;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const byHash = new Map();
  for (const line of readFileSync(C + 'locale/en_us_data.dat', 'utf8').replace(/^\ufeff/, '').split('\r\n')) {
    const [h, kind, ...t] = line.split('\t'); if (kind !== undefined) byHash.set(Number(h), t.join('\t'));
  }
  const total = byHash.size, ids = {};
  for (let i = 0; i < 5e6 && byHash.size; i++) { const h = lookup2('Global.Text.' + i); if (byHash.has(h)) { ids[i] = byHash.get(h); byHash.delete(h); } }
  const names = {};
  for (const l of readFileSync(root + 'extracted/txt/CodeStringMappings.txt', 'latin1').split(/\r?\n/)) { const [n, id] = l.split('^'); if (id && !n.startsWith('#')) names[n] = Number(id); }
  mkdirSync(C + 'decoded', { recursive: true }); writeFileSync(C + 'decoded/texts.json', JSON.stringify({ ids, names }, null, 1));
  const numbers = [...readFileSync(root + 'web/src/text.js', 'utf8').matchAll(/`([^`]*)`/g)].flatMap((m) => m[1].match(/(?<!\S)\d+(?!\S)/g) ?? []), page = {};
  for (const [n, id] of Object.entries(names)) if (id in ids && (!n.startsWith('Tcg_') || /^Tcg_(Filter\.PowerTextBox|Event\.WaitingText)$/.test(n))) page[n] = words(n, ids[id]);
  for (const n of [...numbers, ...RANK_TEXTS, ...Object.values(ANSWERS), ...Object.values(TALKS).flatMap((t) => t.lines.map((l) => l[0]))]) if (n in ids) page[n] = words(n, ids[n]); else console.log('no text', n);
  writeFileSync(root + 'web/assets/ui/texts.js', '// made by tools/build-locale.mjs\nexport default ' + JSON.stringify(page, null, 1) + ';\n');
  const v = Object.values(names); console.log(`${total} texts, ${byHash.size} without an id; ${v.filter((i) => i in ids).length} of ${v.length} names have a text`);
}
