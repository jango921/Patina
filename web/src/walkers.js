// The visitors who walk about (visitors.js), as places on the floor only: no models, so that the server can move them too (server/rooms.mjs).
// The server says every two seconds where they are; in between, and without a server, each computer goes on by itself with the same steps.
// Their ways, and how they step round people, are our choice.
import { VISITORS } from './visitors.js';
import { dice } from './shared.js';

export const STEP = 1 / 20, TALK = 4;                    // seconds
const TURN = 3.2, KEEP = 0.85;                           // radians a second; metres between two who walk side by side
// Metres a second at which the feet stay planted in each walking clip (measured). The rolling droids have none: ours.
const PACE = { HallWalkR2: 1.7, HallWalkMouse: 2.6, HallWalkGonk: 0.6, HallWalkPit: 0.8 }, MAN = 1.77, LADY = 1.71;
export const turnTo = (a, b, most) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + Math.max(-most, Math.min(most, d)); };
const moves = (more) => !!(more && (more.way || more.beside || more.behind));
export const hasWalkers = (room) => (VISITORS[room] ?? []).some((v) => moves(v[6]));
const KEPT = ['x', 'z', 'yaw', 'v', 'leg', 'stay', 'said', 'talk'];

export class Walkers {
  constructor(room, n) {
    this.room = room; this.n = n; const all = VISITORS[room] ?? [];                          // n: which step of the server's clock this is
    this.list = all.filter((v) => moves(v[6])).map(([name, x, z, lx, lz, , more]) => ({ ...more, friend: more.beside ?? more.behind, pace: PACE[name] ?? (/Female/.test(name) ? LADY : MAN), x, z, yaw: Math.atan2(lx - x, lz - z), v: 0, leg: 1, stay: 0, said: 0, talk: 0 }));
    this.still = all.filter((v) => v[6]?.chat).map(([, x, z]) => ({ x, z }));
  }
  state() { return { n: this.n, who: this.list.map((w) => KEPT.map((k) => Math.round(w[k] * 1000) / 1000)) }; }
  set({ n, who }) { this.n = n; this.list.forEach((w, i) => KEPT.forEach((k, j) => { w[k] = who[i]?.[j] ?? w[k]; })); }
  // up to step n; around: where the players are, [{ x, y, z }]. After a long sleep only the last ten seconds are walked.
  until(n, around = []) { if (n - this.n > 200) this.n = n - 200; while (this.n < n) { this.n++; this.list.forEach((w, i) => this.step(w, i, around)); } }
  step(w, i, around) {
    const dt = STEP, { list, still } = this, lead = w.friend && list.find((q) => q.id === w.friend), mate = lead || list.find((q) => q.beside && q.beside === w.id);
    let x, z, want; w.talk = Math.max(0, w.talk - dt);
    if (lead) {                                          // keeps his place next to or behind the other
      const s = Math.sin(lead.yaw), c = Math.cos(lead.yaw), on = (w.x - lead.x) * c - (w.z - lead.z) * s < 0 ? -1 : 1, side = w.beside ? KEEP * on : 0, back = w.beside ? 0 : 1.3;
      x = lead.x + c * side - s * back; z = lead.z - s * side - c * back;
      const ahead = (x - w.x) * s + (z - w.z) * c, off = Math.hypot(x - w.x, z - w.z);
      want = lead.v > 0.1 ? Math.max(0, Math.min(w.pace * 1.35, lead.v + ahead * 1.5)) : Math.hypot(lead.x - w.x, lead.z - w.z) > 1.6 ? Math.min(w.pace, off * 1.5) : 0;
      if (lead.v > 0.1) { x += s * 2; z += c * 2; }
    } else if (w.stay > 0) want = 0;
    else {
      const stop = w.way[w.leg]; [x, z] = stop; want = w.pace;
      if (Math.hypot(x - w.x, z - w.z) < (stop[2] ? 0.25 : 0.8)) { w.stay = (stop[2] ?? 0) * (0.7 + dice(this.room, this.n, i)() * 0.6); w.leg = (w.leg + 1) % w.way.length; w.said = 0; if (w.stay) want = 0; else [x, z] = w.way[w.leg]; }
    }
    if (want > 0) {
      let yaw = Math.atan2(x - w.x, z - w.z); const s = Math.sin(yaw), c = Math.cos(yaw);
      // Someone in the way: pass him on the right, slower when close.
      for (const q of [...around, ...list, ...still]) {
        if (q === w || q === lead || (q.friend && q.friend === w.id) || Math.abs(q.y ?? 0) > 2.5) continue;
        const dx = q.x - w.x, dz = q.z - w.z, front = dx * s + dz * c, side = dx * c - dz * s;
        if (front > 0 && front < 2.6 && Math.abs(side) < 0.95) { yaw -= 0.75 * (1 - front / 3.5) * (side < -0.35 ? -1 : 1); if (front < 1) want *= 0.5; }
      }
      w.yaw = turnTo(w.yaw, yaw, TURN * dt); want *= Math.max(0.15, Math.cos(yaw - w.yaw));
    } else {                                             // standing: looks at the view, or the two turn to each other and talk
      const stop = !lead && w.way[(w.leg + w.way.length - 1) % w.way.length], to = mate && !w.behind ? [mate.x, mate.z] : stop && stop[3] !== undefined ? [stop[3], stop[4]] : null;
      if (to && w.v < 0.3) w.yaw = turnTo(w.yaw, Math.atan2(to[0] - w.x, to[1] - w.z), TURN * 0.7 * dt);
      if (!lead && w.v < 0.05) {
        w.stay -= dt;
        if (mate && !w.talk && !mate.talk && w.stay > 2) { (w.said ? mate : w).talk = TALK; w.said = 1 - w.said; }
        if (mate && w.stay <= 0 && (w.talk || mate.talk)) w.stay = 0.1;
      }
    }
    w.v += Math.max(-3.5 * dt, Math.min(3 * dt, want - w.v));
    if (w.v <= 0.08) return;
    w.x += Math.sin(w.yaw) * w.v * dt; w.z += Math.cos(w.yaw) * w.v * dt;
    for (const q of [...list, ...still]) {               // nobody walks through anyone
      if (q === w) continue;
      const dx = w.x - q.x, dz = w.z - q.z, d = Math.hypot(dx, dz) || 0.01; if (d < 0.65) { const by = Math.min(0.65 - d, 2.4 * dt); w.x += dx / d * by; w.z += dz / d * by; }
    }
  }
}
