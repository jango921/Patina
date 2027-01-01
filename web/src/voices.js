// Spoken lines. The recordings are the game's own, made for these rooms (their names say so); who says them where,
// and how long the pauses are, was up to the server, so that part is our choice.
import { line, lineNames, play } from './audio.js';
import { speak } from './bubbles.js';
import { overName } from './people.js';
// What the recorded lines say, for the speech bubbles. Written down from the game, so not part of this repository; without it only the sound plays.
const { SAID } = await import('../assets/story/said.js').catch(() => ({ SAID: {} }));

// per room: { who: places in the CAST list of people.js, says: [[speaker, line], ...], script: one long exchange }
const solo = (n, ...lines) => ({ says: lines.map((l) => [n, l]) });
const VOICES = {
  Veranda: [solo(0, 'SALES_02_WP_OUTFITTER'), solo(3, 'SALES_02_WP_OUTFITTER_02'), solo(1, 'SALES_01_WP_BARKER_01'), solo(2, 'SALES_04_WP_DROID_01')],
  Archives: [solo(0, 'JOCASTA_WP_JOC_HOLOCRON_01', 'JOCASTA_WP_JOC_HOLOCRON_02')],
  Lounge: [solo(0, 'AHSOKA_WP_AHSOKA_001', 'AHSOKA_WP_BACKUP'), solo(2, 'TROOPER_WP_LNGE_BOUNCER_02')],
  // two troopers trading jokes: 44 lines, numbered in order by the game
  Hangar: [{ script: true, says: () => lineNames().filter((n) => n.startsWith('TROOPER_WP_HNGR_')).map((n) => [n.includes('JKSTR') ? 0 : 1, n]) }],
  WarRoom: [{ says: [[3, 'TROOPER_WP_WAR_ROOM_OFFICER_01'], [2, 'TROOPER_WP_WAR_ROOM_TROOPER_01']] }],
  TrainingRoom: [solo(2, 'TROOPER_WP_TRAINING_CLN_TROOPER_01', 'TROOPER_WP_TRAINING_CLN_TROOPER_02', 'TROOPER_WP_TRAINING_CLN_TROOPER_03', 'TROOPER_WP_TRAINING_CLN_TROOPER_04')],
  LightsaberConstruction: [solo(0, 'JEDI_M_WP_LIGHTSABER_PADAWAN', 'JEDI_M_WP_LIGHTSABER_INFO_JEDI', 'JEDI_M_WP_LIGHTSABER_CONT_JEDI', 'JEDI_M_WP_LIGHTSABER_ASPIRE_JEDI', 'JEDI_M_WP_LIGHTSABER_MISC_JEDI')],
  Club: [{ script: true, says: [[1, 'TROOPER_OFFICER_CLUB_STORY_01'], [2, 'TROOPER_WP_OFFICER_CLUB_LISTENER_01'], [1, 'TROOPER_WP_OFFICER_CLUB_STORY_02'], [1, 'TROOPER_WP_OFFICER_CLUB_STORY_03'],
    [2, 'TROOPER_WP_OFFICER_CLUB_LISTENER_02'], [1, 'TROOPER_WP_OFFICER_CLUB_STORY_04']] }],
};

let groups = [], talking = 0;                            // one conversation at a time
export function voicesFor(room) { talking = 0; groups = (VOICES[room] ?? []).map((g) => ({ ...g, next: 0, wait: 1.5 + Math.random() * 2, busy: false })); }
export const speaks = (room, slot) => (VOICES[room] ?? []).some((g) => (typeof g.says === 'function' ? g.says() : g.says).some(([n]) => n === slot));

// What someone says when clicked. False if a line is being said already.
export function sayNow(p, name) {
  const id = line(name); if (talking > 0 || !id || !p) return false; talking = 1; const mine = groups;
  play(id, { at: () => [p.root.position.x, p.root.position.y + 1.5, p.root.position.z] }).then((v) => {
    if (mine !== groups) { v?.stop(0.1); return; } if (!v?.duration) return;
    talking = v.duration + 0.5; if (SAID[name]) speak(p, SAID[name], (at) => overName(p, at), () => mine === groups && !v.stopped);
  });
  return true;
}

const near = { x: 0, y: 0, z: 0 };                       // where the player is
const HEAR = 13;                                         // metres at which people start talking
let around = [], told = () => {};
// Whoever's computer begins a line tells the others in the room, so that all hear the same one at the same time. f(group, line)
export const onLine = (f) => { told = f; };
const lines = (g) => { if (typeof g.says === 'function') { const l = g.says(); if (l.length) g.says = l; else return []; } return g.says; };
const close = (p) => Math.hypot(p.root.position.x - near.x, p.root.position.z - near.z) <= HEAR && Math.abs(p.root.position.y - near.y) <= 5;
function begin(g, n, own) {
  const [slot, name] = g.says[n], p = around.find((x) => x.slot === slot), id = line(name);
  if (!p || !id || !close(p)) { g.wait = 0.5; return; }
  g.busy = true; g.now = n; const mine = groups;
  play(id, { at: () => [p.root.position.x, p.root.position.y + 1.5, p.root.position.z] }).then((v) => {
    if (mine !== groups) { v?.stop(0.1); return; }
    g.busy = false;
    if (!v?.duration) { g.wait = 1; g.now = -1; return; }  // sound not switched on yet: try the same line again
    if (own) told(groups.indexOf(g), n);
    if (SAID[name]) speak(p, SAID[name], (at) => overName(p, at),
      () => mine === groups && !v.stopped && Math.hypot(p.root.position.x - near.x, p.root.position.z - near.z) < HEAR + 5);
    p.speak = v.duration; talking = v.duration + 1.5; pause(g, n, v.duration);
  });
}
function pause(g, n, long) { g.next = (n + 1) % g.says.length; g.wait = long + (g.script && g.next ? 0.35 : 18 + Math.random() * 16); }
// Another player's computer began a line.
export function lineBegun(i, n) {
  const g = groups[i]; if (!g || !lines(g)[n] || g.busy || (g.now === n && g.wait > 0 && g.next === (n + 1) % g.says.length)) return;
  if (talking > 1.5 && !g.script) return pause(g, n, 0); begin(g, n, false);
}
export function updateVoices(dt, feet, people) {
  talking -= dt; near.x = feet.x; near.y = feet.y; near.z = feet.z; around = people;
  for (const g of groups) {
    if (g.busy || (g.wait -= dt) > 0 || (talking > 0 && !(g.script && g.next)) || groups.some((o) => o.busy)) continue;
    if (!lines(g).length) { g.wait = 1; continue; }
    begin(g, g.next, true);
  }
}
