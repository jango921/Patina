// Players who are in the same room see each other: one WebSocket (/api/room) for each player.
// A room has as many copies as it needs, each for at most FULL players, so the work grows with the players and not with their square.
// Movement: 16 bytes, only when somebody changes his way (wire.js). It is collected and sent on ten times a second, once put together for the whole copy.
// Everything that is not a player follows from the server's clock on each computer; only who walks about is steered here, as he steps round the players.
// The look, name, gender and title come from the database, never from another player's browser.
import { WebSocketServer } from 'ws';
import { addressOf, count, whoIs } from './auth.mjs';
import { characters } from './db.mjs';
import { events } from './events.mjs';
import { ORIGINS, ROOM_SIZE as FULL } from './config.mjs';
import { createDuels } from './duel.mjs';
import { SIZE, ahead, readState } from '../web/src/wire.js';
import { LAST_TITLE } from '../web/src/ranks.js';
import { STEP, Walkers, hasWalkers } from '../web/src/walkers.js';

const ROOMS = new Set(['Veranda', 'Hallway', 'Archives', 'Workshop', 'Lounge', 'Hangar', 'WarRoom', 'TrainingRoom', 'LightsaberConstruction', 'Club', 'Umbara', 'Carlac', 'Felucia', 'Ryloth']);      // houses are private
const EMOTES = new Set(['Wave', 'Bow', 'Laugh', 'DanceBasic1', 'NodYes', 'Point', 'FistPump', 'Cry', 'ClassChange']);
const WALK = 20;                                             // so many beats between two messages about who walks where
const BEAT = 100, CHECK = 30e3, LOGIN = 5 * 60e3;           // ms: movement is passed on, silent lines are found, the session is looked at again
const SLOW = 128 << 10, STUCK = 1 << 20;                    // bytes waiting for one player: no more movement for now; line closed
const LETTERS = 200;

const online = new Map();                                   // account -> player
const copies = new Map();                                   // room -> [Set of players]
const text = (data) => JSON.stringify(data);
function send(p, data) { if (p.ws.readyState !== 1) return; if (p.ws.bufferedAmount > STUCK) return p.ws.terminate(); p.ws.send(data); }
const duels = createDuels(send);
const tell = (copy, data, but) => { const s = text(data); for (const p of copy ?? []) if (p !== but) send(p, s); };
const card = (p) => ({ id: p.id, name: p.name, gender: p.gender, title: p.title, role: p.role, membership: p.membership, look: p.look, at: p.state.toString('base64'), age: Date.now() - p.since });

function leave(p) {
  if (!p.copy) return;
  const { copy, room } = p; copy.delete(p); p.copy = p.room = null; p.moved = false;
  tell(copy, { t: 'out', id: p.id });
  if (!copy.size) { const left = copies.get(room).filter((c) => c !== copy); if (left.length) copies.set(room, left); else copies.delete(room); }
}
function enter(p, room, state) {
  leave(p);
  const all = copies.get(room) ?? copies.set(room, []).get(room);
  let copy = all.find((c) => c.size < FULL); if (!copy) { all.push(copy = new Set()); if (hasWalkers(room)) copy.walk = new Walkers(room, step()); }        // the first with a place left, so that players meet
  const used = new Set([...copy].map((q) => q.id)); p.id = 1; while (used.has(p.id)) p.id++;
  p.state = state; p.since = Date.now();
  send(p, text({ t: 'room', room, you: p.id, now: Date.now(), walk: copy.walk?.state(), who: [...copy].map(card) })); tell(copy, { t: 'in', who: card(p) });
  copy.add(p); p.copy = copy; p.room = room;
}

const step = () => Math.floor(Date.now() / 1000 / STEP);
function stroll(copy) {
  copy.walk.until(step(), [...copy].map((p) => { const s = readState(new DataView(p.state.buffer, p.state.byteOffset, SIZE), 0); return ahead(s, Math.min(0.9, (Date.now() - p.since) / 1000)); }));
  copy.beats = (copy.beats ?? 0) + 1; if (copy.beats % WALK === 0) tell(copy, { t: 'walk', ...copy.walk.state() });
}

// Ten times a second: everything that moved in a copy, as one message for all in it. A state: number (1 byte), age in ms (2), wire.js (16).
function beat() {
  const now = Date.now();
  for (const all of copies.values()) for (const copy of all) {
    if (copy.walk) stroll(copy);
    const moved = [...copy].filter((p) => p.moved); if (!moved.length) continue;
    const out = Buffer.allocUnsafe(moved.length * (SIZE + 3)); let at = 0;
    for (const p of moved) { out[at] = p.id; out.writeUInt16BE(Math.min(65535, now - p.since), at + 1); p.state.copy(out, at + 3); at += SIZE + 3; p.moved = false; }
    for (const p of copy) if (!(moved.length === 1 && moved[0] === p) && p.ws.bufferedAmount < SLOW) send(p, out);
  }
}

// At most `most` of a kind in `ms`; what is over is dropped.
function often(p, kind, most, ms) { const now = Date.now(), k = p.counts[kind] ??= { from: now, n: 0 }; if (now - k.from > ms) { k.from = now; k.n = 0; } return ++k.n > most; }
const clean = (s) => s.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ').replace(/\p{M}{3,}/gu, '').replace(/\s+/g, ' ').trim();
const SAY = {
  room(p, { room, at }) {
    if (often(p, 'room', 20, 20e3)) return;
    if (room === null) return leave(p);                     // his own house, or on the way
    const state = typeof at === 'string' && at.length < 40 ? Buffer.from(at, 'base64') : null;
    if (ROOMS.has(room) && state?.length === SIZE) enter(p, room, state);
  },
  say(p, { text: said }) {
    if (!p.copy || typeof said !== 'string') return;
    if (often(p, 'say', 6, 6e3)) return send(p, text({ t: 'slow' }));
    const s = [...clean(said)].slice(0, LETTERS).join(''); if (s) tell(p.copy, { t: 'say', id: p.id, text: s }, p);
  },
  emote(p, { name }) { if (p.copy && EMOTES.has(name) && !often(p, 'act', 20, 5e3)) tell(p.copy, { t: 'emote', id: p.id, name }, p); },
  poke(p, { n }) { if (p.copy && Number.isInteger(n) && n >= 0 && n < 400 && !often(p, 'act', 20, 5e3)) tell(p.copy, { t: 'poke', id: p.id, n }, p); },      // clicked on somebody who then waves or shows something
  line(p, { g, n }) { if (p.copy && [g, n].every((v) => Number.isInteger(v) && v >= 0 && v < 100) && !often(p, 'line', 10, 5e3)) tell(p.copy, { t: 'line', g, n }, p); },      // a recorded line of one of the room's people begins
  duel(p, m) { if (!often(p, 'duel', 240, 10e3)) duels.heard(p, m); },
  attack(p, { n }) { if (p.copy && Number.isInteger(n) && n >= 0 && n < 20 && !often(p, 'act', 20, 5e3)) tell(p.copy, { t: 'attack', id: p.id, n }, p); },
};
function heard(p, data, binary) {
  if (often(p, 'all', 300, 10e3)) return p.ws.close(1008, 'too much');
  if (binary) { if (p.copy && data.length === SIZE) { p.state = Buffer.from(data); p.since = Date.now(); p.moved = true; } return; }
  let m; try { m = JSON.parse(data.toString('utf8')); } catch { return p.ws.close(1007, 'JSON expected'); }
  if (m && typeof m === 'object' && Object.hasOwn(SAY, m.t)) SAY[m.t](p, m);
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
const refuse = (socket, status, why) => { socket.end(`HTTP/1.1 ${status} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); };
// seat: the number the game got when it opened the character (character.mjs), so that only the window that keeps it is seen.
export async function upgrade(req, socket, head) {
  socket.on('error', () => socket.destroy());
  try {
    const at = new URL(req.url, 'http://x');
    if (at.pathname !== '/api/room') return refuse(socket, 404, 'Not Found');
    if (!ORIGINS.has(req.headers.origin)) return refuse(socket, 403, 'Forbidden');
    await count(`room:${addressOf(req)}`, 300, 60e3);
    const user = await whoIs(req); if (!user) return refuse(socket, 401, 'Unauthorized');
    const own = await characters.findOne({ _id: user._id }, { projection: { seat: 1, 'data.look': 1, 'data.titles.on': 1 } });
    if (!own || own.seat !== at.searchParams.get('seat')) return refuse(socket, 409, 'Conflict');
    if (socket.destroyed) return;
    wss.handleUpgrade(req, socket, head, (ws) => join(ws, req, user, own.data));
  } catch (e) { if (!e.status) console.error('room:', e.name, e.message); refuse(socket, e.status ?? 500, 'Refused'); }
}
const titleOf = (n) => (Number.isInteger(n) && n > 0 && n <= LAST_TITLE ? n : 0);
function join(ws, req, user, data) {
  const key = String(user._id), p = { ws, req, key, name: user.name, gender: user.gender ?? 'male', role: user.role, membership: user.membership, title: titleOf(data.titles?.on), look: data.look ?? null, counts: {}, copy: null, room: null, moved: false, alive: true, checked: Date.now() };
  const old = online.get(key); if (old) { leave(old); duels.leave(old); old.ws.close(4001, 'opened again'); }
  online.set(key, p); send(p, text({ t: 'clock', now: Date.now() }));
  ws.on('message', (d, binary) => heard(p, d, binary)); ws.on('pong', () => { p.alive = true; }); ws.on('error', () => {});
  ws.on('close', () => { leave(p); duels.leave(p); if (online.get(key) === p) online.delete(key); });
}
events.on('character', (key, news) => { const p = online.get(key); if (!p) return; if ('title' in news) news = { title: titleOf(news.title) }; Object.assign(p, news); if (p.copy) tell(p.copy, { t: 'looks', id: p.id, gender: p.gender, title: p.title, look: p.look }, p); });

const timers = [];
export function open() {
  timers.push(setInterval(beat, BEAT), setInterval(() => duels.tick(), duels.every), setInterval(async () => {
    for (const p of [...online.values()]) {
      if (!p.alive) { p.ws.terminate(); continue; }         // gone without a word
      p.alive = false; p.ws.ping();
      if (Date.now() - p.checked > LOGIN) { p.checked = Date.now(); if (await whoIs(p.req).then((u) => !u, () => false)) p.ws.close(4003, 'logged out'); }
    }
  }, CHECK));
}
export function close() { timers.forEach(clearInterval); for (const p of online.values()) p.ws.terminate(); }
