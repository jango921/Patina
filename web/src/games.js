// Play Now: opens the game's own MinigamePortal window and supplies the rows its server used to send.
// Logos and category pictures are the originals, by image number (extracted/txt/Images.txt).
// Which game sits in which category, which are popular, the stages of each and what a score pays were server data. They are as the open server
// project Oxide has them (tools/build-oxide.mjs); where Republic Defender, Starfighter and Jedi Jump belong is our choice, as it lacks those.
import { saves } from './saves.js';
import { NAME } from './me.js';
import { closeWindow, isOpen, movieOf, openWindow, whenGameEscape } from './windows.js';
import { addSounds, allGameSounds, gameSound, loadGameSounds } from './audio.js';
import { earn } from './store.js';
import { STAGES } from './td/stage.js';
import { label } from './text.js';
import { say as notify } from './messages.js';
import { activeClass, gain, profiles, rankOf } from './classes.js';
import { SCOUNDREL, classOf, gradeOf } from './ranks.js';
import { cardTable } from './cards/face.js';
import { openBox, winStage, wonStages } from './cards/box.js';
import { bestOf, enterScore, openCalendar } from './tournament.js';

const POPULAR = 1, RECENT = 6, ACTION = 2, PUZZLE = 3, DAILY = 4;                  // 1 and 6 are fixed by the window
const CATEGORIES = [                                                    // id, text id, picture
  [POPULAR, 51596, 5808], [ACTION, 51597, 5805], [PUZZLE, 51598, 5809], [DAILY, 51600, 5806], [RECENT, 900006, 5807],
];
export const CARDS = 22; const DUEL = 11, DEFENDER = 15, FIGHTER = 20, CALENDAR = 21, RACE = 23;        // the Event Calendar has a logo of the portal's size, and is on the picture of the daily shelf
// id, title, file, logo, category, popular, how-to page. Those without a file are in 3D.
const GAMES = [
  [1, 'Attack Ship', 'HasbroAttackShip', 4911, ACTION, 0, 'HowtoHasbroAttackShip'], [2, 'Blaster Training', 'blastertraining', 1233, ACTION, 1, 'HowtoBlasterTraining'],
  [3, 'Crisis on Ziro', 'CrisisZiro', 2387, ACTION, 0, 'HowtoCrisisZiro'], [4, 'Droid Programming', 'DroidProgramming', 1240, PUZZLE, 0, 'HowtoDroidProgramming'],
  [5, 'Fleet Commander', 'FleetCommander', 4449, PUZZLE, 1, 'HowtoFleetCommander'], [6, 'Force Connection', 'ForceConnection', 4041, PUZZLE, 1, 'HowtoForceConnection'],
  [7, 'Force Perception', 'ForcePerception', 1241, PUZZLE, 0, 'HowtoForcePerception'], [8, 'Holo Scramble', 'HoloScramble', 5342, PUZZLE, 0, 'HowtoHoloScramble'],
  [9, 'Infiltration', 'Infiltration', 1242, PUZZLE, 0, 'HowtoInfiltration'], [10, 'Jedi Jump', 'forcejump', 1243, ACTION, 0, null],
  [DUEL, 'Lightsaber Duel', null, 1244, ACTION, 1, 'HowtoDueling'], [12, 'Mine Buster', 'MineBuster', 1245, PUZZLE, 1, 'HowtoMineBuster'],
  [13, 'Republic Gunship', 'RepublicGunship', 1247, ACTION, 0, 'HowtoGunship'], [14, 'Stunt Gungan', 'StuntGungan', 1253, ACTION, 1, 'HowtoStuntGungan'],
  [16, 'Aquatic Assault', 'AquaticAssault', 5131, ACTION, 0, 'HowtoAquaticAssault'], [17, 'Crystal Attunement', 'crystalattunement', 1235, PUZZLE, 0, 'HowtoCrystalAttunement'],
  [18, 'Rocket Rescue', 'r2', 1248, ACTION, 0, 'HowtoRocketRescue'], [19, 'Star Typer', 'startyper', 1252, PUZZLE, 0, 'HowtoStarTyper'],
  [DEFENDER, 'Republic Defender', null, 1246, ACTION, 1, 'HowtoRepublicDefender'],       // in 3D: src/td/
  [FIGHTER, 'Starfighter', null, 1251, ACTION, 1, 'HowtoStarfighter'],                  // in 3D: src/sf/
  [RACE, 'Speeder Bike Racing', null, 1250, ACTION, 1, 'HowtoSpeederbike'],             // in 3D: src/sr/
];

// Card Assault (src/cards/) is only there if its cards are: see tools/build-cards.mjs
// (a file with nothing but null stands for "not there", which spares the browser's console a 404)
fetch('./assets/cards/cards.json').then((r) => (r.ok ? r.json() : null)).then((cards) => { if (cards) GAMES.push([CARDS, 'Card Assault', null, 5879, PUZZLE, 1, null]); }).catch(() => {});

const recent = () => { try { return JSON.parse(saves.cwaRecentGames || '[]').filter((id) => GAMES.some((g) => g[0] === id)); } catch { return []; } };
const TABLES = {
  'BaseClient.MiniGameCategory': () => CATEGORIES.map(([id, text, image], i) => ({ CategoryId: id, 'Name String Id': text, 'Image Id': image, 'Display Order': i })),
  'BaseClient.MiniGamePortal': () => [...GAMES, [CALENDAR, 'Event Calendar', null, 5817, DAILY, 0]].map(([id, title, , logo, category, popular]) => ({ TypeId: id, TypeName: title, TypeDescription: '',
    MiniGameGroupId: id, IconId: logo, BackgroundIconId: 0, IsMembersOnly: 0, IsMicro: 0, LockStatus: 1, IsActive: 1, CategoryId: category,
    CategoryName: '', HasPlayedBefore: 0, HasNewStages: 0, IsNew: 0, IsGameOfTheDay: 0, IsPopular: popular })),
  'BaseClient.MiniGameRecentlyPlayed': () => recent().map((id) => ({ Type: id, GroupId: id, 'Members Only': 0 })),
};
const table = (name) => TABLES[name]?.() ?? [];
const rows = (name) => table(name).length;
const data = (name, row, column) => { const x = table(name)[row]?.[column]; return x === undefined ? null : String(x); };
const find = (name, column, value) => table(name).findIndex((r) => String(r[column]) === String(value));

// the high score list: only this browser's own best
export const topScores = (id) => (best()[id] ? [{ 'Game Name': gameTitle(id), GroupName: gameTitle(id), GameId: id, 'Player Guid': '1', 'Player Name': NAME, Rank: 1, Score: best()[id], ScoreTypeNumber: 0, Time: 0, 'Times Played': 1 }] : []);

const answer = (kind, a, b, c) => (kind === 'rows' ? rows(a) : kind === 'data' ? data(a, b, c) : kind === 'find' ? find(a, b, c) : null);

let playStage = () => {};
export const whenStage = (f) => { playStage = f; };
// ---- what the profile shows: how often and how long each game was played, and the best scores as they came ----
// The small blue pictures, icon_game_*_blue: the profile of the recording shows this kind.
const SMALL = { 1: 4905, 2: 1391, 3: 2391, 4: 533, 5: 4459, 6: 3922, 7: 535, 8: 5340, 9: 1231, 10: 883, 11: 368, 12: 885, 13: 887, 14: 542, 16: 5129, 17: 529, 18: 538, 19: 540, [DEFENDER]: 375, [FIGHTER]: 374, [RACE]: 371, [CARDS]: 2159 };
export const groupIcon = (id) => SMALL[id] ?? 0;
const times = () => { try { return JSON.parse(saves.cwaPlays || '{}'); } catch { return {}; } };
let run = null;                                           // the game being played: { id, at }
function begin(id) { endPlay(); run = { id, at: Date.now() }; const t = times(), x = t[id] ?? { n: 0, ms: 0 }; saves.cwaPlays = JSON.stringify({ ...t, [id]: { ...x, n: x.n + 1 } }); }
export function endPlay() {
  if (!run) return; const { id, at } = run; run = null;
  const t = times(), x = t[id] ?? { n: 1, ms: 0 }; saves.cwaPlays = JSON.stringify({ ...t, [id]: { ...x, ms: x.ms + Date.now() - at } });
}
// Most played first.
export const played = () => Object.entries(times()).filter(([id]) => gameTitle(Number(id))).map(([id, x]) => ({ id: Number(id), name: gameTitle(Number(id)), ...x })).sort((a, b) => b.n - a.n || b.ms - a.ms);
export const GAME_DATA = () => GAMES.map(([id, Name]) => ({ Id: id, Name, GroupId: id, GroupName: Name, GroupIcon: groupIcon(id), 'Icon ID': groupIcon(id), 'Members Only': 0 }));
export const gameScores = () => GAMES.filter(([id]) => best()[id]).map(([id, name], i) => ({ GroupId: id, GroupName: name, GroupIcon: groupIcon(id), GroupRanking: i + 1, GroupTopMiniGameId: id, GroupTopMiniGameIconId: groupIcon(id), GroupTopMiniGameName: name,
  GroupTopMiniGameScore: best()[id], GroupTopMiniGameRank: 0, GroupTopMiniGameTimesPlayed: times()[id]?.n ?? 1, GroupTopMiniGameTime: times()[id]?.ms ?? 0, GroupTopMiniGameStage: 0, 'My MiniGameScore': best()[id] }));
const wall = () => { try { return JSON.parse(saves.cwaFeed || '[]'); } catch { return []; } };
export const feed = () => wall().map((x) => { const d = new Date(x.at), two = (n) => String(n).padStart(2, '0');
  return { DefinitionId: 1, InstanceId: x.at, EventType: 'ScorePersonalBest', InteractionType: 'PlayMinigame', NameValueText: `GameId^${x.id}##Score^${x.score}`, CreateDate: [two(d.getMonth() + 1), two(d.getDate()), two(d.getFullYear() % 100)].join('/'), CreateTime: Math.floor(x.at / 1000),
    EntryText: `New personal best in ${gameTitle(x.id)}: ${x.score.toLocaleString('en-US')}` }; });      // the words are ours: the game's were on its server
export const dropFeed = (at) => { saves.cwaFeed = JSON.stringify(wall().filter((x) => String(x.at) !== String(at))); };

// Keeps the best score, pays the credits and gives the experience; returns how many of both.
export function reward(id, score, pay = null, rises = null, xp = null) {
  endPlay(); if (score > (best()[id] ?? 0)) saves.cwaFeed = JSON.stringify([{ at: Date.now(), id, score }, ...wall()].slice(0, 50));
  saves.cwaHighScores = JSON.stringify({ ...best(), [id]: Math.max(score, best()[id] ?? 0) });
  const coins = pay ?? Math.min(250, Math.max(0, Math.round(score / 100)));
  if (coins) earn(coins);
  return [coins, gain(xp ?? coins, rises)];
}
let say = () => {}, howTo = () => {}, optionsMenu = () => {};
export function gameHooks(h) { say = h.say; howTo = h.howTo; optionsMenu = h.optionsMenu; }

export function openGames() {
  openWindow('portal', { file: 'MinigamePortal.swf', w: 1024, h: 768, size: 'own', on(kind, a, b, c) {
    if (kind === 'lua' && a === 'MiniGameFlow:CreateMiniGameGroup') setTimeout(() => launchGroup(Number(b)));
    if (kind === 'lua' && a === 'MiniGameFlow:PreviousScreen') setTimeout(() => closeWindow('portal'));
    return answer(kind, a, b, c);
  } });
}

// ---- playing ----
const best = () => { try { return JSON.parse(saves.cwaHighScores || '{}'); } catch { return {}; } };
let playing = null;                                     // { game, lines, ended }
export const currentGame = () => playing?.game;
export const gameTitle = (id) => GAMES.find((g) => g[0] === id)?.[1];
export const gameHelp = () => playing?.game[6];

const remember = (id) => { saves.cwaRecentGames = JSON.stringify([id, ...recent().filter((x) => x !== id)].slice(0, 8)); };
export async function launchGroup(id) {
  if (id === CALENDAR) { closeWindow('portal'); return void openCalendar(); }
  const game = GAMES.find((g) => g[0] === id);
  if (!game) return;
  if (id === DEFENDER || id === FIGHTER || id === DUEL || id === RACE || id === CARDS) { remember(id); closeWindow('portal'); return void (id === DEFENDER ? openStages() : id === DUEL ? openDuels() : id === RACE ? openRaces() : id === CARDS ? openCards() : openMissions()); }
  remember(id);
  closeWindow('portal');
  if (await openLevels(game)) return;
  start(game);
}
// The stages of a minigame, on the original map for it. False if it has only one.
let LEVELS = null;
const levels = (game) => (LEVELS?.[game[2]?.toLowerCase()]?.stages ?? []).filter((s) => /^stage\d+$/.test(s.short));
const played1 = () => { try { return JSON.parse(saves.cwaStages || '{}'); } catch { return {}; } };        // { file of the game: { stage: best score } }
const HARD = ['Easy', 'Medium', 'Hard'], levelName = (game, i) => (levels(game).length === 3 ? HARD[i] : `Stage ${i + 1}`);
async function openLevels(game) {
  LEVELS ??= await fetch('./assets/ui/stages.json').then((r) => r.json()).catch(() => ({}));
  const list = levels(game); if (list.length < 2) return false;
  const [group, title, file, logo, , , help] = game, seen = played1()[file] ?? {}, id = (i) => group * 100 + i, next = Math.max(0, list.findIndex((_, i) => !(i + 1 in seen)));
  const rowsOf = {
    'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }],
    'BaseClient.MiniGameGroup': list.map((s, i) => ({ MiniGameId: id(i), LinkGroupId: id(i), Name: levelName(game, i), Description: '', Icon: s.icon, LinkName: 'stage', ShortName: s.short, Unlocked: 1, Allowed: 1, 'Members Only': 0, ParentMiniGameId: i && list.length > 3 ? id(i - 1) : 0,
      BackgroundSwf: LEVELS[file.toLowerCase()].map, SelectedMiniGame: 0, StageNumber: i + 1, MinPlayers: 1, MaxPlayers: 1, StageProgression: 1, ShowStartScreenOnPlayNext: 1, 'MiniGame Type': 1, 'Help Swf': help ?? '', 'Start Sound ID': s.say, 'Leaderboard Position': 0,
      'High Score': seen[i + 1] ?? 0, 'Challenges Completed': 0, 'Challenges Available': 0, 'Overall Rating': 0, 'Stage Image': s.picture, 'Must Purchase Item ID': 0, PlayedCount: i + 1 in seen ? 1 : 0, New: 0, Next: i === next ? 1 : 0, IsMicro: 0, Price: 0, DisplayOrder: i, Completed: i + 1 in seen ? 1 : 0 })),
  };
  openMap({ group, name: title.toUpperCase(), icon: String(logo), back: list.length === 3 ? 'RepublicGunship' : LEVELS[file.toLowerCase()].map, rowsOf, play: (i) => start(game, i + 1) });
  return true;
}
function start(game, level = null) {
  quitGame(true); begin(game[0]);
  playing = { game, level, lines: [], ended: false };
  const mine = playing;
  document.body.classList.add('playing');
  loadGameSounds();
  if (!isOpen('gameback')) openWindow('gameback', { file: 'MinigameFlashBackground.swf', w: 800, h: 600, size: 'cover', kind: 'back' });
  openWindow('game', { file: game[2] + '.swf', w: 800, h: 600, size: 'fill', kind: 'game', words: true, level,
    on: (kind, a, b, c, m, more) => { if (kind === 'event') heard(mine, a, [b]); if (kind === 'lua' && /^NotificationHandler:/.test(a)) notice(mine, a.slice(20), b, c, ...more); return kind === 'event' ? null : answer(kind, a, b, c); },
    command: (name, text) => { const m = /^(\w+)\(([\s\S]*?)\)?$/.exec(text); if (m) heard(mine, m[1], m[2].split(',')); },
    ready: () => movieOf('game')?.player.focus() }).then((m) => { if (!m && playing === mine) quitGame(); });
}
// Messages over a game (Ready... Go, Round, power-ups): the client showed them with its own NotificationSystem.swf and told the game when one was gone. Blaster Training only starts its round then.
let notes = null;
async function notice(mine, what, ...args) {
  if (mine !== playing) return;
  if (notes?.mine !== mine) {
    notes = { mine, movie: openWindow('gamenotes', { file: 'NotificationSystem.swf', w: 800, h: 600, size: 'fill', kind: 'game notes', stage: [800, 600], until: '_root.showNotificationFromFlashMinigame',
      on: (kind, a, b, c, m, more) => {
        if (kind === 'event') heard(mine, a, [b]);
        const to = kind === 'lua' && /^MiniGameFlash:(\w+)$/.exec(a);
        if (to) setTimeout(() => { if (mine === playing) movieOf('game')?.call(...(to[1] === 'ASInvoke' ? String(b).split(',') : [to[1], b, c, ...more])); });
        return null;
      } }) };
  }
  const m = await notes.movie; if (!m || mine !== playing) return;
  if (what === 'showNotificationFromFlashMinigame') m.call(what, ...args, 0, 0, 1, 1); else m.call(what, ...args);
}
// Leaves the game; keep: another one follows, so the background stays.
export function quitGame(keep = false) {
  playing = null; endPlay(); allGameSounds('stop');
  for (const w of ['options', 'game', 'gamenotes', 'gameend', 'gameoptions', 'howto', keep ? '' : 'gameback']) closeWindow(w);
  if (!keep) document.body.classList.remove('playing');
}
export function pauseGame(on) {
  const m = movieOf('game'); if (!m?.player) return;
  m.pause(on); movieOf('gamenotes')?.pause(on);
  allGameSounds(on ? 'pause' : 'resume');
  if (!on) m.player.focus();
}
whenGameEscape(() => { if (isOpen('stages')) closeStages(); else if (isOpen('gameend')) quitGame(); else optionsMenu(); });

// What the games tell the client: sounds, and at the end the result.
const number = (x) => parseFloat(String(x).replace(/[^\d.-]/g, ''));
function heard(mine, name, args) {
  if (mine !== playing) return;
  const id = number(args[0]);
  switch (name.toLowerCase()) {
    case 'playsound': case 'playsoundtracked': return void gameSound('play', id, number(args[1]));
    case 'stopsound': case 'stopsoundtracked': return void gameSound('stop', id);
    case 'pausesound': return void gameSound('pause', id);
    case 'resumesound': return void gameSound('resume', id);
    case 'changevolume': return void gameSound('volume', id, number(args[1]));
    case 'stopallsounds': return allGameSounds('stop');
    case 'sendmsg': {
      const [what, ...rest] = args.join(',').replace(/^\s*"|"\s*$/g, '').split('\t');
      return void server(mine, what.trim().replace('FRServer_', ''), rest);
    }
    default: if (/^FRServer_/.test(name)) server(mine, name.slice(9), args);
  }
}
function server(mine, what, args) {
  if (what === 'ScoreInfo') mine.lines.push({ Name: args[0], 'Icon ID': number(args[1]) || 0, 'Score Type': number(args[2]) || 0, 'Score Count': number(args[3]) || 0, 'Score Max': number(args[4]) || 0, 'Score Points': number(args[5]) || 0 });
  else if (what === 'GameWon' || what === 'GameLost') finish(mine, what === 'GameWon', number(args[0]) || 0);
  else if (what === 'EndRoundNoValidation') {                         // Stunt Gungan, after each launch: goes on only when told what the round paid
    const coins = payFor(mine, number(args[0]) || 0) ?? 0; mine.paid = (mine.paid ?? 0) + coins; if (coins) { earn(coins); mine.xp = (mine.xp ?? 0) + gain(coins); }
    setTimeout(() => { if (mine === playing) movieOf('game')?.call('OnMessage', 'OnShowEndRoundScreenMsg', coins); });
  }
  else if (what === 'GameClose' || what === 'GameQuit') setTimeout(() => { if (mine === playing && !mine.ended) quitGame(); });
}

// Keeps the best score of a stage that was won, and says what a score is worth: each stage has its own rate. Null: not known.
function keepLevel({ game, level }, won, score) { if (!level || !won) return; const all = played1(), mine = all[game[2]] ?? {}; saves.cwaStages = JSON.stringify({ ...all, [game[2]]: { ...mine, [level]: Math.max(score, mine[level] ?? 0) } }); }
function payFor({ game, level }, score) { const l = LEVELS?.[game[2].toLowerCase()]?.stages, s = l?.[(level ?? 1) - 1]; return s ? Math.max(0, Math.round(score / s.rate)) : null; }

// The game's own end screen. A game whose rate is not known pays one credit per hundred points, 250 at most.
function finish(mine, won, score) {
  if (mine.ended) return;
  mine.ended = true;
  setTimeout(() => {
    if (mine !== playing) return;
    keepLevel(mine, won, score); allGameSounds('stop'); closeWindow('gameoptions'); closeWindow('gamenotes'); closeWindow('game');
    endScreen(mine.game, { stage: mine.level && levelName(mine.game, mine.level - 1), high: mine.level && (played1()[mine.game[2]]?.[mine.level] ?? 0), won, score, lines: mine.lines, again: () => start(mine.game, mine.level), leave: () => { quitGame(); if (mine.level) openLevels(mine.game); }, shown: (m) => { mine.end = m; }, before: mine.xp, pay: mine.paid ? Math.max(0, payFor(mine, score) - mine.paid) : payFor(mine, score) });
  }, 900);
}

function endScreen(game, { stage = null, link = 'stage', high: own = null, won, score, lines = [], again, leave, shown = () => {}, pay = null, before = 0, rises = null, experience = null }) {
  const [id, title, , logo] = game, group = game.group ?? title, [coins, xp] = reward(id, score, pay, rises, experience), high = own ?? best()[id];
  const DATA = {
    'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }],
    'BaseClient.MiniGameData': [{ Id: id, Name: stage ?? title, GroupId: id, GroupName: group, GroupIcon: logo, 'Icon ID': logo, 'Members Only': 0 }],
    'BaseClient.MiniGameGroup': [{ MiniGameId: id, Name: stage ?? title, Icon: logo, LinkName: link, Unlocked: 1, Allowed: 1, 'Members Only': 0, StageNumber: 1, MinPlayers: 1, MaxPlayers: 1, 'High Score': high, 'Challenges Available': 0, IsMicro: 1, Completed: won ? 1 : 0 }],
    'BaseClient.MiniGameScore': [...lines.filter((l) => l['Score Type'] !== 4), { Name: 'Total', 'Icon ID': 0, 'Score Type': 4, 'Score Count': score, 'Score Max': 0, 'Score Points': score }],   // type 4 is the total
    'BaseClient.MiniGame.Reward': [{ Name: '', 'Num Coins': coins, Experience: xp + before, 'Num Entries': 0 }],
    'BaseClient.Profiles': profiles(),
    'BaseClient.GameTopScores': topScores(id),
  };
  const cell = (t, row, col) => { const x = DATA[t]?.[row]?.[col]; return x === undefined ? null : String(x); };
  openWindow('gameend', { file: 'MiniGameFlowEndScreen.swf', w: 830, h: 840, size: 'own', kind: 'game', on(kind, a, b, c) {
    if (kind === 'rows') return DATA[a]?.length ?? 0;
    if (kind === 'data') return cell(a, b, c);
    if (kind === 'find') return DATA[a]?.findIndex((r) => String(r[b]) === String(c)) ?? -1;
    if (kind === 'lua' && a === 'Ui.GetActiveProfileId') return String(rises ?? activeClass().id);
    if (kind === 'lua' && a === 'MiniGameFlow:StartGame') setTimeout(again);
    if (kind === 'lua' && a === 'MiniGameFlow:PreviousScreen') setTimeout(leave);
    return null;
  }, until: '_root.setGameId', ready(m) { shown(m); m.call('setGameId', id); m.call('setIsLoading', 0); m.call('setIsComplete', won ? 1 : 0); m.tell('BaseClient.GameTopScores'); } });
}

// ---- Republic Defender ---- its stages are chosen on the original galaxy map, which is part of MiniGameFlowStageSelect.swf
const cleared = () => { try { return JSON.parse(saves.cwaTdStages || '{}'); } catch { return {}; } };
const unlocked = (i) => i === 0 || STAGES[i - 1].short in cleared() || new URLSearchParams(location.search).has('allstages');
function defenderRows() {
  const first = STAGES.findIndex((s, i) => unlocked(i) && !(s.short in cleared())), next = first < 0 ? 0 : first, id = (i) => 1500 + i;
  return {
    'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }],
    'BaseClient.MiniGameGroup': STAGES.map((s, i) => ({ MiniGameId: id(i), LinkGroupId: id(i), Name: s.title, Description: s.text, Icon: s.tile, LinkName: 'stage', ShortName: s.short, Unlocked: unlocked(i) ? 1 : 0, Allowed: 1, 'Members Only': 0, ParentMiniGameId: i ? id(i - 1) : 0,
      BackgroundSwf: 'towerDefense', SelectedMiniGame: 0, StageNumber: i + 1, MinPlayers: 1, MaxPlayers: 1, StageProgression: 1, ShowStartScreenOnPlayNext: 1, 'MiniGame Type': 1, 'Help Swf': 'HowtoRepublicDefender', 'Start Sound ID': s.say[0], 'Leaderboard Position': 0,
      'High Score': cleared()[s.short] ?? 0, 'Challenges Completed': 0, 'Challenges Available': i ? 3 : 2, 'Overall Rating': 0, 'Stage Image': s.icon, 'Must Purchase Item ID': 0, PlayedCount: s.short in cleared() ? 1 : 0, New: i === next && !(s.short in cleared()) ? 1 : 0, Next: i === next ? 1 : 0, IsMicro: 0, Price: 0, DisplayOrder: i, Completed: s.short in cleared() ? 1 : 0 })),
  };
}
export function openStages() { event = 0; return openMap({ group: DEFENDER, name: 'REPUBLIC DEFENDER', icon: '119', back: 'towerDefense', rowsOf: defenderRows() }); }
// ---- a stage played for a tournament (tournament.js) ---- event: which one, 0 for none. It neither opens stages nor counts for the map.
let event = 0;
export async function startTournament(id, group, i) {
  const rowsOf = group === DEFENDER ? defenderRows() : (await missions(), fighterRows()), row = { ...rowsOf['BaseClient.MiniGameGroup'][i], LinkName: 'tournament', Unlocked: 1, 'High Score': bestOf(id), 'Challenges Available': 0, New: 0, Next: 0 };
  loadGameSounds();
  stageStart(0, { group, name: gameTitle(group).toUpperCase(), icon: group === DEFENDER ? '119' : '103', rowsOf: { ...rowsOf, 'BaseClient.MiniGameGroup': [row] }, play() { closeWindow('calendar'); event = id; remember(group); begin(group); (group === FIGHTER ? playMission : playStage)(i); } });
}
// Leaving a stage: back to its map, or to the calendar.
export function backTo(map) { if (!event) return map(); event = 0; openCalendar(); }
// The galaxy map with the nodes of one game: rowsOf holds its tables, name and icon its title, back its backdrop.
// turn(group): its buttons for the other maps of the game; lesson(): its tutorial button.
// play(i): instead of the game's own way to start; pick(i): a node that leads to another map; up: where the way back leads, if not out; more: rows of the challenges.
function openMap({ group, name, icon, back, rowsOf, play = null, pick = null, up = null, more = null, turn = null, lesson = null }) {
  if (isOpen('stages')) closeStages();
  document.body.classList.add('playing'); if (!isOpen('gameback')) openWindow('gameback', { file: 'MinigameFlashBackground.swf', w: 800, h: 600, size: 'cover', kind: 'back' });
  loadGameSounds();
  return openWindow('stages', { file: 'MiniGameFlowStageSelect.swf', w: 1024, h: 768, size: 'own', kind: 'game', closed: () => { closeWindow('gameback'); if (!document.body.classList.contains('td')) document.body.classList.remove('playing'); },
    on(kind, a, b, c) {
      const t = rowsOf[a];
      if (kind === 'rows') return t?.length ?? 0;
      if (kind === 'data') { const v = t?.[b]?.[c]; return v === undefined ? null : String(v); }
      if (kind === 'find') return t?.findIndex((r) => String(r[b]) === String(c)) ?? -1;
      if (kind === 'lua' && a === 'MiniGameFlow:GetCurrentMiniGameGroupId') return String(group);
      if (kind === 'lua' && a === 'MiniGameFlow:GetCurrentMiniGameGroupName') return name;
      if (kind === 'lua' && a === 'MiniGameFlow:GetCurrentMiniGameGroupIconId') return icon;
      if (kind === 'lua' && /onNodeRoll(Over|Out)$/.test(a)) setTimeout(() => movieOf('stages')?.call(a.split(':')[1], Number(b)));
      if (kind === 'lua' && a === 'MiniGameFlow:MiniGameGroupRowSelect') setTimeout(() => (pick ? pick(Number(b)) : stageStart(Number(b), { group, name, icon, rowsOf, play, more })));
      if (kind === 'lua' && a === 'MiniGameFlow:CreateMiniGameGroup' && turn) setTimeout(() => turn(Number(b)));
      if (kind === 'lua' && a === 'MiniGameStateManager:startCardAssaultTutorial' && lesson) setTimeout(lesson);
      if (kind === 'lua' && a === 'MiniGameFlow:PreviousScreen') setTimeout(up ?? closeStages);
      return null;
    },
    until: '_root.setBackgroundSwf', ready(m) { m.call('setBackgroundSwf', back); } });
}
function closeStages() { for (const w of ['challenges', 'stagestart', 'stages', 'gameback']) closeWindow(w); allGameSounds('stop'); document.body.classList.remove('playing'); }
// the game's own start screen for one stage
// special: one of its challenges, a row of its own
function stageStart(i, { group, name, icon, rowsOf, play, more = null }, special = null) {
  if (!Number(rowsOf['BaseClient.MiniGameGroup'][i]?.Unlocked)) return;
  const row = special ?? rowsOf['BaseClient.MiniGameGroup'][i], id = row.MiniGameId, all = { group, name, icon, rowsOf, play, more }, DATA = { ...rowsOf, ...(special && { 'BaseClient.MiniGameGroup': [special] }), 'BaseClient.MiniGameData': [{ Id: id, Name: row.Name, GroupId: group, GroupName: name, GroupIcon: Number(icon), 'Icon ID': row['Stage Image'], Description: row.Description, 'Members Only': 0 }] };
  openWindow('stagestart', { file: 'MiniGameFlowStartScreen.swf', w: 830, h: 840, size: 'own', kind: 'dialog', on(kind, a, b, c) {
    if (kind === 'rows') return DATA[a]?.length ?? 0;
    if (kind === 'data') { const v = DATA[a]?.[b]?.[c]; return v === undefined ? null : String(v); }
    if (kind === 'find') return DATA[a]?.findIndex((r) => String(r[b]) === String(c)) ?? -1;
    if (kind === 'lua' && /getBoostsEnabled|GetCurrentBoostCurrency/.test(a)) return '0';             // boosts were bought with real money
    if (kind === 'lua' && a === 'MiniGameFlow:StartGame') setTimeout(() => { closeStages(); if (play) return play(i, special); begin(group); (group === FIGHTER ? playMission : playStage)(i); });
    if (kind === 'lua' && a === 'MiniGameFlow:ShowChallengesScreen' && more) setTimeout(() => challenges(i, all));
    if (kind === 'lua' && a === 'MiniGameFlow:PreviousScreen') setTimeout(() => { closeWindow('stagestart'); if (special) challenges(i, all); });
    return null;
  }, until: '_root.setGameId', ready(m) { m.call('setGameId', id); m.call('setIsLoading', 0); } });
}
// The original list of a stage's challenges; one that is picked has the same start screen.
function challenges(i, all) {
  closeWindow('stagestart'); const stage = all.rowsOf['BaseClient.MiniGameGroup'][i], list = all.more(i), rows = [stage, ...list];
  const DATA = { ...all.rowsOf, 'BaseClient.MiniGameGroup': rows, 'BaseClient.MiniGameData': [{ Id: stage.MiniGameId, Name: stage.Name, GroupId: all.group, GroupName: all.name, GroupIcon: Number(all.icon), 'Icon ID': stage['Stage Image'], Description: stage.Description, 'Members Only': 0 }] };
  openWindow('challenges', { file: 'MiniGameFlowChallengesScreen.swf', w: 830, h: 840, size: 'own', kind: 'dialog', on(kind, a, b, c) {
    if (kind === 'rows') return DATA[a]?.length ?? 0;
    if (kind === 'data') { const v = DATA[a]?.[b]?.[c]; return v === undefined ? null : String(v); }
    if (kind === 'find') return DATA[a]?.findIndex((r) => String(r[b]) === String(c)) ?? -1;
    if (kind === 'lua' && a === 'MiniGameFlow:SetSelectedGameId') { const one = list.find((r) => r.MiniGameId === Number(b)); if (one) setTimeout(() => { closeWindow('challenges'); stageStart(i, all, one); }); }
    if (kind === 'lua' && a === 'MiniGameFlow:PreviousScreen') setTimeout(() => { closeWindow('challenges'); stageStart(i, all); });
    return null;
  }, until: '_root.setGameId', ready(m) { m.call('setGameId', stage.MiniGameId); m.call('setIsLoading', 0); } });
}
// The end of a stage: keeps the result, then the game's own end screen. again and leave: what its two buttons do.
export function finishStage(i, won, score, { again, leave }) {
  const s = STAGES[i], game = GAMES.find((g) => g[0] === DEFENDER);
  if (won && event) enterScore(event, score); else if (won) saves.cwaTdStages = JSON.stringify({ ...cleared(), [s.short]: Math.max(score, cleared()[s.short] ?? 0) });
  endScreen(Object.assign([game[0], s.title, null, game[3]], { group: game[1] }), { won, score, ...(event && { high: bestOf(event), link: 'tournament' }), again: () => { closeWindow('gameend'); again(); }, leave: () => { closeWindow('gameend'); leave(); } });
}

// ---- Starfighter ---- thirteen missions on the same galaxy map (src/sf/). What the start screen says and the names of the nodes come from tools/sf-missions.mjs.
let playMission = () => {}; export const whenMission = (f) => { playMission = f; };
const flown = () => { try { return JSON.parse(saves.cwaSfMissions || '{}'); } catch { return {}; } };
let MISSIONS = null;
const LINKS = { quell: 'excarga', ambush: 'quell', kamino: 'ambush', christophsis: 'mustafar', dorin: 'christophsis', feluciaground: 'dorin', austan: 'feluciaground', malevolence: 'austan', saleucami: 'feluciaspace', ortoplutonia: 'saleucami' };      // the lines drawn on the map
export async function missions() { MISSIONS ??= await (await fetch('./assets/sf/missions.json')).json(); await addSounds('./assets/audio-sf.json'); return MISSIONS; }
function fighterRows() {
  const all = new URLSearchParams(location.search).has('allstages'), open = (i) => all || i === 0 || MISSIONS[i - 1].id in flown(), first = MISSIONS.findIndex((s, i) => open(i) && !(s.id in flown())), next = first < 0 ? 0 : first, id = (i) => 1600 + i;
  return {
    'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }],
    'BaseClient.MiniGameGroup': MISSIONS.map((s, i) => { const seen = s.id in flown(), from = MISSIONS.findIndex((x) => x.id === LINKS[s.id]); return { MiniGameId: id(i), LinkGroupId: id(i), Name: s.title, Description: s.text, Icon: s.icon, LinkName: 'stage', ShortName: s.node, Unlocked: open(i) ? 1 : 0, Allowed: 1, 'Members Only': 0, ParentMiniGameId: from >= 0 ? id(from) : 0,
      BackgroundSwf: 'starFighter', SelectedMiniGame: 0, StageNumber: i + 1, MinPlayers: 1, MaxPlayers: 1, StageProgression: 1, ShowStartScreenOnPlayNext: 1, 'MiniGame Type': 1, 'Help Swf': 'HowtoStarfighter', 'Start Sound ID': s.narrator, 'Leaderboard Position': 0,
      'High Score': flown()[s.id] ?? 0, 'Challenges Completed': 0, 'Challenges Available': 0, 'Overall Rating': 0, 'Stage Image': s.icon, 'Must Purchase Item ID': 0, PlayedCount: seen ? 1 : 0, New: i === next && !seen ? 1 : 0, Next: i === next ? 1 : 0, IsMicro: 0, Price: 0, DisplayOrder: i, Completed: seen ? 1 : 0 }; }),
  };
}
export async function openMissions() { event = 0; await missions(); return openMap({ group: FIGHTER, name: 'STARFIGHTER', icon: '103', back: 'starFighter', rowsOf: fighterRows() }); }
// Credits: each mission's own rate as its recorded result screen shows it (score and credits); 600 is the most that was seen.
export function finishMission(i, won, score, { time, kills, streak, accuracy }, { again, leave }) {
  const s = MISSIONS?.[i] ?? { id: 'm' + i, title: 'Starfighter' }, game = GAMES.find((g) => g[0] === FIGHTER), rate = s.seen?.credits ? s.seen.credits / s.seen.score : 600 / 519100;
  if (won && event) enterScore(event, score); else if (won) saves.cwaSfMissions = JSON.stringify({ ...flown(), [s.id]: Math.max(score, flown()[s.id] ?? 0) });
  const row = (Name, type, n) => ({ Name, 'Icon ID': 0, 'Score Type': type, 'Score Count': n, 'Score Max': 0, 'Score Points': n });
  endScreen(Object.assign([game[0], s.title, null, 103], { group: 'STARFIGHTER' }), { won, score, ...(event && { high: bestOf(event), link: 'tournament' }), pay: won ? Math.min(600, Math.round(score * rate)) : 0, lines: [row('Total Time', 2, Math.round(time)), row('Kills', 0, kills), row('Longest Kill Streak', 0, streak), row('Accuracy', 0, Math.round(accuracy * 100))],
    again: () => { closeWindow('gameend'); again(); }, leave: () => { closeWindow('gameend'); leave(); } });
}

// ---- Lightsaber Duel ---- a map with two nodes, the campaign against sixteen masters and the matches between players (src/duel/). Stages, texts and pictures: tools/build-duel.mjs.
let playDuel = () => {}; export const whenDuelStage = (f) => { playDuel = f; };
let DUELS = null, side = 'sp';                            // which of the two maps he was on
const duelled = () => { try { return JSON.parse(saves.cwaDuels || '{}'); } catch { return {}; } };        // { stage or stage:challenge: best score }
const duelRow = (o) => ({ LinkName: 'stage', Unlocked: 1, Allowed: 1, 'Members Only': 0, ParentMiniGameId: 0, BackgroundSwf: 'lsDuel', SelectedMiniGame: 0, StageNumber: 1, MinPlayers: 1, MaxPlayers: 1, StageProgression: 1, ShowStartScreenOnPlayNext: 1, 'MiniGame Type': 1, 'Help Swf': 'HowtoDueling', 'Start Sound ID': 0,
  'Leaderboard Position': 0, 'High Score': 0, 'Challenges Completed': 0, 'Challenges Available': 0, 'Overall Rating': 0, 'Must Purchase Item ID': 0, PlayedCount: 0, New: 0, Next: 0, IsMicro: 0, Price: 0, DisplayOrder: 0, Completed: 0, ...o, LinkGroupId: o.MiniGameId });
const duelMap = (back, list, more) => openMap({ group: DUEL, name: 'LIGHTSABER DUEL', icon: '368', back, rowsOf: { 'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }], 'BaseClient.MiniGameGroup': list.map((r, i) => duelRow({ DisplayOrder: i, StageNumber: i + 1, BackgroundSwf: back, ...r })) }, ...more });
async function duelData() { DUELS ??= await (await fetch('./assets/duel/duel.json')).json(); await addSounds('./assets/audio-duel.json'); return DUELS; }
export async function openDuels() {
  event = 0; await duelData();
  return duelMap('lsDuelPortal', [['sp', 31001, 'CAMPAIGN', 1409], ['mp', 31002, 'MULTIPLAYER', 1410]].map(([ShortName, MiniGameId, Name, pic]) => ({ ShortName, MiniGameId, Name, Description: '', Icon: pic, 'Stage Image': pic, LinkName: 'group' })), { pick: (i) => openDuelStages(i ? 'mp' : 'sp') });
}
export async function openDuelStages(which = side) {
  side = which; event = 0; const { stages, challenges: kinds } = await duelData(), seen = duelled(), online = which === 'mp', list = stages.filter((s) => !!s.online === online), first = list.findIndex((s) => !(s.short in seen)), key = (s, c) => `${s.short}:${c.kind}`;
  const more = (i) => { const s = list[i]; return kinds.map((c, k) => duelRow({ MiniGameId: s.id * 10 + k, Name: c.name, Description: c.text, Icon: s.tile, 'Stage Image': s.icon, ShortName: '', LinkName: 'challenge', ParentMiniGameId: s.id, 'Start Sound ID': c.say, 'High Score': seen[key(s, c)] ?? 0, Completed: key(s, c) in seen ? 1 : 0, kind: c.kind })); };
  return duelMap(online ? 'RepublicGunship' : 'lsDuel', list.map((s, i) => ({ MiniGameId: s.id, Name: s.title, Description: s.text, Icon: s.tile, 'Stage Image': s.icon, ShortName: s.short, 'Start Sound ID': s.say, 'High Score': seen[s.short] ?? 0, Completed: s.short in seen ? 1 : 0, PlayedCount: s.short in seen ? 1 : 0, New: !online && i === first ? 1 : 0, Next: i === Math.max(0, first) ? 1 : 0,
    ...(!online && { 'Challenges Available': kinds.length, 'Challenges Completed': kinds.filter((c) => key(s, c) in seen).length }) })), { up: openDuels, ...(!online && { more }), play: (i, special) => { remember(DUEL); begin(DUEL); playDuel(list[i], special?.kind ?? null); } });
}
// What a score pays is each stage's own rate, won or lost, as in Oxide.
export function finishDuel(stage, challenge, r, { again, leave }) {
  const key = challenge ? `${stage.short}:${challenge}` : stage.short, title = challenge ? `${stage.title} - ${DUELS.challenges.find((c) => c.kind === challenge).name}` : stage.title, game = GAMES.find((g) => g[0] === DUEL);
  if (r.won) saves.cwaDuels = JSON.stringify({ ...duelled(), [key]: Math.max(r.score, duelled()[key] ?? 0) });
  const row = (name, n, type = 0) => ({ Name: label(name), 'Icon ID': 0, 'Score Type': type, 'Score Count': n, 'Score Max': 0, 'Score Points': n });
  endScreen(Object.assign([DUEL, title, null, 368], { group: 'LIGHTSABER DUEL' }), { won: r.won, score: r.score, high: duelled()[key] ?? 0, link: challenge ? 'challenge' : 'stage', pay: Math.round(r.score / stage.rate),
    lines: [row('ld_TimeMod', r.seconds, 2), ...(r.quick ? [row('ld_timeBonus', r.quick)] : []), row('ld_accuracy', r.share), ...(r.sure ? [row('ld_accuracyBonus', r.sure)] : []), row('ld_longestWinStreak', r.longest), ...(r.longest ? [row('ld_streakBonus', r.longest * 100)] : [])],
    again: () => { closeWindow('gameend'); again(); }, leave: () => { closeWindow('gameend'); leave(); } });
}

// ---- Speeder Bike Racing ---- six tracks, each with two challenges (src/sr/). Names, texts and pictures: tools/build-sr.mjs; score, pay and who has won: src/sr/race.js.
let playRace = () => {}; export const whenRace = (f) => { playRace = f; };
let RACES = null; const raced = () => { try { return JSON.parse(saves.cwaRaces || '{}'); } catch { return {}; } };        // { stage or stage:challenge: best score }
export async function openRaces() {
  event = 0; RACES ??= await (await fetch('./assets/sr/race.json')).json(); await addSounds('./assets/audio-sr.json'); const { stages, challenges: kinds } = RACES, seen = raced(), first = stages.findIndex((s) => !(s.short in seen)), key = (s, c) => `${s.short}:${c.kind}`, row = (o) => duelRow({ BackgroundSwf: 'speeders', 'Help Swf': 'HowtoSpeederbike', ...o });
  const more = (i) => { const s = stages[i]; return kinds.map((c, k) => row({ MiniGameId: 32000 + i * 10 + k, Name: c.name, Description: c.text, Icon: s.tile, 'Stage Image': s.icon, ShortName: '', LinkName: 'challenge', ParentMiniGameId: 31500 + i, 'Start Sound ID': c.say, 'High Score': seen[key(s, c)] ?? 0, Completed: key(s, c) in seen ? 1 : 0, kind: c.kind })); };
  return openMap({ group: RACE, name: RACES.title.toUpperCase(), icon: '370', back: 'speeders', more, play: (i, special) => { remember(RACE); begin(RACE); playRace(stages[i], special?.kind ?? null); },
    rowsOf: { 'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }], 'BaseClient.MiniGameGroup': stages.map((s, i) => row({ MiniGameId: 31500 + i, DisplayOrder: i, StageNumber: i + 1, Name: s.title, Description: s.text, Icon: s.tile, 'Stage Image': s.icon, ShortName: s.short, 'Start Sound ID': s.say, 'High Score': seen[s.short] ?? 0, Completed: s.short in seen ? 1 : 0, PlayedCount: s.short in seen ? 1 : 0,
      New: s.short in seen ? 0 : 1, Next: i === Math.max(0, first) ? 1 : 0, 'Challenges Available': kinds.length, 'Challenges Completed': kinds.filter((c) => key(s, c) in seen).length })) } });
}
export function finishRace(stage, challenge, r, { again, leave }) {
  const key = challenge ? `${stage.short}:${challenge}` : stage.short, title = challenge ? `${stage.title} - ${RACES.challenges.find((c) => c.kind === challenge).name}` : stage.title, high = raced()[key] ?? 0; if (r.won) saves.cwaRaces = JSON.stringify({ ...raced(), [key]: Math.max(r.score, high) });
  endScreen(Object.assign([RACE, title, null, 370], { group: RACES.title.toUpperCase() }), { won: r.won, score: r.score, high: Math.max(high, r.won ? r.score : 0), link: challenge ? 'challenge' : 'stage', pay: r.pay, experience: r.won ? 25 : 0, lines: [], again: () => { closeWindow('gameend'); again(); }, leave: () => { closeWindow('gameend'); leave(); } });
}

// ---- Card Assault ---- a map with two nodes, the campaign of two series and the deck building (src/cards/). Cards, stages and pictures: tools/build-cards.mjs.
// Ours: what a match pays and its score, as only the server knew; the matches between players, which the second node also led to, are not here.
let playCards = () => {}, series = 0; export const whenCardStage = (f) => { playCards = f; };
const cardMap = (back, group, list, more) => openMap({ group, name: 'CARD ASSAULT', icon: '5941', back, rowsOf: { 'BaseClient.PlayerInfo': [{ Name: NAME, IsMember: 1, Guid: 1 }], 'BaseClient.MiniGameGroup': list.map((r, i) => duelRow({ DisplayOrder: i, StageNumber: i + 1, 'Help Swf': '', ...r, BackgroundSwf: back })) }, ...more });
async function cardData() { const [T] = await Promise.all([cardTable(), addSounds('./assets/audio-cards.json')]); return T; }
// The card button of the bar. false: the cards are missing
export function cardButton() { if (!GAMES.some((g) => g[0] === CARDS)) return false; launchGroup(CARDS); return true; }
export async function openCards() {
  event = 0; const { portal } = await cardData();
  return cardMap('CardAssaultPortal', CARDS, [['sp', 32001, portal.campaign], ['mp', 32002, portal.decks]].map(([ShortName, MiniGameId, [Name, pic]]) => ({ ShortName, MiniGameId, Name, Description: '', Icon: pic, 'Stage Image': pic, LinkName: 'group' })), { pick: (i) => (i ? openBox() : openCardStages()) });
}
export async function openCardStages(which = series) {
  series = which; event = 0; const T = await cardData(), { stages, back, group } = T.series[which], won = wonStages(), all = new URLSearchParams(location.search).has('allstages'), next = Math.max(0, stages.findIndex((s) => !(s.short in won))), id = (i) => 32100 + which * 100 + i;
  return cardMap(back, group, stages.map((s, i) => ({ MiniGameId: id(i), Name: s.title, Description: s.text, Icon: s.icon, 'Stage Image': s.icon, ShortName: s.node.slice(5), ParentMiniGameId: i ? id(i - 1) : 0, Unlocked: all || i === 0 || stages[i - 1].short in won ? 1 : 0, 'High Score': won[s.short] ?? 0, Completed: s.short in won ? 1 : 0, PlayedCount: s.short in won ? 1 : 0, New: i === next && !(s.short in won) ? 1 : 0, Next: i === next ? 1 : 0 })),
    { up: openCards, turn: (g) => { const k = T.series.findIndex((x) => x.group === g); if (k >= 0 && k !== which) openCardStages(k); }, lesson: () => { closeStages(); playCards({ short: 'lesson', foe: 'rex', start: [], lesson: true }); }, play: (i) => { remember(CARDS); begin(CARDS); playCards(stages[i]); } });
}
export async function finishCards(stage, r, { again, leave }) {
  const T = await cardData(), score = r.won ? 1000 + 100 * r.margin + 20 * Math.max(0, r.best) : 25 * r.mine, first = r.won && winStage(T, stage, score), game = GAMES.find((g) => g[0] === CARDS), row = (Name, n) => ({ Name, 'Icon ID': 0, 'Score Type': 0, 'Score Count': n, 'Score Max': 0, 'Score Points': n });
  const was = gradeOf(rankOf(classOf(SCOUNDREL))); endScreen(Object.assign([CARDS, stage.title, null, 5941], { group: 'CARD ASSAULT' }), { won: r.won, score, high: Math.max(wonStages()[stage.short] ?? 0, r.won ? score : 0), pay: Math.round(score / 10), rises: SCOUNDREL,
    lines: [...['turns', 'margin', 'played', 'heroes', 'best'].map((k) => row(T.ends[k], Math.max(0, r[k]))), ...(first ? [row(`New cards: ${T.cards[stage.prize].name}`, first)] : [])],
    again: () => { closeWindow('gameend'); again(); }, leave: () => { closeWindow('gameend'); leave(); } });
  for (let g = was + 1; g <= gradeOf(rankOf(classOf(SCOUNDREL))); g++) if (T.bonus[g - 2]) notify(`Bonus cards: ${T.cards[T.bonus[g - 2]].name} x3`);
}
