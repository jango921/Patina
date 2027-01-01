// npm run build -- <folder with a copy of github.com/soir20/oxide> : runs the whole asset pipeline: converts the extracted game assets to web formats,
// in the right order. Before it: npm run extract. What is in one row does not depend on each other and runs at the same time.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), OXIDE = process.argv[2], stop = (text) => { console.error(text); process.exit(1); };
if (!OXIDE || !existsSync(join(OXIDE, 'config'))) stop('Usage: npm run build -- <folder>\nThe folder is a copy of Oxide:  git clone https://github.com/soir20/oxide <folder>');
if (!existsSync(join(ROOT, 'extracted/dds'))) stop('extracted/ is missing. Run "npm run extract" first.');
if (!existsSync(join(ROOT, 'client_original/locale/en_us_data.dat'))) stop('The text and interface resources of the game are missing.');
if (!existsSync(join(ROOT, 'tools/local/credits-only.mjs'))) stop('tools/local/credits-only.mjs is missing, so the windows cannot be built. See README.md, "Credits only".');
if (spawnSync('magick', ['-version']).error) stop('ImageMagick is missing (the command "magick").');

const ROWS = [
  [['locale'], ['flash'], ['oxide', OXIDE]],
  [['ui']],
  [['character'], ['bubble'], ['namefont'], ['cursor']],
  [['custom']],
  [['sets', OXIDE]],
  [['veranda'], ['rooms'], ['actors'], ['td-stages']],
  [['td']], [['sf']], [['duel']], [['sr']], [['cards']], [['housing']], [['worlds']],
  [['audio']], [['pictures']],
];
for (const d of ['web/assets/ui', 'web/assets/glb', 'web/assets/movies', 'web/assets/td', 'web/assets/rooms', 'web/assets/housing', 'web/assets/worlds', 'web/art/ui/sourceart', 'web/Runtime/Client/Resources/Images']) mkdirSync(join(ROOT, d), { recursive: true });
const run = ([name, ...args]) => new Promise((ok, no) => {
  const began = Date.now(), p = spawn(process.execPath, [join(ROOT, `tools/build-${name}.mjs`), ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }); let said = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said = (said + d).slice(-4000); });
  p.on('exit', (code) => { if (code) return no(new Error(`build-${name} failed:\n${said}`)); console.log(`${name}: done in ${Math.round((Date.now() - began) / 1000)} s`); ok(); });
});
try { for (const row of ROWS) await Promise.all(row.map(run)); } catch (e) { stop(e.message); }
console.log('Ready. Start it with "npm start".');
