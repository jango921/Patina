// Tournaments and the Event Calendar: the game's own activityCalendar.swf, with what its server used to send.
// From the files: the window, its tables and calls; two events on every day and the "daily" shelf of the portal (activity_cat_events_daily_256x98.dds); the four
//   medals and the trophy boxes, which stand together in the picture tables (image sets 2340 to 2342 and 2353 to 2356); the TOURNAMENT! sign of the start screen.
// From the wiki (cwa.fandom.com: Event Calendar, Title, the three Trophy Box pages, Republic Credit): a fixed stage, new ones every day, the 100 best win; bronze, silver, gold and
//   platinum, where each medal also holds what the one below does; silver adds Plo Koon's starfighter (Starfighter) or furniture, gold the trophy box, platinum the title; the titles' names.
//   One player there tells of 30,000 to 50,000 credits for the first three places.
// Ours, because only the server had it: which stage comes on which day, which ranks get which medal, the credits below that, that only a completed stage counts, all words.
// This window has no button that opens its page of rules (it holds only "Lorem ipsum"), so there is none here.
// Missing: Attack Cruiser tournaments (that game is not here), Boost Points, which furniture silver gave. The board holds real results only: those of this browser.
import { saves } from './saves.js';
import { NAME } from './me.js';
import { anyOpen, closeWindow, movieOf, openWindow } from './windows.js';
import { STAGES } from './td/stage.js';
import { missions, startTournament } from './games.js';
import { earn, give, itemRows, readStock } from './store.js';
import { label, setText } from './text.js';
import { classTitles } from './classes.js';
import { titleText } from './ranks.js';

const DAY = 864e5, PLAYER = '1', PLO_KOON = 687;           // the ship in the shops: Jedi Starfighter Plo Koon Blue
// id of a tournament: days since 1970 in the player's own time, times two, plus which of the day's two it is
const KINDS = [                                           // group: the number of the game in games.js
  { group: 15, game: 'Republic Defender', icon: 119, box: 2355, title: 1, silver: null, stage: (day) => (day * 7) % STAGES.length, name: (i) => STAGES[i].title, picture: (i) => STAGES[i].icon },
  { group: 20, game: 'Starfighter', icon: 103, box: 2356, title: 2, silver: PLO_KOON, stage: (day) => (day * 5) % list.length, name: (i) => list[i].title, picture: (i) => list[i].icon },
];
let list = [];                                            // the Starfighter missions
// Best first: ranks, credits, picture (an image set)
const PLATINUM = { name: 'Platinum', icon: 2353, title: true, box: true, silver: true }, GOLD = { name: 'Gold', icon: 2342, box: true, silver: true };
const MEDALS = [                                          // six lines: the window has room for six and writes "undefined" into those that stay empty
  { ...PLATINUM, from: 1, to: 1, credits: 50000 }, { ...GOLD, from: 2, to: 2, credits: 40000 }, { ...GOLD, from: 3, to: 3, credits: 30000 }, { ...GOLD, from: 4, to: 10, credits: 20000 },
  { name: 'Silver', from: 11, to: 50, credits: 10000, icon: 2341, silver: true }, { name: 'Bronze', from: 51, to: 100, credits: 5000, icon: 2340 },
];
const TITLES = [null, 'Field Marshal', 'Red Leader'];         // won here; the numbers after them are those of the battle classes (ranks.js)
export const titleOf = (id) => TITLES[id] ?? (titleText(id) ? label(titleText(id)) : '');

const today = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
const midnight = (day) => { const d = new Date(day * DAY); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime(); };      // when that day begins here
const dateOf = (day, o = { month: 'long', day: 'numeric', year: 'numeric' }) => new Date(day * DAY).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const dayOf = (id) => Math.floor(id / 2), kindOf = (id) => KINDS[id % 2], stageOf = (id) => kindOf(id).stage(dayOf(id));
const untilStart = (id) => Math.ceil((midnight(dayOf(id)) - Date.now()) / 1000), untilEnd = (id) => Math.ceil((midnight(dayOf(id) + 1) - Date.now()) / 1000);
const running = (id) => untilStart(id) <= 0 && untilEnd(id) > 0;

// ---- what is kept ---- { id: { score, paid } }
const read = (key) => { try { return JSON.parse(saves[key] || '{}'); } catch { return {}; } };
const entries = () => read('cwaTournaments');
const keep = (all) => { saves.cwaTournaments = JSON.stringify(all); };
export const bestOf = (id) => entries()[id]?.score ?? 0;
// The board, best first. The one place that says who took part.
function board(id) {
  const e = entries()[id]; if (!e) return [];
  return [{ guid: PLAYER, name: NAME, score: e.score }].sort((a, b) => b.score - a.score).slice(0, 100).map((x, i) => ({ 'Player Guid': x.guid, 'Player Name': x.name, Score: x.score.toLocaleString('en-US'), Rank: i + 1 }));
}
const medalFor = (rank) => MEDALS.find((m) => rank >= m.from && rank <= m.to);
// A stage that was completed in a tournament. A run that ends after midnight comes too late.
export function enterScore(id, score) {
  if (!running(id)) return false;
  const all = entries(); all[id] = { ...all[id], score: Math.max(score, all[id]?.score ?? 0) }; keep(all); return true;
}

// ---- titles ---- chosen under SELECT YOUR TITLE in the character window (wiki: JediGeneralTitle.png)
const titles = () => ({ owned: [], on: 0, ...read('cwaTitles') });
let onTitle = () => {}; export const whenTitle = (f) => { onTitle = f; f(titleName()); };
const owned = () => [...titles().owned, ...classTitles()];
export const titleName = () => titleOf(titles().on);
export function chooseTitle(id) { const t = titles(); t.on = owned().includes(id) ? id : 0; saves.cwaTitles = JSON.stringify(t); onTitle(titleName()); }
export const titleRows = () => { const t = titles(); return [0, ...owned()].map((id) => ({ 'Title Id': id, 'Title Type': 0, String: titleOf(id) || 'No Title', 'Is Selected': +(t.on === id), 'Preview Name': `${titleOf(id)} ${NAME}`.trim() })); };

// ---- prizes ---- handed out when the day is over
const contents = (m, k) => [`${m.credits.toLocaleString('en-US')} credits`, m.silver && k.silver && "Plo Koon's Jedi Starfighter", m.box && `${k.game} Trophy Box`, m.title && `the title "${TITLES[k.title]}"`].filter(Boolean);
let say = null, profile = () => {}; export const tournamentHooks = (h) => { say = h.say; profile = h.profile; };
export async function settle() {
  if (!say) return;                                       // nobody could be told yet
  const due = Object.entries(entries()).filter(([id, e]) => !e.paid && untilEnd(Number(id)) <= 0); if (!due.length) return;
  await readStock();
  const lines = [];
  for (const [key] of due) {
    const id = Number(key), all = entries(); if (!all[id] || all[id].paid) continue;           // another tab was faster
    const k = kindOf(id), rank = board(id).findIndex((x) => x['Player Guid'] === PLAYER) + 1, m = medalFor(rank);
    all[id].paid = 1; keep(all); if (!m) continue;
    earn(m.credits); if (m.silver && k.silver) give(k.silver, true); if (m.box) give(k.box);
    if (m.title) { const t = titles(); if (!t.owned.includes(k.title)) saves.cwaTitles = JSON.stringify({ ...t, owned: [...t.owned, k.title] }); }
    lines.push(`${k.game} tournament, ${dateOf(dayOf(id), { month: 'long', day: 'numeric' })}: rank ${rank}, ${m.name} medal! You receive ${contents(m, k).join(', ')}.`);
  }
  if (lines.length) say(lines.slice(-2).join('\n\n') + (lines.length > 2 ? `\n\nAnd ${lines.length - 2} more.` : ''));
}
setInterval(() => { if (!anyOpen()) settle(); }, 30000);

// ---- the window ----
const PRIZE = 1;                                          // item numbers of the prize packs in this window: 1 to 6
export async function openCalendar() {
  list = await missions(); await readStock(); settle();
  let month = 0, id = 0, day = 0, movie = null;
  const now = new Date(), first = () => Math.floor(Date.UTC(now.getFullYear(), now.getMonth() + month, 1) / DAY), here = '_root.mcMainManager';
  const TABLES = {
    'BaseClient.PlayerInfo': () => [{ Name: NAME, IsMember: 1, Guid: PLAYER }],
    'BaseClient.TournamentList': () => [0, 1].map((k) => ({ TournamentId: today() * 2 + k })),
    'BaseClient.Tournament': () => (id ? [{ TournamentId: id, IconId: kindOf(id).picture(stageOf(id)), MembersOnly: 0, Name: kindOf(id).name(stageOf(id)), Description: `${kindOf(id).game}: get the highest score!` }] : []),
    'Activities.Scheduled': () => (id ? [{ Id: id, SecondsUntilStart: Math.max(0, untilStart(id)), SecondsUntilEnd: Math.max(0, untilEnd(id)) }] : []),
    'BaseClient.Tournament.Rewards': () => (id ? MEDALS.map((m, i) => ({ ItemId: PRIZE + i, StartRank: m.from, EndRank: m.to, CoinDisplay: m.credits.toLocaleString('en-US'), TitleDisplay: m.title ? TITLES[kindOf(id).title] : '' })) : []),
    'BaseClient.Tournament.Scores': () => { const all = id ? board(id) : [], me = all.find((x) => x['Player Guid'] === PLAYER); return me ? [me, ...all] : all; },      // the player's own line comes first, once more
    'BaseClient.AllItemDefinitions': () => MEDALS.map((m, i) => ({ ...itemRows([PLO_KOON])[0], 'Item Definition Id': PRIZE + i, 'Icon ID': m.icon, Name: `${m.name} Prize Pack`, Description: id ? contents(m, kindOf(id)).join(', ') : '' })),
  };
  const fillMonth = () => {
    const from = first(), before = new Date(from * DAY).getUTCDay(), length = new Date(Date.UTC(now.getFullYear(), now.getMonth() + month + 1, 0)).getUTCDate(), at = today() - from + before + 1;
    movie.call('setTitle', dateOf(from, { month: 'long', year: 'numeric' }));
    movie.call('setCurrentDay', at > before && at <= before + length ? at : -1);
    for (let cell = 1; cell <= 42; cell++) {
      const d = from + cell - 1 - before, there = cell > before && cell <= before + length;
      const name = (k) => `${KINDS[k].game}: ${KINDS[k].name(KINDS[k].stage(d))}`;
      movie.call('setDay', cell, ...(there ? [KINDS[0].icon, KINDS[1].icon, 0, String(d - from + 1), 'G' + d, name(0), name(1), '', d * 2] : [0, 0, 0, '0', 'G-1', '', '', '', 0]));
    }
    movie.call('setStartAndEndOfMonth', before, length);
  };
  const fillDay = () => {
    movie.call('setDayTitle', dateOf(day));
    for (const t of [day * 2, day * 2 + 1]) {
      const k = kindOf(t), future = untilStart(t) > 0;
      movie.call('addMainItem', t, k.picture(stageOf(t)), k.game, k.name(stageOf(t)), t, future ? 0 : 1, future ? untilStart(t) : Math.max(0, untilEnd(t)), '', 1);
    }
    movie.call('addMainItemDone');
  };
  const later = (f) => { setTimeout(() => { if (movie && !movie.closed) f(); }); return null; };
  const LUA = {
    'Ui.GetPlayerGuid': () => PLAYER, 'ActivityCalendar:hide': () => later(() => closeWindow('calendar')),
    'Tournament.RequestTournamentInformation': (t) => { id = Number(t); return later(() => { for (const x of ['BaseClient.AllItemDefinitions', 'BaseClient.Tournament.Rewards', 'BaseClient.Tournament']) movie.news(x); }); },
    'ActivityCalendar:onShowLobby': () => later(() => movie.call('maximize')),               // it asks for the scores then
    'ActivityCalendar:showLeaderProfile': () => later(() => profile()),
    'Tournament.RequestTournamentScores': () => later(() => movie.news('BaseClient.Tournament.Scores')),
    'ActivityCalendar:PlayActivity': (t) => later(() => { const x = Number(t); if (running(x)) startTournament(x, kindOf(x).group, stageOf(x)); }),
  };
  const events = (text) => {
    const [, what, arg] = /^(\w+)\((.*)\)$/.exec(text) ?? [];
    if (what === 'GetCategoryData') later(() => { day = Number(arg.replace(/\D/g, '')); fillDay(); });
    if (what === 'ResendCategoryData' && day) later(() => { movie.call('removeMainItems'); fillDay(); });
    if (what === 'NextMonth' || what === 'PreviousMonth') later(() => { month += what === 'NextMonth' ? 1 : -1; fillMonth(); });
  };
  return openWindow('calendar', { file: 'activityCalendar.swf', w: 800, h: 600, size: 'own', dim: true, until: '_root.setStartAndEndOfMonth', command: (name, text) => events(String(text)),
    on(kind, a, b, c) {
      if (kind === 'event') { events(`${a}(${b ?? ''})`); return null; }
      if (kind === 'lua') return LUA[a]?.(b, c) ?? null;
      const t = TABLES[a]?.() ?? [];
      return kind === 'rows' ? t.length : kind === 'data' ? (t[b]?.[c] === undefined ? null : String(t[b][c])) : kind === 'find' ? t.findIndex((r) => String(r[b]) === String(c)) : null;
    },
    async ready(m) {
      movie = m; await m.until(here + '.mcRules.initialized');
      // It measures itself together with the screen-wide sheet that keeps clicks off the rest, and so ends up in the corner; the sheet itself lies as for a window of 800 x 600 in the middle.
      const middle = () => { const b = m.movie?.canvas, k = m.movie?.shrink; if (!b || m.closed) return; m.set('_root.mcMainManager', '_x', Math.round((b.clientWidth / k - 800) / 2)); m.set('_root.mcMainManager', '_y', Math.round((b.clientHeight / k - 600) / 2)); };
      middle(); const again = () => (m.closed ? removeEventListener('resize', again) : setTimeout(middle, 60)); addEventListener('resize', again);
      for (let i = 0; i < 7; i++) m.call('setDayOfWeek', i + 1, dateOf(3 + i, { weekday: 'long' }));       // 4 January 1970 was a Sunday
      fillMonth();
    } });
}
