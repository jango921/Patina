// Battle classes: which one the player has chosen, how far each has come, and the original window about them (ProfessionWindow.swf; ProfessionWindow in client_original/decoded/ScriptsBase.lua).
// Names, ranks, what they need and what they give: ranks.js.
// As in the original: everybody is a Trooper and every member a Jedi (here all are members); only the chosen class gains experience; the specialty classes grow by themselves.
// Ours, because only the server had it: a game gives as much experience as credits; the price of the other classes, once paid with real money, is credits;
//   a new grade shows the large message, a rank in between the small one.
// The Scoundrel rises by the campaign games of Card Assault (texts 53998 and 54013) and gets its bonus cards (src/cards/box.js).
// Missing: the Technician stays at the first rank, as the workstations are not here; emotes, flourishes and mind tricks of the classes, as nobody wrote down what gave them.
import { saves } from './saves.js';
import { anyOpen, closeWindow, openWindow, runMovie } from './windows.js';
import { give, pay, itemRows, readStock } from './store.js';
import { loadChoices } from './looks.js';
import { label } from './text.js';
import { say, sayError } from './messages.js';
import { BATTLE, CLASSES, EXILE, JEDI, MERCENARY, NEEDED, SCOUNDREL, SITH, SPECIALTY, TOP, TROOPER, classOf, gearAt, gradeOf, opensGrade, rankAt, titleNumber } from './ranks.js';

const PRICE = { [SITH]: 750, [MERCENARY]: 750, [EXILE]: 750 };
const read = () => { let s; try { s = JSON.parse(saves.cwaClasses || '{}'); } catch { s = {}; } return { active: TROOPER, xp: {}, open: [], seen: {}, ...s }; };
const keep = (s) => { saves.cwaClasses = JSON.stringify(s); };
export const activeClass = () => classOf(read().active) ?? classOf(TROOPER);
const allowed = (c) => !PRICE[c.id] || read().open.includes(c.id);
const xpOf = (c) => read().xp[c.id] ?? 0;
export const rankOf = (c) => rankAt(xpOf(c));
const percent = (c) => { const xp = xpOf(c), r = rankAt(xp); return r >= TOP ? 100 : Math.floor((xp - NEEDED[r - 1]) / (NEEDED[r] - NEEDED[r - 1]) * 100); };
const nextGear = (c) => { for (let r = rankOf(c) + 1; r <= TOP; r++) if (gearAt(c, r)) return r; return 0; };
// The titles his ranks have brought him.
export const classTitles = () => CLASSES.filter((c) => c.titles.length && allowed(c)).flatMap((c) => Array.from({ length: gradeOf(rankOf(c)) }, (_, i) => titleNumber(c, i + 1)));
// How the windows read the classes (BaseClient.Profiles)
export const profiles = () => CLASSES.map((c) => ({ Id: c.id, Name: label(c.name), Description: '', Type: c.type, Rank: rankOf(c), Icon: c.icon, StarsEarned: xpOf(c), RankPercent: percent(c), RankNameId: c.ranks[rankOf(c) - 1], Allowed: +allowed(c), MembersOnly: 0 }));
const choices = () => CLASSES.filter((c) => c.type === BATTLE && allowed(c));

const told = []; export const onClass = (f) => { told.push(f); };
let flashing = false;
const changed = () => { for (const f of told) f(); };
// What the player panel is told: [name of its function, value]
export function panel() {
  const c = activeClass(), r = rankOf(c);
  return [['updateBattleClassData_countRanks', TOP], ['updateBattleClassData_rankName', label(c.ranks[r - 1])], ['updateBattleClassData_name', label(c.name)], ['updateBattleClassData_rank', r], ['updateBattleClassData_icon', c.icon],
    ['updateBattleClassData_progress', percent(c)], ['updateBattleClassData_allowedCount', choices().length], ['updateBattleClassData_starsEarned', xpOf(c)], ['BattleRankUpFlashing', +flashing]];
}

// ---- choosing ----
let ask = () => {}, act = () => {}, cards = () => {};
export function classHooks(h) { ({ ask, act, cards } = h); }
export function chooseClass(id) {
  const c = classOf(id), s = read(); if (!c || c.type !== BATTLE || !allowed(c) || c.id === activeClass().id) return;
  const first = !s.seen[c.id]; waiting = waiting.filter((f) => !f.start); stopStart?.();           // only the class he is now in is announced
  keep({ ...s, active: c.id, seen: { ...s.seen, [c.id]: 1 } });
  act('ClassChange'); changed(); if (first) started(c);
}
export function nextClass() { const l = choices(), i = l.findIndex((c) => c.id === activeClass().id); chooseClass(l[(i + 1) % l.length].id); }
function unlock(c) {
  const price = PRICE[c.id];
  ask(`Unlock the ${label(c.name)} battle class for ${price} credits?`, { no() {}, yes() {
    if (allowed(c)) return; if (!pay(price)) return sayError(label(16821));
    const s = read(); keep({ ...s, open: [...s.open, c.id] }); chooseClass(c.id);
  } });
}

// ---- messages ---- one after the other, and only while nothing else is open
let waiting = [], busy = false, stopStart = null;
async function tellNext() {
  if (busy || !waiting.length || anyOpen() || document.body.classList.contains('playing')) return;
  busy = true; try { await waiting.shift()(); } catch (e) { console.warn('no message', e); } busy = false;
}
setInterval(tellNext, 500);
// One of the original messages that is a movie of its own and says when it is over.
async function movie(file, calls, start) {
  const box = document.createElement('div'); box.className = 'classMessage'; document.body.append(box);
  let over; const end = new Promise((ok) => { over = ok; }), late = setTimeout(() => over(), 12000); if (start) stopStart = () => over();
  const m = await runMovie(box, file, { on(kind, a) { if (kind === 'lua' && /^NotificationHandler:Hide/.test(a)) over(); return null; } }).catch((e) => { console.warn(e); return null; });
  if (m && await m.until('_root.' + calls[0][0])) { for (const [name, value] of calls) m.call(name, value); await end; }
  clearTimeout(late); if (start) stopStart = null; m?.remove(); box.remove();
}
const started = (c) => waiting.push(Object.assign(() => (c.started ? movie(c.started, [['setBattleClassName', label(c.name)]], true) : movie('ProfileDingStarted.swf', [['setBattleClassIconId', c.icon], ['setBattleClassName', label(c.name)], ['setBattleClassTitleText', label(52773)]], true)), { start: true }));
const rankUp = (c, rank) => waiting.push(() => movie(opensGrade(rank) ? 'BCDing.swf' : 'BCMiniDing.swf', [['setBattleClassRankName', label(c.ranks[rank - 1])], ['setBattleClassName', label(c.name)]]));
// The game's short introductions, each once (FirstTimeEvents.txt).
const PAGES = { basics: 'BattleClassBasics.swf', jedi: 'BattleClassJedi.swf', rankUp: 'BattleClassRankUp.swf' };
function introduce(key) {
  if (read().seen[key]) return;
  waiting.push(() => { const s = read(); if (s.seen[key]) return; keep({ ...s, seen: { ...s.seen, [key]: 1 } }); return new Promise((ok) => { help(PAGES[key], ok); }); });
}
export function welcome() { introduce('basics'); introduce('jedi'); const s = read(); if (!s.seen[TROOPER]) keep({ ...s, seen: { ...s.seen, [TROOPER]: 1 } }); }
const help = (file, closed) => openWindow('classhelp', { file: 'SmallSwfLoader.swf', w: 800, h: 600, size: 'own', kind: 'dialog', until: '_root.loadSwf', closed,
  on(kind, a) { if (['hide', 'hideComplete', 'onPanelHidden', 'closeWindow'].includes(a) || /^SmallSwfLoader:hide/.test(a)) setTimeout(() => closeWindow('classhelp')); return null; }, ready(m) { m.call('loadSwf', file); m.set('_root.instance1.mcSwfContainer', '_visible', true); } });      // in the original's player, loading a page into it made it visible

// ---- experience ---- Only the chosen class gets it, or the specialty class a game is for. Returns how much.
export function gain(n, id = null) {
  n = Math.max(0, Math.round(n)); const c = classOf(id) ?? activeClass(), s = read(), had = s.xp[c.id] ?? 0, now = Math.min(NEEDED[TOP - 1], had + n), from = rankAt(had), to = rankAt(now);
  if (now === had) return 0;
  keep({ ...s, xp: { ...s.xp, [c.id]: now } });
  if (to > from) {
    flashing = c.type === BATTLE; rankUp(c, to); if (c.type === BATTLE) introduce('rankUp');
    const things = []; for (let r = from + 1; r <= to; r++) if (gearAt(c, r)) things.push(gearAt(c, r));
    if (things.length) hand(things);
  }
  changed(); return now - had;
}
async function hand(ids) {
  for (const id of ids) give(id, true);
  await readStock(); await loadChoices();
  waiting.push(() => { for (const x of itemRows(ids)) say(`${label('ui_notify_Received')} ${x.Name}`); });
}

// ---- the window ----
export function openClasses() {
  let kind_ = BATTLE;
  const text = (c, rank) => label(c.ranks[rank - 1]);
  const fill = (m) => {
    m.call('clearArray');
    for (const c of CLASSES.filter((x) => x.type === kind_)) {
      const r = rankOf(c), gear = nextGear(c), top = r >= TOP, state = !allowed(c) ? 'locked' : top ? 'completed' : gear ? 'allowedWithReward' : 'allowed', name = label(c.name);
      m.call('addDataToArray', c.id, name, c.icon, name, 0, r, percent(c), text(c, r), top ? '' : text(c, r + 1), gear ? gearAt(c, gear) : 0, gear ? text(c, gear) : '', state, top ? 0 : NEEDED[r], xpOf(c));
    }
  };
  const gear = CLASSES.flatMap((c) => c.gear); let rows = [];
  const again = () => { const m = window_; if (m && !m.closed) fill(m); };
  let window_ = null;
  Promise.all([readStock(), loadChoices()]).then(() => {
    rows = itemRows(gear);
    openWindow('classes', { file: 'ProfessionWindow.swf', w: 800, h: 600, modal: true, until: '_root.addDataToArray', closed() { told.splice(told.indexOf(again), 1); },
      on(kind, a, b, c, m) {
        if (kind === 'rows') return a === 'BaseClient.AllItemDefinitions' ? rows.length : 0;
        if (kind === 'data') { const v = a === 'BaseClient.AllItemDefinitions' ? rows[b]?.[c] : undefined; return v === undefined ? null : String(v); }
        if (kind === 'find') return a === 'BaseClient.AllItemDefinitions' ? rows.findIndex((x) => String(x[b]) === String(c)) : -1;
        if (a === 'InventoryScreen.GetItemDefinitionIndex') return gear.indexOf(Number(b));
        if (a === 'Ui.GetActiveProfileId') return String(activeClass().id);
        if (kind === 'event') setTimeout(() => {
          if (m.closed) return;
          if (a === 'closeButtonClick') closeWindow('classes');
          if (a === 'openHelp') help('BattleClassInstructions.swf');
          if (a === 'setProfessionFilter') { kind_ = Number(b) === 1 ? SPECIALTY : BATTLE; fill(m); }
          if (a === 'handleTileListClicked') { const x = classOf(b); if (!x) return; if (x.id === SCOUNDREL) { closeWindow('classes'); cards(); } else if (!allowed(x)) unlock(x); else chooseClass(x.id); }
        });
        return null;
      },
      ready(m) { window_ = m; told.push(again); m.call('setSelectedIndex', 0); fill(m); if (flashing) { flashing = false; changed(); } } });
  });
}
