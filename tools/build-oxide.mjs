// What the open server project Oxide (github.com/soir20/oxide, AGPL-3.0) knows and the packs do not say: the names of the items, what changes
// of looks cost, and the stages of the minigames. Only these facts are read from its settings; no code of it is used, and nothing of it is run.
//   git clone https://github.com/soir20/oxide <folder>;  node tools/build-oxide.mjs <folder>
//   -> tools/oxide-items.json          { image set of the icon: [name, price or 0, 1 = for members] }     used by build-ui.mjs and build-custom.mjs
//   -> web/assets/ui/stages.json       { file of the game: { map, stages: [{ short, icon, picture, say, rate }] } }
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..'), from = process.argv[2];
if (!from) { console.log('node tools/build-oxide.mjs <folder with a copy of github.com/soir20/oxide>'); process.exit(1); }
const files = (d) => readdirSync(d).sort().flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.yaml') ? [p] : []; });
const bare = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

// ---- items ---- each is a list entry with its name in the comment above it
const items = {}, late = [];
for (const f of files(join(from, 'config/items'))) {
  let name = null, it = null;
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    let m;
    if ((m = /^#\s*(.+)/.exec(line))) name = m[1].trim();
    else if ((m = /^- guid: (-?\d+)/.exec(line))) { it = { name, f, cost: 0 }; name = null; if (it.name) late.push(it); }
    else if (it && (m = /^ {2}(icon_set_id|cost|members): (\S+)/.exec(line))) it[m[1]] = m[2];
  }
}
// some pictures belong to several items: the ones that were really sold come first
const rank = ({ f }) => (/unreleased/.test(f) ? 2 : /retired|boosts/.test(f) ? 1 : 0);
for (const x of late.sort((a, b) => rank(a) - rank(b))) if (+x.icon_set_id) items[x.icon_set_id] ??= [x.name, +x.cost || 0, x.members === 'true' ? 1 : 0];
writeFileSync(join(ROOT, 'tools/oxide-items.json'), '{\n' + Object.entries(items).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n') + '\n}\n');

// ---- stages ---- of the games that are one of the original files
const games = {}; let group = null, map = '', stage = null;
const done = () => { if (stage?.file) { const g = games[stage.file.toLowerCase()] ??= { map: stage.map, stages: [] }; const { short, icon, picture, say, rate } = stage; g.stages.push({ short, icon, picture, say, rate }); } stage = null; };
for (const line of readFileSync(join(from, 'config/minigames.yaml'), 'utf8').split(/\r?\n/)) {
  const depth = line.search(/\S/), t = line.trim(); let m;
  if (depth === 6 && /^- guid: \d+$/.test(t)) { done(); map = ''; }
  else if (/^- !/.test(t)) { done(); if (/^- !Stage$/.test(t)) stage = { map }; }
  else if ((m = /^stage_select_map_name: (.*)$/.exec(t))) map = bare(m[1]);
  else if (stage && (m = /^(short_name|stage_icon_id|start_screen_icon_id|start_sound_id|game_swf_name|score_to_credits_expression): (.+)$/.exec(t))) {
    const v = bare(m[2]);
    if (m[1] === 'game_swf_name') stage.file = v.replace(/\.swf$/i, '');
    else if (m[1] === 'score_to_credits_expression') { const r = /^x(?: \/ ([\d.]+))?$/.exec(v); stage.rate = r ? +(r[1] ?? 1) : 100; }
    else stage[{ short_name: 'short', stage_icon_id: 'icon', start_screen_icon_id: 'picture', start_sound_id: 'say' }[m[1]]] = m[1] === 'short_name' ? v : parseInt(v.replace(/^\D+/, '')) || 0;
  }
}
done();
writeFileSync(join(ROOT, 'web/assets/ui/stages.json'), JSON.stringify(games));
console.log(`${Object.keys(items).length} items; ` + Object.entries(games).map(([f, g]) => `${f} ${g.stages.length} (${g.map})`).join(', '));
