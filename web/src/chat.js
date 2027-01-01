// Chat: the game's own ChatWindow.swf, with the part its client did (sending, history, size), and bubbles over the head.
// Heard by the players in the same copy of the room (others.js).
import { NAME, ROLE } from './me.js';
import { runMovie } from './windows.js';
import { label } from './text.js';
import { speak } from './bubbles.js';

const MAX = 200, KEEP = 100, SMALL = [265, 179];
const box = document.getElementById('chat'), where = {};
const INPUT = '_root.mcChatWindow.tiInput';
const log = [], sent = [];
let m = null, back = 0, minimized = false, active = false, resizing = null;

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const saved = () => { try { return JSON.parse(localStorage.cwaChat || '{}'); } catch { return {}; } };
let wanted = SMALL;                                         // the size he chose; a small browser window may allow less for a while
const save = () => { localStorage.cwaChat = JSON.stringify({ size: wanted, minimized }); };
const later = (f) => { setTimeout(() => { if (m && !m.closed) f(); }); return null; };

// Its limits are the original's: as wide as the screen, and 200 less than its height.
function size(w, h) {
  const fit = (v, least, most) => Math.round(Math.max(Math.min(v, most), least));
  wanted = [fit(w, SMALL[0], innerWidth), fit(h, SMALL[1], innerHeight - 200)];
  box.style.width = wanted[0] + 'px'; box.style.height = wanted[1] + 'px';
}
function show() { m?.call('setOutputText', log.map(({ who, text, role }) => `<font color="${role === 'admin' ? '#ea0000' : '#ffd200'}">${escape(who)}:</font> <font color="#ffffff">${escape(text)}</font>`).join('<br>')); }

// ---- typing ----
export const typing = () => active;
export const stopTyping = () => stop();
function start() {
  if (!m) return;
  if (minimized) minimize(false);
  active = true; back = 0;
  m.player?.focus();
  m.callOn('_global.Selection', 'setFocus', INPUT + '.textField');
}
function stop() {
  ended = performance.now();
  if (!active) return;
  active = false; back = 0;
  m?.call('setInputFocus', 0); m?.player?.blur(); document.activeElement?.blur?.();
}
// While he types, letters belong to the window, not to walking or hot keys.
const inside = (e) => e.composedPath().includes(box);
addEventListener('pointerdown', (e) => { if (!inside(e)) stop(); }, { capture: true });
// A click anywhere on the window puts the cursor in its text box, unless the click was on a button that ended the typing.
let pressed = 0, ended = 0;
box.addEventListener('pointerdown', () => { pressed = performance.now(); });
box.addEventListener('pointerup', () => setTimeout(() => { if (!resizing && !minimized && ended < pressed) start(); }, 120));

export function say(text, who = NAME) {
  text = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX);
  if (!text) return;
  log.push({ who, text, role: ROLE }); if (log.length > KEEP) log.shift();
  sent.push(text); told(text); if (sent.length > 30) sent.shift();
  show(); speak('me', [[text, 0]], where.head);
}
let told = () => {}; export const onSay = (f) => { told = f; };
export function heard(who, text, role) { log.push({ who, text, role }); if (log.length > KEEP) log.shift(); show(); }
export const heardSoFar = () => log.slice(), recallAll = (list) => { log.unshift(...list); show(); };       // over a reload
function recall(step) {
  back = Math.min(Math.max(back + step, 0), sent.length);
  m.call('setChatText', back ? sent[sent.length - back] : ' ');
}
function minimize(on) {
  minimized = on; ended = performance.now(); if (on) stop();
  m.call(on ? 'minimize' : 'restore'); m.call(on ? 'showMinimizedChat' : 'hideMinimizedChat');
  if (on) m.set('_root.mcMinimizedChatWindow', '_y', 0);     // the file moves its tab on every resize; keep it at the top, where #chat.small shows it
  box.classList.toggle('small', on); save();
}

// The arrow stands left of the channel symbol; the window puts it underneath, as it lays itself out before the symbol is there.
function arrow() { const x = Number(m.get('_root.mcChatWindow.mcCurrentChannelIcon', '_x')); if (!(x > 0)) return; m.set('_root.mcChatWindow.btnSendChat', '_x', x - Number(m.get('_root.mcChatWindow.btnSendChat', '_width')) - 1); m.set('_root.mcChatWindow.btnSendChat', '_y', Number(m.get('_root.mcChatWindow.mcCurrentChannelIcon', '_y')) + 1); }

const LUA = {
  sendChat: (text) => later(() => { stop(); say(text); }), clearFocus: () => later(stop),
  getChatPrevious: () => later(() => recall(1)), getChatNext: () => later(() => recall(-1)),
  GetDefaultInputMessageForChannel: (c) => (c === 'GuildSay' ? label('ui_chat_SquadChatHere') : label('ui_chat_WorldChatHere')), setCurrentChatChannel: () => null,
  Minimize: () => later(() => minimize(true)), Restore: () => later(() => minimize(false)),
  StartResize: () => { stop(); resizing = true; return null; }, StopResize: () => { resizing = null; return later(save); },
};
addEventListener('pointermove', (e) => { if (resizing) { const r = box.getBoundingClientRect(); size(e.clientX - r.left + 8, r.bottom - e.clientY + 8); } }, { capture: true });
addEventListener('pointerup', () => { if (resizing) { resizing = null; later(() => { m.callOn('_root.mcChatWindow', '_handleResizeButtonClick'); save(); setTimeout(() => later(arrow), 200); }); } }, { capture: true });

// may(): whether the player is in the room, not in a window or a minigame; head(v): the place over the player's name
export async function createChat(may, head) {
  where.head = head;
  const old = saved(); size(...(old.size ?? SMALL)); wanted = old.size ?? SMALL;
  addEventListener('keydown', (e) => {
    if (active || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.code !== 'Enter' && e.code !== 'NumpadEnter') || !may()) return;
    e.preventDefault(); e.stopImmediatePropagation(); start();          // this Enter only opens it
  }, { capture: true });
  const w = await runMovie(box, 'ChatWindow.swf', { scaled: false, on(kind, a, b, c) {
    if (kind !== 'lua' || !a.startsWith('ChatWindowHandler:')) return null;
    return LUA[a.slice(18)]?.(b, c) ?? null;
  } });
  if (!(await w.until('_root.setOutputText'))) return;
  m = w;
  m.call('setCharacterIsInGuild', 1); m.call('setCurrentChannel', 'WorldSay'); m.call('setMinimizedChatCurrentChannel', 'WorldSay');
  minimize(!!old.minimized); show();
  m.set('_root.mcChatWindow.btnSquadChannel', '_x', 81);    // clear of the slanted end of the World tab
  addEventListener('resize', () => { const chosen = wanted; size(...chosen); wanted = chosen; setTimeout(() => later(arrow), 200); });
  setTimeout(() => later(arrow), 1500);
  m.call('setInputFocus', 0); if (document.activeElement === m.player) m.player.blur();   // it starts with the cursor in its text box
}
