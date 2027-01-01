// Room sound: backgrounds, music, positioned sounds, footsteps and window sounds.
// What plays where, how loud and how far it carries comes from the game's own tables (tools/build-audio.mjs).
// How the game faded a sound between its near and far distance is not in the data; the curve in falloff() is ours.
import { settings } from './settings.js';
let ctx = null, table = null, room = null, bus = null;
let quiet = false;
const ear = { x: 0, y: 0, z: 0, yaw: 0 };
const VOLUME = 0.9;

const ready = fetch('./assets/audio.json').then((r) => r.json()).then((t) => { table = t; }).catch((e) => console.warn('no sound table', e));

// Browsers only allow sound after the first click or key press.
function start() {
  if (!ctx) {
    ctx = new AudioContext(); ctx.addEventListener('statechange', startLoadingMusic);
    // room sounds pass a gate first, which shuts while a minigame plays; then the four volumes of the options window
    bus = Object.fromEntries(['master', 'music', 'effects', 'ui', 'roomMusic', 'room'].map((n) => [n, ctx.createGain()]));
    const limit = ctx.createDynamicsCompressor();           // only catches peaks when many sounds meet
    limit.threshold.value = -6; limit.knee.value = 4; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.2;
    bus.roomMusic.connect(bus.music); bus.room.connect(bus.effects);
    for (const n of ['music', 'effects', 'ui']) bus[n].connect(bus.master);
    bus.master.connect(limit); limit.connect(ctx.destination); setVolumes(0); preload();
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, start, { capture: true });
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

const fade = (g, to, t) => g.gain.setTargetAtTime(to, ctx.currentTime, t / 3 || 0.001);
// The sliders run from 0 to 1; loudness follows their square, which sounds even to the ear.
export function setVolumes(t = 0.15) {
  if (!ctx) return;
  fade(bus.master, settings.muted ? 0 : VOLUME * settings.master ** 2, t);
  fade(bus.music, settings.music ** 2, t); fade(bus.effects, settings.effects ** 2, t); fade(bus.ui, settings.ui ** 2, t);
  fade(bus.room, quiet ? 0 : 1, t); fade(bus.roomMusic, quiet ? 0 : 1, t);
}
export function hushRoom(on) { if (on !== quiet) { quiet = on; setVolumes(0.6); } }   // a minigame has its own sound
const isMusic = (def) => /^MX_/.test(def.name);

// ---- files ----
const buffers = new Map(); let held = 0;
function load(file) {
  let b = buffers.get(file);
  if (b) { buffers.delete(file); buffers.set(file, b); return b.audio; }
  b = { size: 0 };
  b.audio = fetch('/packs/' + file).then((r) => { if (!r.ok) throw new Error(r.status + ' ' + file); return r.arrayBuffer(); }).then((d) => ctx.decodeAudioData(d)).then((a) => {
    b.size = a.length * a.numberOfChannels * 4; held += b.size;
    for (const [k, o] of buffers) { if (held < 150e6) break; if (o !== b && o.size) { held -= o.size; buffers.delete(k); } }   // forget the longest unused
    return a;
  });
  b.audio.catch(() => buffers.delete(file));
  buffers.set(file, b);
  return b.audio;
}

// ---- playing ----
const around = (middle, range) => middle + (Math.random() - 0.5) * range;
const last = new Map();
function pick(id, files) {                               // by weight; an empty entry means silence this time
  const list = files.length > 1 ? files.filter((f) => f[0] !== last.get(id) || f[0] === null) : files;
  let r = Math.random() * list.reduce((n, f) => n + f[1], 0);
  const f = list.find((x) => (r -= x[1]) < 0) ?? list[0];
  if (f?.[0]) last.set(id, f[0]);
  return f?.[0];
}
function falloff(d, near, far) { const k = Math.min(1, Math.max(0, (d - near) / (far - near))); return (1 - k) * (1 - k); }

const live = new Set();
function steer(v, t = 0.08) {
  if (!v.pan) return;
  const [x, y, z] = typeof v.at === 'function' ? v.at() : v.at, dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = Math.hypot(dx, dy, dz);
  const s = Math.sin(ear.yaw), c = Math.cos(ear.yaw), side = (dx * c - dz * s) / Math.max(d, 1.5);
  v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, side)) * 0.8, ctx.currentTime, t);
  v.space.gain.setTargetAtTime(falloff(d, v.def.near, v.def.far), ctx.currentTime, t);
}

// Starts a sound. at: [x, y, z] or a function giving it; without it the sound is simply heard.
export async function play(id, { at = null, to = null, volume = 1, ended } = {}) {
  const def = table?.sounds[id];
  if (!def || !ctx || ctx.state !== 'running') return null;
  if (!def.loop && live.size >= [16, 32, 96][settings.channels]) return null;
  to ??= isMusic(def) ? bus.roomMusic : bus.room;
  if (at && !def.loop) { const p = typeof at === 'function' ? at() : at; if (Math.hypot(p[0] - ear.x, p[1] - ear.y, p[2] - ear.z) > def.far) return null; }
  const file = pick(id, def.files);
  if (!file) return null;
  const v = { id, def, at, stopped: false, volume: Math.max(0, around(def.volume, def.volumeRange)) * volume };
  v.stop = (fade = def.fadeOut || 0.05) => {
    if (v.stopped) return; v.stopped = true; live.delete(v);
    if (!v.source) return;
    v.gain.gain.cancelScheduledValues(ctx.currentTime); v.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    try { v.source.stop(ctx.currentTime + fade * 1.6); } catch { /* ended already */ }
  };
  live.add(v);
  let audio; try { audio = await load(file); } catch (e) { live.delete(v); console.warn('sound failed', file, e); return null; }
  if (v.stopped) return v;
  v.source = ctx.createBufferSource(); v.source.buffer = audio; v.source.loop = def.loop; v.source.playbackRate.value = around(def.rate, def.rateRange);
  v.duration = audio.duration / v.source.playbackRate.value; v.file = file;
  v.gain = ctx.createGain();
  if (def.fadeIn) { v.gain.gain.value = 0; v.gain.gain.linearRampToValueAtTime(0, ctx.currentTime); v.gain.gain.linearRampToValueAtTime(v.volume, ctx.currentTime + def.fadeIn); }
  else v.gain.gain.value = v.volume;
  v.source.connect(v.gain);
  if (at) { v.space = ctx.createGain(); v.space.gain.value = 0; v.pan = ctx.createStereoPanner(); v.gain.connect(v.space).connect(v.pan).connect(to); steer(v, 0.001); }
  else v.gain.connect(to);
  v.source.onended = () => { live.delete(v); if (!v.stopped) ended?.(); v.gain.disconnect(); v.pan?.disconnect(); };
  v.source.start();
  return v;
}
let asked = '', askedAt = 0;
export function windowSound(name) {
  const id = table?.ui[name], now = performance.now();
  if (!id || (name === asked && now - askedAt < 60)) return;
  asked = name; askedAt = now; play(id, { to: bus?.ui });
}
// Short sounds that must answer at once: steps, jump, landing, buttons.
async function preload() {
  await ready;
  const ids = [...Object.values(table.player).flat().map((e) => e.sound), ...['UI_BUTTON_CLICK', 'UI_BUTTON_HOVER', 'UI_TAB_SELECT', 'UI_LARGE_WINDOW_OPEN'].map((n) => table.ui[n])];
  ids.push(table.loading);
  for (const id of new Set(ids)) for (const [f] of table.sounds[id].files) if (f) load(f).catch(() => {});
}
export async function readySounds(ids) { await ready; for (const id of ids) for (const [f] of table.sounds[id]?.files ?? []) if (f) load(f).catch(() => {}); }          // heard at once when they are needed
export const playerSounds = (gender) => (gender === 'female' && table?.playerFemale) || table?.player;
export const actorSounds = (name) => table?.actors[name];
export const line = (name) => table?.lines[name];
export const lineNames = () => Object.keys(table?.lines ?? {}).sort((a, b) => table.lines[a] - table.lines[b]);

// ---- rooms ----
const running = new Map();                               // key -> { voice }; music keeps its key from room to room, so it plays on
const inside = (a, p) => (a.min ? p.x >= a.min[0] && p.x <= a.max[0] && p.y >= a.min[1] && p.y <= a.max[1] && p.z >= a.min[2] && p.z <= a.max[2]
  : Math.hypot(p.x - a.at[0], p.y - a.at[1], p.z - a.at[2]) <= a.radius);

export function audioRoom(id) { room = id; clock = 1; for (const v of live) if (v.at && !v.def.loop) v.stop(0.2); }

function begin(key, area) {
  const slot = { voice: null, gone: false }; running.set(key, slot);
  const go = async () => {
    const v = await play(area.sound, { at: area.kind === 'spot' ? area.at : null, ended: () => { if (area.kind === 'music' && !slot.gone) go(); } });
    if (slot.gone) v?.stop(); else slot.voice = v;
  };
  go();
}
let clock = 0;
export function updateAudio(dt, feet, yaw) {
  ear.x = feet.x; ear.y = feet.y + 1.6; ear.z = feet.z; ear.yaw = yaw;
  if ((clock += dt) < 0.06 || !table || ctx?.state !== 'running' || !room) return;
  clock = 0;
  const wanted = new Map();
  for (const a of table.rooms[room] ?? []) if (inside(a, feet)) wanted.set(a.kind === 'spot' ? room + a.sound + a.at : a.kind + a.sound, a);
  for (const [key, slot] of running) if (!wanted.has(key)) { slot.gone = true; slot.voice?.stop(); running.delete(key); }
  for (const [key, a] of wanted) if (!running.has(key)) begin(key, a);
  for (const v of live) if (v.at && v.source) steer(v);
}

// ---- the loading screen ---- the room falls silent under it
let screen = null;                                       // { voice, gone, asked } while it is up
export function loadingMusic(on) {
  if (on === !!screen) return;
  hushRoom(on);
  if (!on) { screen.gone = true; screen.voice?.stop(); screen = null; return; }
  screen = { voice: null, gone: false, asked: false };
  start();                                               // where the browser allows sound before the first click
  startLoadingMusic();
}
async function startLoadingMusic() {                     // also when that first click comes while the screen is up
  await ready;
  const slot = screen;
  if (!slot || slot.asked || !table || ctx?.state !== 'running') return;
  slot.asked = true;
  slot.voice = await play(table.loading, { to: bus.music });
  if (slot.gone) slot.voice?.stop();
}

// ---- minigames ----
// They ask for sounds by number, as they did in the game. Their part of the sound table is only fetched for the first game.
let gameTable = null; const gameVoices = new Map();      // number -> voices
export function loadGameSounds() {
  return gameTable ??= fetch('./assets/audio-games.json').then((r) => r.json()).then(async (t) => { await ready; for (const id in t) table.sounds[id] ??= t[id]; })
    .catch((e) => { gameTable = null; console.warn('no minigame sounds', e); });
}
// more sounds under their own numbers (tower defense)
export async function addSounds(url) { await loadGameSounds(); const t = await (await fetch(url)).json(); await ready; for (const id in t) table.sounds[id] ??= t[id]; }
export async function gameSound(what, id, volume) {
  const list = gameVoices.get(id) ?? gameVoices.set(id, new Set()).get(id);
  if (what === 'play') {
    await gameTable; const def = table?.sounds[id];
    if (!def) { if (id > 0) console.warn('unknown minigame sound', id); return; }
    if (def.loop && list.size) return;
    const slot = { voice: null, gone: false }; list.add(slot);
    const v = await play(id, { to: isMusic(def) ? bus?.music : bus?.effects, volume: Number.isFinite(volume) ? volume : 1, ended: () => list.delete(slot) });
    if (slot.gone) v?.stop(); else if (v) slot.voice = v; else list.delete(slot);
  } else for (const slot of [...list]) {
    const v = slot.voice;
    if (what === 'stop') { slot.gone = true; v?.stop(); list.delete(slot); }
    else if (v?.source && what === 'volume') v.gain.gain.setTargetAtTime(v.def.volume * volume, ctx.currentTime, 0.02);
    else if (v?.source) { v.rate ??= v.source.playbackRate.value; v.source.playbackRate.value = what === 'pause' ? 0 : v.rate; }
  }
}
export const allGameSounds = (what) => { for (const id of gameVoices.keys()) gameSound(what, id); };

// for the dev console
export const audioState = () => ({ state: ctx?.state, room, muted: settings.muted, quiet, megabytes: Math.round(held / 1e6), playing: [...live].map((v) => ({ name: v.def.name, file: v.file, space: v.space && +v.space.gain.value.toFixed(3), volume: +v.volume.toFixed(2) })) });
export const audioTap = () => ({ ctx, ...bus });
export { ready as audioReady };
