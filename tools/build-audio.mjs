// Collects the game's own sound data for the rooms into web/assets/audio.json. The sound files themselves are played from extracted/.
//   xml/<zone>Areas.xml                    which background, music and positioned sounds belong to which part of a room
//   xml/ActorCompositeEffectDefinitions.xml  effect number -> sound number
//   xml/ActorSoundEmitterDefinitions.xml     sound number -> files, volume, pitch, distances
//   adr/<character>.adr                    at which moment of an animation a sound plays (footsteps, droid servos)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOMS } from './rooms.mjs';
import { LOTS } from './housing.mjs';
import { WORLDS } from './worlds.mjs';
import { VOICES } from '../web/src/combat/rules.js';
import { TALKS } from '../web/src/talks.js';
import { ORIGIN as VERANDA } from './veranda-doors.mjs';
import { readSounds } from './adr-sounds.mjs';
import { ACTORS } from './build-actors.mjs';
import { ATTACKS, ATTACKS_FEMALE } from './attacks.mjs';

const EX = join(import.meta.dirname, '../extracted');
const xml = (f) => readFileSync(join(EX, 'xml', f), 'latin1');
const attrs = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const FILES = new Map(['mp3', 'ogg'].flatMap((d) => readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`])));
const real = (f) => FILES.get(f.toLowerCase()) ?? FILES.get(f.toLowerCase().replace(/\.mp3$/, '_en_us.mp3')) ?? null;   // spoken lines carry a language

const DEFS = new Map([...xml('ActorSoundEmitterDefinitions.xml').matchAll(/<EffectDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/EffectDefinition>)/g)]
  .map(([, head, body = '']) => { const a = attrs(head); return [+a.id, { a, files: [...body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => attrs(m[1])) }]; }));
const EFFECTS = new Map([...xml('ActorCompositeEffectDefinitions.xml').matchAll(/<EffectDefinition name="([^"]*)" id="(\d+)"[^>]*>([\s\S]*?)<\/EffectDefinition>/g)]
  .map(([, name, id, body]) => [+id, { name, sounds: [...body.matchAll(/effectType="SOUND" effectId="(\d+)"/g)].map((m) => +m[1]) }]));

const sounds = {};
function use(id) {
  const d = DEFS.get(id); if (!d) { console.warn('no sound', id); return null; }
  if (!sounds[id]) {
    const { a } = d, n = (k, or) => (a[k] === undefined ? or : +a[k]);
    const files = d.files.map((f) => { const r = real(f.fileName); if (!r && !/NullSound|^Silence/.test(f.fileName)) console.warn('missing file', f.fileName); return [r, +f.weight]; });
    sounds[id] = { name: a.name, files, volume: n('volume', 1), volumeRange: n('volumeOffset', 0), rate: n('rateMultiplier', 1), rateRange: n('rateMultiplierOffset', 0),
      loop: a.loopCount === '0', near: n('attenuationDistance', 0.5), far: n('clipDistance', 32), fadeIn: n('fadeTime', 0) / 1000, fadeOut: n('fadeOutTime', 0) / 1000,
      flat: a.controlType === '1' };
  }
  return id;
}

// ---- rooms ----
const parsed = {};
const areasOf = (zone) => (parsed[zone] ??= [...xml(`${zone}Areas.xml`).matchAll(/<AreaDefinition ([^>]*?)(?:\/>|>([\s\S]*?)<\/AreaDefinition>)/g)]
  .map(([, head, body = '']) => ({ ...attrs(head), props: [...body.matchAll(/<Property ([^>]*)\/>/g)].map((m) => attrs(m[1])) })));

function areasIn(zone, area, height, place, [under, over] = [5, 40]) {
  const all = areasOf(zone), byId = new Map(all.map((x) => [x.id, x])), out = [];
  for (const x of all) {
    const p = (n) => ['x', 'y', 'z'].map((k) => +x[k + n]), r = +x.radius || 0;
    const lo = x.shape === 'box' ? p(1) : p(1).map((v) => v - r), hi = x.shape === 'box' ? p(2) : p(1).map((v) => v + r);
    if (hi[0] < area[0] || lo[0] > area[2] || hi[2] < area[1] || lo[2] > area[3] || hi[1] < height - under || lo[1] > height + over) continue;
    const from = x.props.length ? x : byId.get(x.parentAreaId);        // an area without its own list uses its parent's
    for (const q of from?.props ?? []) {
      const list = q.type === 'CompositeEffect' ? EFFECTS.get(+q.CompositeEffectDefId)?.sounds ?? [] : +q.SoundDefinitionId ? [+q.SoundDefinitionId] : [];
      const kind = q.type === 'Music(Background)' ? 'music' : q.type === 'Sound(Background)' ? 'bed' : 'spot';
      const a = place(lo), b = place(hi);
      const shape = x.shape === 'box' ? { min: a.map((v, i) => Math.min(v, b[i])), max: a.map((v, i) => Math.max(v, b[i])) } : { at: place(p(1)), radius: r };
      for (const id of list) if (use(id)) out.push({ name: x.name, kind, sound: id, ...shape });
    }
  }
  return out;
}
const round = (v) => +v.toFixed(2);
const rooms = {};
for (const [id, { zone, origin, area }] of Object.entries(ROOMS)) rooms[id] = areasIn(zone, area, origin[1], (p) => p.map((v, i) => round(v - origin[i])));
rooms.Veranda = areasIn('JediTemple', [VERANDA[0] - 45, VERANDA[2] - 60, VERANDA[0] + 45, VERANDA[2] + 60], VERANDA[1] + 20,
  (p) => [round(p[2] - VERANDA[2]), round(p[1] - VERANDA[1]), round(VERANDA[0] - p[0])]);
// the lots of the houses; two of them have no list of their own: the holiday one is Orto Plutonia again, the mining crater stays quiet
for (const [id, { zone }] of Object.entries(LOTS)) {
  const file = { Housing_EmptyLot_LifeDay: 'Housing_EmptyLot_OrtoPlutonia', 'Housing_EmptyLot_Excis5-1': null }[zone], from = file === undefined ? zone : file; if (!from) continue;
  const { area: [x0, z0, x1, z1], level } = JSON.parse(readFileSync(join(EX, `../web/assets/housing/${id}.scene.json`))).lot; rooms['House:' + id] = areasIn(from, [x0 - 40, z0 - 40, x1 + 40, z1 + 40], level, (p) => p.map(round));
}
// the planets of the Galaxy Map, whole, and the guns of their enemies
for (const [id, { zone }] of Object.entries(WORLDS)) { const { x, z } = JSON.parse(readFileSync(join(EX, `../web/assets/worlds/${id}.scene.json`))).world; rooms[id] = areasIn(zone, [x[0], z[0], x[1], z[1]], 0, (p) => p.map(round), [300, 300]); }
for (const g of Object.values(JSON.parse(readFileSync(join(EX, '../web/assets/worlds/foes.json'))).guns)) g.sounds.forEach(use);
for (const t of Object.values(TALKS)) for (const [, id] of t.lines) use(id);
for (const v of Object.values(VOICES)) for (const id of Object.values(v).flat()) use(id);
// the fountain brings its own sound: effect "EFX_Water_VerandaFountain"
const fountain = [...EFFECTS.values()].find((e) => e.name === 'EFX_Water_VerandaFountain');
const spot = JSON.parse(readFileSync(join(EX, '../web/assets/veranda.scene.json'))); 
const basin = [...(spot.pieces ?? []), ...(spot.structure ?? []), ...(spot.props ?? [])].find((p) => p.name === 'JediTemple_Veranda_Fountain').position;
for (const id of fountain.sounds) if (use(id)) rooms.Veranda.push({ name: 'Fountain', kind: 'spot', sound: id, at: basin, radius: sounds[id].far });

// ---- animations ----
const events = (list) => (list ?? []).filter((e) => use(e.sound));
const soundsOf = (adr, attacks) => {
  const body = readSounds(join(EX, `adr/${adr}.adr`)).anims;
  const player = { walk: events(body.loc_walk), run: events(body.loc_run), sprint: events(body.loc_sprint), land: events(body.loc_land),
    jump: [{ sound: use(1627), times: [0] }] };            // FOLY_Jump_Jedi
  for (const [name, { sounds: list }] of Object.entries(attacks)) if (list.length) player[name] = events(list);
  return player;
};
const player = soundsOf('Char_HumanMaleBody', ATTACKS), playerFemale = soundsOf('Char_HumanFemaleBody', ATTACKS_FEMALE);
if (!playerFemale.sprint.length) playerFemale.sprint = player.sprint;     // her sprint has no footsteps marked in the files; she gets his (ours)
// the guns' own sounds (web/src/looks.js plays them)
for (const x of JSON.parse(readFileSync(join(EX, '../web/assets/ui/custom.json'))).items) for (const s of x.shot?.sounds ?? []) use(s.id);
const actors = {};
for (const [name, [parts, clips]] of Object.entries(ACTORS)) {
  if (name.startsWith('HallWalk_')) { actors[name] = { walk: player.walk }; continue; }     // footsteps for those who walk about the rooms
  const own = Array.isArray(parts[0]) ? parts[0][0] : parts[0];
  let def; try { def = readSounds(join(EX, 'adr', own + '.adr')); } catch { continue; }
  for (const [clip, gr2] of Object.entries(clips)) {
    // the same animation file can serve several states; the standing one is what these people do
    const same = Object.keys(def.files).filter((a) => gr2 && def.files[a] === gr2.toLowerCase()), anim = same.find((a) => a === 'loc_stand') ?? same[0];
    const list = events((def.anims[anim] ?? []).filter((e) => !/_FG_|_TD_|_LT_|_AC_|_WP_/.test(DEFS.get(e.sound)?.a.name)));   // lines for minigames; room lines are in voices.js
    if (list.length) (actors[name] ??= {})[clip] = list;
  }
}

// the shooting range: every shot of the exercise (times from section 13 of Char_CloneNPC.adr, effect PFX_Light_MuzzleFlash_ShootingRange)
for (const [n, clip] of [['RangeClone', 'shoot'], ['CommanderStone', 'idle']]) (actors[n] ??= {})[clip] = [{ sound: use(1946), times: [0.359, 1.5, 2.784, 4.524, 5.815, 7.54], flash: true }];

// ---- windows ---- what the windows ask for by name -> the sound of that name
const ui = Object.fromEntries(Object.entries({
  UI_BUTTON_CLICK: 'UI_Menu_Select', UI_BUTTON_HOVER: 'UI_Menu_MouseOver', UI_TAB_SELECT: 'UI_Menu_Select_Tab', UI_ADD_FAVORITE: 'UI_Menu_Add_Favorite', UI_STORE_OPEN: 'UI_Menu_StoreWindow_Open',
  UI_LARGE_WINDOW_OPEN: 'UI_Menu_LargeWindow_Open', UI_LARGE_WINDOW_CLOSE: 'UI_Menu_LargeWindow_Close', UI_LARGE_WINDOW_MINIMIZE: 'UI_Menu_Window_Minimize', UI_LARGE_WINDOW_MAXIMIZE: 'UI_Menu_Window_Maximize',
  UI_SMALL_WINDOW_OPEN: 'UI_Menu_ClearWindow_Open', UI_SMALL_WINDOW_CLOSE: 'UI_Menu_ClearWindow_Close', UI_SLIDE_DOWN: 'UI_Menu_SmallWindow_Dropdown_Down', UI_SLIDE_UP: 'UI_Menu_SmallWindow_Dropdown_Up',
  UI_MINIGAME_WINDOW_OPEN: 'UI_Menu_Minigame_Window_Open', UI_MINIGAME_MOUSE_OVER: 'UI_Menu_Minigame_MouseOver', UI_MINIGAME_DOOR_TRANSITION: 'UI_Menu_Minigame_Door_Trans',
  UI_MINIGAME_SELECT_TRANSITION_IN: 'UI_Menu_Minigame_Select_Trans_In', UI_MINIGAME_SELECT_TRANSITION_OUT: 'UI_Menu_Minigame_Select_Trans_Out', UI_GENERAL_NOTIFICATION: 'UI_Notification',
  UI_MENU_PURCHASE: 'UI_Menu_Purchase', UI_MENU_SET_COMPLETE: 'UI_Menu_SetComplete', UI_BUDDY_SIGN_ON: 'UI_IM_SignOn', UI_BUDDY_SIGN_OFF: 'UI_IM_SignOff',
  UI_CHAT_RECEIVE: 'UI_IM_MessageReceived', UI_CHAT_SEND: 'UI_IM_MessageSent', REFUSED: 'UI_Menu_Bad',
}).map(([k, name]) => [k, use([...DEFS].find(([, d]) => d.a.name === name)[0])]));

const loading = use(1144);                                // MX_Load_Screen

use(1090);                                                // the starfighters leaving the Hangar (flybys.js)

// ---- spoken lines ---- every line recorded for these rooms, by name
const lines = {};
for (const [id, { a }] of DEFS) if (/^DX_(TROOPER_WP_(HNGR|LNGE|OFFICER_CLUB|TRAINING|WAR_ROOM)|TROOPER_OFFICER_CLUB|SALES_0[1245]_WP|SALES_03_WP|JOCASTA_WP_JOC|JEDI_M_WP_LIGHTSABER|F_JEDI_WP|AHSOKA_WP|BREAKER_WP_TRANSPORT|Fisto_SB_Intro)/.test(a.name)) { use(id); lines[a.name.slice(3)] = id; }

writeFileSync(join(EX, '../web/assets/audio.json'), JSON.stringify({ sounds, rooms, player, playerFemale, actors, ui, lines, loading }));

// ---- minigames ---- they ask for their sounds by number while playing; everything recorded for them goes in a table of its own
const own = new Set(Object.keys(sounds));
for (const [id, { a }] of DEFS) if (/(^|_)FG_|_HFZ_|HASBRO|FLT_CMD|TACT_DROID_FC|Holo?S?cramble|MineBuster|StuntGungan|DroidProg|BREAKER_RG|RocktResc/i.test(a.name)) use(id);
for (const g of Object.values(JSON.parse(readFileSync(join(EX, '../web/assets/ui/stages.json'))))) for (const s of g.stages) if (DEFS.has(String(s.say)) || DEFS.has(s.say)) use(DEFS.has(s.say) ? s.say : String(s.say));      // what is said when a stage is chosen
const games = Object.fromEntries(Object.entries(sounds).filter(([id]) => !own.has(id)));
writeFileSync(join(EX, '../web/assets/audio-games.json'), JSON.stringify(games));
for (const id in games) delete sounds[id];
console.log(Object.keys(games).length, 'minigame sounds');
for (const [r, list] of Object.entries(rooms)) console.log(r + ': ' + list.map((x) => `${x.kind} ${sounds[x.sound].name}${x.at ? '@' + x.at : ''}`).join(', '));
console.log('player', JSON.stringify(player)); console.log('actors', Object.entries(actors).map(([n, c]) => n + ' ' + Object.entries(c).map(([k, l]) => k + ':' + l.map((e) => sounds[e.sound].name + '@' + e.times)).join(';')).join('\n       '));
console.log(Object.keys(sounds).length, 'sounds,', Object.keys(lines).length, 'spoken lines');
