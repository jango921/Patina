// Turrets, droids, shots, sounds and pictures for Republic Defender (web/src/td/), converted from the game's files. The stages themselves: build-td-stages.mjs.
//   web/assets/glb/td/*.glb, web/assets/audio-td.json, web/assets/td/lines.json (who says what), web/art/ui/sourceart/*.png
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from './build-actors.mjs';
import { readAdr, dress } from './adr.mjs';
import { dmeToGlb } from './dme-to-glb.mjs';
import { DROIDS, modelOf, POWERUPS, SPECIALS, STAGES, TOWERS, soundIds, SPEAKERS, FIRST_ICONS } from '../web/src/td/stage.js';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/glb/td');
mkdirSync(OUT, { recursive: true });
const lower = (d) => new Map(readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), f]));
const DME = lower('dme'), DDS = lower('dds'), ADR = lower('adr');
const adr = (n) => readAdr(join(EX, 'adr', ADR.get(n.toLowerCase() + '.adr')));
// some names have a stray length mark in front
const clip = (list, ...res) => { for (const re of res) { const c = list.find((x) => re.test(x)); if (c) return c.replace(/\.gr2$/i, '').replace(/^[^A-Za-z]+/, ''); } return undefined; };
const only = process.argv[2] && new RegExp(process.argv[2], 'i');
const want = (n) => !only || only.test(n);
const tried = (n, f) => { if (want(n)) try { f(); } catch (e) { console.warn('FAILED', n, e.message); } };

function still(n) {
  const def = adr(n); let file = def.model; while (file && !DME.has(file.toLowerCase()) && file.length > 8) file = file.slice(1);   // as in build-rooms.mjs
  const { glb, model } = dmeToGlb(readFileSync(join(EX, 'dme', DME.get(file.toLowerCase()))), (t) => DDS.get(t.toLowerCase()) || t, (m) => dress(m, def));
  writeFileSync(join(OUT, n + '.glb'), glb);
  console.log(n, model.bbox.map((v) => +v.toFixed(1)).join(), model.texNames.join(' '));
}
function moving(n, clips, out = n, look = undefined) { const c = Object.fromEntries(Object.entries(clips).filter(([, v]) => v)); c.idle ? build(out, [[n], c, look], OUT) : still(n); }

for (const key of Object.keys(TOWERS)) for (const r of [1, 3, 5]) {
  const n = `Tower_${key}_Rank${r}`;
  tried(n, () => { const c = [...new Set(adr(n).clips)]; moving(n, { idle: clip(c, /IdleUp\.gr2/i, /_Stand\.gr2/i), open: clip(c, /EmergeUp\.gr2/i, /_Open\.gr2/i), shut: clip(c, /RetractDown\.gr2/i, /_(Shut|Close)\.gr2/i), attack: clip(c, /AttackBlaster\.gr2/i, /_(Tower)?Attack\.gr2/i, /Throw\.gr2/i) }); });
}
['white', 'green', 'blue', 'yellow', 'purple', 'red'].forEach((c, i) => tried(`Tower_Base_${i}`, () => build(`Tower_Base_${i}`, [['Tower_Base'], { idle: i ? 'Tower_Base_Standard_Open_Idle' : 'Tower_Base_Standard_Shut_Idle', open: 'Tower_Base_Standard_Open', shut: 'Tower_Base_Standard_Shut' }, `Tower_Base_${c}.dds`], OUT)));

for (const [out, { model: n, look }] of [...Object.entries(DROIDS).map(([k, d]) => [modelOf(k), d]), ...SPECIALS.map((s) => [s.model, s])]) if (n) tried(out, () => {
  const c = [...new Set(adr(n).clips)], walk = clip(c, /Loc_Walk\.gr2/i, /_Walk\.gr2/i, /_Run\.gr2/i), run = clip(c, /Loc_Run\.gr2/i);
  const texture = look && `${n}_${look}_CG.dds`;
  moving(n, { idle: clip(c, /Loc_Stand\.gr2/i, /_Stand\.gr2/i), walk: /Droideka|Commando|TankMine/.test(n) ? run ?? walk : walk, death: clip(c, /Death(Backward1|1|4Combat)?\.gr2/i, /DieBackwards\.gr2/i, /Death\w*\.gr2/i) }, out, texture);
});
for (const n of ['Christophsis_ShipDroid_01', 'Missile_TD_01', 'ThermalDetonator_Med', 'Tower_Range_Ring', 'SeismicCharge', ...['Blue', 'Green', 'Red', 'Purple', 'Thick_Green'].flatMap((c) => [2, 3, 4, 5].map((r) => `BlasterTracer_Pill_TD_${c}_R${r}`))]) tried(n, () => still(n));

// ---- sounds ---- everything as the game's own table has it (see build-audio.mjs); all heard at the same loudness wherever they happen
const xml = readFileSync(join(EX, 'xml/ActorSoundEmitterDefinitions.xml'), 'latin1'), attrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const FILES = new Map(['mp3', 'ogg'].flatMap((d) => readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`]))), real = (f) => FILES.get(f.toLowerCase()) ?? FILES.get(f.toLowerCase().replace(/\.mp3$/, '_en_us.mp3')) ?? null;
const ids = new Set(soundIds()), sounds = {};
for (const [, head, body = ''] of xml.matchAll(/<EffectDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/EffectDefinition>)/g)) {
  const a = attrs(head); if (!ids.has(+a.id)) continue;
  const n = (k, or) => (a[k] === undefined ? or : +a[k]);
  sounds[a.id] = { name: a.name, files: [...body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => attrs(m[1])).map((f) => [real(f.fileName), +f.weight]).filter(([f]) => f), volume: n('volume', 1), volumeRange: n('volumeOffset', 0), rate: n('rateMultiplier', 1), rateRange: n('rateMultiplierOffset', 0),
    loop: a.loopCount === '0', near: 1, far: 100, fadeIn: n('fadeTime', 0) / 1000, fadeOut: n('fadeOutTime', 0) / 1000, flat: true };
}
writeFileSync(join(ROOT, 'web/assets/audio-td.json'), JSON.stringify(sounds));
// Who says what: what is said is written down from the recordings (tools/local/td-lines.tsv, not part of this repository), who says it is in their names.
const said = new Map((existsSync(join(ROOT, 'tools/local/td-lines.tsv')) ? readFileSync(join(ROOT, 'tools/local/td-lines.tsv'), 'utf8') : '').trim().split('\n').map((l) => l.split('\t'))), lines = {};
for (const [id, s] of Object.entries(sounds)) for (const [file] of s.files.slice(0, 1)) { const name = file.replace(/^.*\//, '').replace(/(_en_us)?\.(mp3|ogg)$/i, ''), who = Object.keys(SPEAKERS).find((k) => name.toUpperCase().startsWith('DX_' + k)); const text = said.get(name.toUpperCase()); if (who && text) lines[id] = [who, text]; else if (/^DX_/i.test(name) && !/NARRATOR/i.test(name)) console.warn('no words or speaker for', name); }
writeFileSync(join(ROOT, 'web/assets/td/lines.json'), JSON.stringify(lines));
const gone = [...ids].filter((id) => !sounds[id]?.files.length); console.log(`sounds: ${Object.keys(sounds).length}${gone.length ? ', nothing for ' + gone.join(' ') : ''}`);

// ---- pictures for the windows (needs ImageMagick, like build-ui.mjs) ----
const image = new Map(readFileSync(join(EX, 'txt/Images.txt'), 'latin1').split(/\r?\n/).map((l) => l.split('^')));
const pics = [2, 36, ...Object.values(TOWERS).map((t) => t.icon), ...Object.values(DROIDS).flatMap((d) => [d.icon, ...(d.icons ?? [])]), ...FIRST_ICONS, ...Object.values(SPEAKERS).map((s) => s[1]), ...Object.values(POWERUPS).map((p) => p.id), ...SPECIALS.map((s) => s.icon), 119, ...STAGES.flatMap((s) => [s.icon, s.tile])].filter(Boolean).map((id) => image.get(String(id)));
for (const f of new Set([...pics, ...Object.values(POWERUPS).map((p) => p.icon + '.dds')])) { const r = DDS.get(f?.toLowerCase()); if (!r) { console.warn('no picture', f); continue; } execFileSync('magick', [join(EX, 'dds', r) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); }
