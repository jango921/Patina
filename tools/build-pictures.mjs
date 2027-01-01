// The picture tables the original windows read at start, without the lines whose picture is not in web/art: those can never show,
// and it takes time, in which everything stands still, to go through the whole tables for every window opened.
//   web/Runtime/Client/Resources/Images/*.txt  ->  web/assets/ui/pictures/*.txt      (web/src/windows.js hands these out)
// Runs by itself at the end of build-ui.mjs and build-custom.mjs; run it by hand after adding pictures to web/art.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function trimPictures() {
  const web = join(dirname(fileURLToPath(import.meta.url)), '..', 'web'), from = join(web, 'Runtime/Client/Resources/Images'), to = join(web, 'assets/ui/pictures');
  const stem = (f) => f.toLowerCase().replace(/^.*[\\/]/, '').replace(/\.\w+$/, '');
  const have = new Set(readdirSync(join(web, 'art/ui/sourceart')).map(stem));
  const lines = (f) => readFileSync(join(from, f), 'utf8').split('\r\n').map((l) => l.trimEnd()).filter(Boolean);
  const images = lines('images.txt').filter((l) => l[0] === '#' || have.has(stem(l.split('^')[1] ?? '')));
  const ids = new Set(images.map((l) => l.split('^')[0]));
  const sets = lines('ImageSetMappings.txt').filter((l) => l[0] === '#' || ids.has(l.split('^')[2]));
  if (!existsSync(to)) mkdirSync(to, { recursive: true });
  // "short": without the pictures of goods, which only the shop and the windows about the player's things show
  const goods = new Set(images.filter((l) => /^icon_(item|set)_/i.test(l.split('^')[1])).map((l) => l.split('^')[0]));
  const short = (l, n) => l.filter((x) => !goods.has(x.split('^')[n]));
  writeFileSync(join(to, 'images.short.txt'), short(images, 0).join('\r\n') + '\r\n'); writeFileSync(join(to, 'ImageSetMappings.short.txt'), short(sets, 2).join('\r\n') + '\r\n');
  for (const [f, l] of [['images.txt', images], ['ImageSetMappings.txt', sets]]) { writeFileSync(join(to, f), l.join('\r\n') + '\r\n'); console.log(`${f}: ${lines(f).length} -> ${l.length} lines`); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) trimPictures();
