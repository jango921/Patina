// Shows the game's original windows as part of the page: no frame, native size, see-through where the original is.
// The windows were translated from the original files beforehand (tools/build-flash.mjs); src/movie/ runs them.
//
// A window talks to the page: what it asks or tells arrives in on(kind, a, b, c); the page answers through
// call() / callOn() / set() of the handle that openWindow() returns.
import { Player, preload, start } from './movie/player.js';
import { allWords, gameWords, label } from './text.js';
import { windowSound } from './audio.js';

// Some windows read tables from text files. The words the server provided are written here on request; the tables of picture
// numbers are shortened, as every window goes through them line by line before it appears (tools/build-pictures.mjs).
const realFetch = window.fetch, tables = new Map();
async function pictures(name, original) {
  if (!tables.has(name)) tables.set(name, realFetch(`/assets/ui/pictures/${name}.txt`).then((r) => (r.ok ? r.text() : null)).catch(() => null));
  const text = await tables.get(name);
  return text === null ? original() : new Response(text);
}
window.fetch = (req, init) => {
  const url = typeof req === 'string' ? req : req?.url ?? String(req);
  if (/GlobalData[\\/]+Strings\.txt$/i.test(url)) return Promise.resolve(new Response(allWords().map((w) => w.join('^') + '\r').join('\n')));
  if (/CodeStringMappings\.txt$/i.test(url)) return Promise.resolve(new Response('-^-\r'));
  const table = /Resources\/Images\/(images|ImageSetMappings)\.txt$/i.exec(url);
  if (table) return pictures(table[1] + (goods || open.some((x) => x.kind === 'window' && x.id !== 'portal') ? '' : '.short'), () => realFetch(req, init));
  return realFetch(req, init);
};
let goods = 0;                                            // how many panels outside the windows show things from the shops
const words = (s) => s.replace(/[SFD]##([\w.]+)/g, (_, k) => label(k));      // texts marked like this were filled in by the game client

// Reads the windows a player opens all the time while the loading screen is still up, so that opening one costs no reading.
const OFTEN = ['CWAStore', 'CharacterWindow', 'MinigamePortal', 'GameOptionsWindow', 'BuddyList', 'ProfileWindow', 'HudMenuBar', 'MailAndCommWindow', 'GenericItemSelection', 'GenericItemSelectionWithFavs', 'HudMenuBarNoIcon', 'WeaponWindow', 'HudButtonBarSocial', 'ToolTipSystem', 'HouseSelect', 'MinigameHowto', 'Confirmation', 'Options', 'MiniGameFlowStageSelect', 'MiniGameFlowStartScreen'];
// Each is also put together once, out of sight and without answers: that makes the browser prepare its code.
export async function readWindows() {
  const rest = () => new Promise((r) => setTimeout(r, 12));
  await Promise.all([0, 1, 2].map(async (row) => { for (let i = row; i < OFTEN.length; i += 3) { await preload(OFTEN[i]); await rest(); await rehearse(OFTEN[i]).catch(() => {}); } }));
  async function rehearse(name) {
    const p = new Player({ external: (kind, a, b) => (kind === 'lua' && /^Ui\.GetString/.test(a) ? label(b) : null), words }); p.fixed = true; p.own = [512, 384];
    const where = p.where.bind(p); p.where = (u) => (/(^|\/)(null|undefined)?$/.test(u) ? 'data:,' : where(u));   // without answers it does not know its pictures
    try { await p.load(name); p.measure(); for (let i = 0; i < 4; i++) { p.tick(); p.runTimers(performance.now()); await rest(); } p.render(); } finally { p.close(); }
  }
}

// Runs one window inside `box`. on: gets what it asks or tells; command: gets the old-style commands of the minigames.
export async function runMovie(box, file, { level = null, on = () => null, command = null, words: all = false, scaled = true, stage = null, things = false, least = null } = {}) {
  if (things) goods++;
  const m = { file, player: null, closed: false, movie: null,
    call: (name, ...args) => m.callOn('_root', name, ...args),
    callOn: (path, name, ...args) => act((p, find) => p.R.cm(find(path), name, ...args.map((v) => p.give(v)))),
    set: (path, name, value) => act((p, find) => p.R.set(find(path), name, p.give(value))), get: (path, name) => sure((p, find) => p.R.get(find(path), name)),
    attach: (part, as) => act((p) => p.R.cm(p.root.o, 'attachMovie', part, as, 1)),
    // a part of the window itself, and where it is on the page
    part: (path) => { const p = m.movie; if (!p?.root || m.closed) return null; return (/^(_level0|\/)/.test(path) ? p.kinds.node(path) : p.find(path)?.$) ?? null; },
    place(path) { const k = m.part(path); if (!k) return null; const at = m.rect(k.bounds(k.toStage())); return at; },
    rect(b) { const r = m.player.getBoundingClientRect(), z = m.movie.base, f = r.width / m.player.width || 1; return { left: r.left + (b[0] * z[0] + z[4]) * f, right: r.left + (b[1] * z[0] + z[4]) * f, top: r.top + (b[2] * z[3] + z[5]) * f, bottom: r.top + (b[3] * z[3] + z[5]) * f }; },
    redraw() { if (m.movie) m.movie.dirty = true; },
    news: (table) => act((p, find) => p.R.cm(find('_global.cwaNews'), table)), has: (path) => sure((p, find) => find(path) !== undefined && find(path) !== null) === true,
    async until(path, ms = 8000) { for (const end = performance.now() + ms; performance.now() < end && !m.closed;) { await m.movie?.done(); if (m.has(path)) return true; await new Promise((r) => setTimeout(r, 10)); } return false; },
    // waits until the window listens for changes of a table, then tells it to read it
    async tell(table) { if (await m.until('_global.cwaNews.' + table.replaceAll('.', '\u2024'))) m.news(table); },
    // for a panel that stays: once it has read the full tables of pictures, later windows may have the short ones again
    async pictured() { for (let i = 0; i < 400 && things && !m.closed; i++) { if (m.get('_global.ASCommon', 'isSetsLoaded') === true && m.get('_global.ASCommon', 'isVarsLoaded') === true) { goods--; things = false; } else await new Promise((r) => setTimeout(r, 20)); } },
    pause(yes) { if (m.movie) m.movie.paused = yes; },
    remove() { onTip(m, 'hideTooltip()'); if (things && !m.closed) goods--; m.closed = true; m.movie?.close(); m.movie = m.player = null; } };
  const act = (f) => { const p = m.movie; if (m.closed || !p?.root) return undefined; return p.act(() => f(p, (path) => p.find(path))); };
  const sure = (f) => { m.movie?.finish(); return act(f); };                 // an answer is needed now
  const external = (kind, a, b, c, ...more) => {
    if (m.closed) return null;
    if (kind === 'lua' && (a === 'Ui.GetString' || a === 'Ui.GetStringById')) return label(b);
    if (kind === 'lua' && a === 'Ui.IsMember') return '1';
    if (kind === 'tip') { onTip(m, a); if (file !== 'ToolTipSystem.swf') return null; }
    if (kind === 'event' && a === 'playSound' && !/^\d+$/.test(b)) { windowSound(b); return null; }
    return on(kind, a, b, c, m, more) ?? null;
  };
  const p = new Player({ external, command: command && ((name, args) => { if (!m.closed) command(name, args, m); }), words, list: all ? gameWords() : [] });
  p.stage = level; p.least = least;
  if (scaled) { p.mode = scaled === 'stretch' ? 'exactFit' : 'showAll'; p.fixed = true; }
  await p.load(file.replace(/\.swf$/i, '')); if (m.closed) { p.close(); return m; }
  if (stage) Object.assign(p.movie, { x: 0, y: 0, w: stage[0], h: stage[1] });      // shown on a stage of this size instead of its own
  m.movie = p; m.player = p.canvas; box.append(p.canvas); start(p); await p.done();
  return m;
}

let onTip = () => {}; export const whenTip = (f) => { onTip = f; };         // see tips.js

// ---- windows on the screen ----
const layer = document.getElementById('windows');
const open = [];                                          // oldest first; each { id, kind, ... }
const DOCK = [208, 44];                                  // the dock in the top right corner: on a narrow screen a game leaves this strip free, else it is as high as the screen, like the original's
const strip = (w, h) => ((innerWidth - innerHeight / h * w) / 2 < DOCK[0] ? DOCK[1] : 0);
const SIZES = { fit: (w, h) => Math.min(1, innerWidth / w, innerHeight / h), fill: (w, h) => Math.min(innerWidth / w, (innerHeight - strip(w, h)) / h), cover: (w, h) => Math.max(innerWidth / w, innerHeight / h) };
function place(w) {
  if (w.size === 'stretch') { Object.assign(w.box.style, { left: 0, top: 0, width: innerWidth + 'px', height: innerHeight + 'px' }); return; }
  const k = SIZES[w.size](w.w, w.h);                      // the window scales itself, so clicks stay lined up
  Object.assign(w.box.style, { width: w.w * k + 'px', height: w.h * k + 'px', left: Math.round((innerWidth - w.w * k) / 2) + 'px',
    top: Math.round(w.at === 'high' ? Math.max(0, innerHeight - w.h * k - 300) : w.size === 'fill' ? strip(w.w, w.h) + (innerHeight - strip(w.w, w.h) - w.h * k) / 2 : (innerHeight - w.h * k) / 2) + 'px' });
}
addEventListener('resize', () => open.forEach((w) => { place(w); if (w.least) requestAnimationFrame(() => { if (!w.gone && w.movie?.has('_root.swfResize')) w.movie.call('swfResize'); }); }));
const around = () => { document.body.classList.toggle('alone', open.some((x) => x.alone)); document.body.classList.toggle('dim', open.some((x) => x.dim)); };

// kind: 'window' (one at a time), 'dialog' (above windows), 'game', 'back' (behind a game) or 'loading'.
// size 'own': the window gets the whole screen and lays itself out on it, as nearly all of the original's did; w and h are then the least it needs.
// alone: the HUD goes away while it is open; dim: the scene behind it goes half dark (ObscureScene in the original).
// modal: keeps clicks off everything below it. ready(m) runs once the movie answers; until: what has to exist first.
export function openWindow(id, { file, w, h, size = 'fit', at = 'center', kind = 'window', on, command, words, until = '_root', ready, closed, modal = false, scaled = true, stage, level, alone = false, dim = false }) {
  const least = size === 'own' ? [w, h] : null; if (least) { size = 'stretch'; scaled = false; }
  if (kind === 'window') closeWindow(open.find((x) => x.kind === 'window')?.id);
  closeWindow(id);
  const box = document.createElement('div'); box.className = 'win ' + kind; box.dataset.id = id;
  if (modal) { const veil = document.createElement('div'); veil.className = kind === 'window' ? 'veil low' : 'veil'; box.veil = veil; layer.append(veil); }
  layer.append(box);
  const it = { id, kind, w, h, size, at, box, closed, movie: null, gone: false, alone, dim, least };
  open.push(it); place(it); around();
  it.done = runMovie(box, file, { on, command, words, scaled, stage, level, least }).then(async (m) => {
    it.movie = m;
    if (it.gone) { m.remove(); return null; }
    if (!(await m.until(until)) || it.gone) return it.gone ? null : m;
    if (least && m.has('_root.swfShow')) m.call('swfShow');      // the client's word to lay itself out
    await ready?.(m);
    return it.gone ? null : m;
  }).catch((e) => { console.warn('window failed', file, e); closeWindow(id); return null; });
  return it.done;
}
export function closeWindow(id) {
  const i = open.findIndex((x) => x.id === id);
  if (i < 0) return false;
  const [it] = open.splice(i, 1);
  it.gone = true; it.movie?.remove(); it.box.veil?.remove(); it.box.remove(); around(); it.closed?.();
  return true;
}
export const isOpen = (id) => open.some((x) => x.id === id);
export const movieOf = (id) => open.find((x) => x.id === id)?.movie;
export const anyOpen = () => open.some((x) => x.kind !== 'loading' && x.kind !== 'prompt');
export const gameOpen = () => open.some((x) => x.kind === 'game');

// Escape closes what is on top; for a running game the caller decides (its own options menu).
let onGameEscape = () => {};
export const whenGameEscape = (f) => { onGameEscape = f; };
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.repeat) return;
  const top = open.filter((x) => ['window', 'dialog', 'game'].includes(x.kind)).pop();
  if (top) e.preventDefault();                            // so that nothing else takes it as well
  if (top) top.kind === 'game' ? onGameEscape() : closeWindow(top.id);
}, { capture: true });
