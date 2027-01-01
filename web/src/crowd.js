// The rooms' visitors (visitors.js): groups that talk among themselves and people who walk about. Models and animations are the game's own;
// that they are here, their ways and who talks when are our choice.
// Everybody sees them do the same: who does what in which minute follows from the server's clock (shared.js), who walks where from walkers.js.
import { dice, now } from './shared.js';
import { STEP, TALK, Walkers, turnTo } from './walkers.js';

const TURN = 3.2, FADE = 0.35; export const BLOCK = 60;  // seconds planned at a time; each begins and ends standing
let groups = new Map(), walkers = [], floorAt = null, room = null, walk = null;
export function emptyHall(id) { groups = new Map(); walkers = []; room = id; walk = null; }

// more.chat: name of his group; more.way: [[x, z, seconds to stay, look toward x, z], ...], gone round and round; more.beside / more.behind: whose company he keeps
export function join(p, more, floor) {
  floorAt = floor; p.yaw = p.home = p.root.rotation.y;
  if (more.chat) { const g = groups.get(more.chat) ?? { name: more.chat, all: [], block: -1 }; g.all.push(p); g.all.sort((a, b) => a.slot - b.slot); groups.set(more.chat, g); p.group = g; }
  if (more.way || more.beside || more.behind) {
    walk ??= new Walkers(room, Math.floor(now() / STEP)); p.walk = walk.list.find((w) => (more.id ? w.id === more.id : w.beside === more.beside && w.behind === more.behind)); p.shown = { x: 0, z: 0, look: 0, y: p.root.position.y }; walkers.push(p);
  }
}
// What the server says about where they are. From where they were seen they go over to it gently.
export function setWalkers(s) {
  if (!walk || s?.who?.length !== walk.list.length) return;
  const was = walkers.map((p) => [p.walk.x, p.walk.z]), feet = walk.around ?? []; walk.set(s); walk.until(Math.floor(now() / STEP), feet); walk.old = null;
  walkers.forEach((p, i) => { const x = was[i][0] - p.walk.x + p.shown.x, z = was[i][1] - p.walk.z + p.shown.z, far = Math.hypot(x, z) > 3; p.shown.x = far ? 0 : x; p.shown.z = far ? 0 : z; });
}

// Where his standing clip is at that time, for everybody alike.
export const idleAt = (p, t) => { const long = p.act.idle?.getClip().duration || 1; return ((t + (p.off ?? 0)) % (long / p.mixer.timeScale)) * p.mixer.timeScale; };
// Changes over to another clip, `into` seconds after its start.
export function enact(p, name, into) {
  const next = p.act[name], was = p.act[p.now]; if (!next) return false;
  if (p.ball?.owed) { p.mixer.update(p.ball.owed); p.ball.owed = 0; }
  next.reset().play(); next.time = into % next.getClip().duration; if (was && was !== next) next.crossFadeFrom(was, FADE);
  p.now = name; p.time = next.time; return true;
}
// Something only a click brings about: for as long as it takes, the plan waits.
export function force(p, name) { if (p.now !== 'idle' || !enact(p, name, 0)) return false; p.time = -1; p.forced = now() + p.act[name].getClip().duration - FADE; return true; }
export function greet(p, feet) { if (!force(p, 'wave')) return false; p.toward = Math.atan2(feet.x - p.root.position.x, feet.z - p.root.position.z); return true; }

// One speaks at a time. When he is done someone may nod or laugh, then another goes on. Planned for a whole block.
function converse(g, b) {
  const roll = dice(room, g.name, b), until = new Map(); let t = roll() * 3, last = null, answered = true; g.plan = new Map(g.all.map((p) => [p, []]));
  const add = (p, name) => { const len = (p.act[name]?.getClip().duration ?? 0) - FADE; if (len <= 0 || t + len > BLOCK) return Math.max(0, len); g.plan.get(p).push({ at: t, name, len }); until.set(p, t + len); return len; };
  while (t < BLOCK) {
    const others = g.all.filter((p) => p !== last && (until.get(p) ?? 0) <= t);
    if (last && !answered) {
      answered = true; const r = roll(); for (const p of others) if (roll() < 0.7) add(p, r < 0.3 ? 'laugh' : 'nod');
      t += r < 0.3 ? 3 + roll() * 2 : 1 + roll() * 1.5; continue;
    }
    const p = others[Math.floor(roll() * others.length)]; if (!p) { t += 0.5; continue; }
    const len = add(p, 'talk'); last = p; answered = false; t += len + 0.3 + roll();
  }
}
export function saysIn(p, b) { const g = p.group; if (g.block !== b || g.size !== g.all.length) { g.block = b; g.size = g.all.length; converse(g, b); } return g.plan.get(p); }

function stroll(p, dt, part) {
  const w = p.walk, s = p.shown, at = p.root.position, old = walk.old?.get(w) ?? w, ease = Math.exp(-3 * dt); s.x *= ease; s.z *= ease;
  at.x = old.x + (w.x - old.x) * part + s.x; at.z = old.z + (w.z - old.z) * part + s.z; p.yaw = turnTo(p.yaw, w.yaw, TURN * 2 * dt); p.root.rotation.y = p.yaw;
  if (w.v > 0.08) {
    if (p.now !== 'walk') { p.forced = 0; enact(p, 'walk', 0); }
    if (p.act.walk) p.act.walk.timeScale = Math.max(0.35, w.v / w.pace);
    if ((s.look -= dt) < 0) { s.look = 0.12; s.y = floorAt(at.x, at.y + 1, at.z) ?? s.y; }
    at.y += (s.y - at.y) * Math.min(1, dt * 12);
  } else if (!(p.forced > now())) { const does = w.talk > 0 && p.act.talk ? 'talk' : 'idle'; if (p.now !== does) enact(p, does, does === 'idle' ? idleAt(p, now()) : Math.max(0, TALK - w.talk)); }
}

// around: where the players are
export function updateCrowd(dt, around) {
  if (walk) {
    const t = now() / STEP, n = Math.floor(t); walk.around = around;
    if (n > walk.n) { walk.until(n - 1, around); walk.old = new Map(walk.list.map((w) => [w, { x: w.x, z: w.z }])); walk.until(n, around); }
    for (const p of walkers) stroll(p, dt, Math.min(1, t - n));
  }
  for (const g of groups.values()) for (const p of g.all) {     // whoever greeted the player turns back to his friends
    if (p.toward !== undefined && p.now !== 'wave') p.toward = undefined;
    p.root.rotation.y = p.yaw = turnTo(p.yaw, p.toward ?? p.home, TURN * dt);
  }
}
