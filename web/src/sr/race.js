// The rules of a speeder bike race, without anything to look at: it runs in the browser and in node (tools/sim-sr.mjs).
// From the original client: boost pads add up. Each one that is ridden through takes one to the next of four steps, and the fourth is the great boost, during which the others have no effect; a step ends by itself, its speed fades away,
// and the count stays. From films (tools/sr-films.json): where the pads are, how fast one is, how long the rivals take, eight racers, two laps, score and pay. Ours: how the bike holds the road, and how the rivals move about.
export const RACERS = 8, LAPS = 2, APART = 4;              // m from one point of the line to the next
// speed in m/s, times in s; step: 1 to 4
export const TUNE = {
  top: 49, pull: 30, brake: 42, drag: 9, back: 12, turn: 1.25, slowTurn: 2.1, grip: 6, weight: 26, hover: 0.45,
  // from the films' speed gauge, and speeds from where the camera was. time: [at the rim of the pad, through its middle]
  steps: [null, { top: 56, pull: 36, time: [1.3, 2.5], fade: 6 }, { top: 57, pull: 36, time: [1.3, 3.8], fade: 6 }, { top: 58, pull: 38, time: [1.5, 4.3], fade: 6 }, { top: 63, pull: 45, time: [2.3, 5], fade: 6 }], slow: { top: 31, pull: 19, time: [0.7, 1.1], fade: 14 },
  pad: 4.3, rest: 4,                                      // m from the middle of a pad that count; s until one that was used is there again
  body: 1.6, side: 1.4, long: 3.6,                        // m: how far off walls the bike stays, and half its width and length to other bikes
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// The line round the track: where is a point on it, and where is a distance
export class Line {
  constructor(points) { this.p = points; this.n = points.length; this.at = [0]; for (let i = 0; i < this.n; i++) { const a = points[i], b = points[(i + 1) % this.n]; this.at.push(this.at[i] + Math.hypot(b[0] - a[0], b[2] - a[2])); } this.long = this.at[this.n]; }
  // the nearest place within a few points of i; i null: anywhere. Heights count, as some tracks cross over themselves.
  find(x, y, z, i = null, out = {}) {
    let best = Infinity; const from = i === null ? 0 : i - 10, to = i === null ? this.n - 1 : i + 14;
    for (let k = from; k <= to; k++) {
      const j = ((k % this.n) + this.n) % this.n, a = this.p[j], b = this.p[(j + 1) % this.n], dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1, u = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l, 0, 1), ex = x - a[0] - dx * u, ez = z - a[2] - dz * u, ey = Math.max(0, Math.abs(y - a[1] - (b[1] - a[1]) * u) - 6), d = ex * ex + ez * ez + ey * ey * 9;
      if (d < best) { best = d; out.i = j; out.s = this.at[j] + Math.sqrt(l) * u; out.off = (ez * dx - ex * dz) / Math.sqrt(l); out.tx = dx / Math.sqrt(l); out.tz = dz / Math.sqrt(l); }
    }
    out.far = Math.sqrt(best); return out;
  }
  // the place s metres round, side metres to the right
  spot(s, side = 0, out = {}) {
    s = ((s % this.long) + this.long) % this.long; let i = Math.min(this.n - 1, Math.floor(s / this.long * this.n)); while (this.at[i] > s) i--; while (this.at[i + 1] < s) i++;
    const P = (k) => this.p[((k % this.n) + this.n) % this.n], a = P(i), b = P(i + 1), u = (s - this.at[i]) / (this.at[i + 1] - this.at[i] || 1), c = P(i - 1), d = P(i + 2), t0x = b[0] - c[0], t0z = b[2] - c[2], t1x = d[0] - a[0], t1z = d[2] - a[2], tx = t0x + (t1x - t0x) * u, tz = t0z + (t1z - t0z) * u, l = Math.hypot(tx, tz) || 1;
    out.i = i; out.tx = tx / l; out.tz = tz / l; out.x = a[0] + (b[0] - a[0]) * u - out.tz * side; out.y = a[1] + (b[1] - a[1]) * u; out.z = a[2] + (b[2] - a[2]) * u + out.tx * side; out.left = Math.min(a[3], b[3]); out.right = Math.min(a[4], b[4]); return out;
  }
}

const seeded = (n) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// A way of its own from the grid to the track (the first one on Coruscant has one): points in metres
class Lane {
  constructor(p) { this.p = p; this.at = [0]; for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2])); this.long = this.at[p.length - 1]; }
  spot(s, side = 0) { let i = 0; while (i < this.p.length - 2 && s > this.at[i + 1]) i++; const a = this.p[i], b = this.p[i + 1], l = this.at[i + 1] - this.at[i], u = (s - this.at[i]) / l, tx = (b[0] - a[0]) / l, tz = (b[2] - a[2]) / l; return { x: a[0] + (b[0] - a[0]) * u - tz * side, y: a[1] + (b[1] - a[1]) * clamp(u, 0, 1), z: a[2] + (b[2] - a[2]) * u + tx * side, tx, tz }; }
}

export class Race {
  // track: { line, finish (m round), pads: [{ p, slow }], times: seconds of the rivals, fastest first }; tell(event)
  constructor(track, walls, { challenge = null, seed = Date.now(), tell = () => {}, tune = TUNE } = {}) {
    this.walls = walls; this.T = tune; this.tell = tell; this.random = seeded(seed); const line = this.line = new Line(track.line); this.finish = Array.isArray(track.finish) ? line.find(...track.finish).s : track.finish; this.laps = LAPS; this.time = 0; this.running = false; this.challenge = challenge; this.over = false;
    const own = challenge && track.more?.[challenge]; this.pads = (own ?? track.pads).map((d) => ({ x: d.p[0], y: d.p[1], z: d.p[2], slow: challenge === 'overdrive' ? false : challenge === 'dampened' ? true : !!d.slow, off: 0, used: new Set() }));
    for (const d of this.pads) { const f = line.find(d.x, d.y, d.z); d.s = f.s; d.side = f.off; }
    this.g = {}; this.h = {}; this.f = {}; this.racers = [];
    // the grid: four rows of two, the player last, on the right; about as the films show it
    const grid = track.grid ?? [[81, 0], [81, -16], [54, 0], [54, -16], [27, 0], [27, -16], [2, -16]], order = track.times.map((t, i) => i).sort(() => this.random() - 0.5);
    this.lane = track.lane ? new Lane(track.lane) : null; const start = track.start ?? 110;                     // it stands beyond the line: the first lap is that much shorter
    for (let k = 0; k < RACERS; k++) {
      const me = k === RACERS - 1, [ahead, side] = me ? [0, 0] : grid[k], q = line.spot(this.finish + start + ahead, 0), room = clamp(side, -q.left + 2.5, q.right - 2.5), w = line.spot(this.finish + start + ahead, room);
      this.racers.push({ id: k, me, x: w.x, y: this.seat(w.x, w.y, w.z), z: w.z, yaw: Math.atan2(w.tx, w.tz), v: 0, slip: 0, vy: 0, air: false, cap: this.T.top, chain: 0, boost: 0, step: 0, super: false, lean: 0, tilt: 0, i: w.i, s: start + ahead, gone: start + ahead, side: room, lap: 1, place: k + 1, end: null, hits: 0, wrong: 0, lost: 0,
        ...(!me && { goal: track.times[order[k]] * (1 + (this.random() - 0.5) * 0.02), want: room, pick: 0, wave: this.random() * 7, pace: 1 }) });
    }
    if (this.lane) for (const r of this.racers) { const [ahead, side] = r.me ? [0, 0] : grid[r.id]; r.way = ahead; r.off = side; const w = this.lane.spot(ahead, side), f = line.find(w.x, w.y, w.z); Object.assign(r, { x: w.x, y: this.seat(w.x, w.y, w.z), z: w.z, yaw: Math.atan2(w.tx, w.tz), i: f.i, side: f.off }); r.s = r.gone = ((f.s - this.finish) % line.long + 1.5 * line.long) % line.long - line.long / 2; }
    this.me = this.racers[RACERS - 1]; this.sort();
  }
  seat(x, y, z) { const g = this.walls.ground(x, y, z, 3, this.g); return (g.y > -1e8 ? g.y : y) + this.T.hover; }
  start() { this.running = true; }
  // input: { gas, brake, turn: -1 (left) to 1 }
  step(dt, input) {
    if (this.running) this.time += dt; for (const d of this.pads) if (d.off > 0) d.off -= dt;
    for (const r of this.racers) { if (r.me && r.end === null) this.ride(r, dt, this.running ? input : NONE); else if (!r.me || r.end !== null) this.follow(r, dt); this.boosts(r, dt); }
    this.knock(); if (this.running) this.sort();
  }

  // ---- the player ----
  ride(r, dt, input) {
    const { T, walls } = this, e = Math.exp, b = r.step > 0 ? T.steps[r.step] : r.step < 0 ? T.slow : null;
    // what the top speed is now: at once more, slowly back
    const top = b ? b.top : T.top; if (r.step < 0 || top > r.cap) r.cap = r.step < 0 ? Math.max(top, r.cap - T.slow.pull * dt) : top; else r.cap = Math.max(top, r.cap - (r.fade ?? 6) * dt);
    if (input.gas) { const pull = b && r.step > 0 ? b.pull : T.pull; r.v += pull * dt * clamp((r.cap - r.v) / 12, 0, 1); } else if (!input.brake) r.v -= Math.sign(r.v) * Math.min(Math.abs(r.v), T.drag * dt);
    if (input.brake) r.v = r.v > 0 ? Math.max(r.v - T.brake * dt, -1) : Math.max(r.v - T.pull * dt, -T.back); if (r.v > r.cap) r.v = Math.max(r.cap, r.v - T.pull * 2 * dt);
    const want = clamp(input.turn, -1, 1); r.lean += (want - r.lean) * (1 - e(-7 * dt)); const rate = T.slowTurn + (T.turn - T.slowTurn) * clamp(Math.abs(r.v) / T.top, 0, 1), turned = -r.lean * rate * clamp(r.v / 8, -1, 1) * (r.air ? 0.5 : 1) * dt; r.yaw = wrap(r.yaw + turned);
    r.slip = clamp(r.slip + Math.sin(turned) * r.v, -18, 18) * e(-T.grip * dt); const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw); let vx = fx * r.v - fz * r.slip, vz = fz * r.v + fx * r.slip;
    let x = r.x + vx * dt, z = r.z + vz * dt; const y = r.y + 0.7;
    // walls: felt all round, a little over the ground
    let hit = 0, side = 0; r.scrape = Math.max(0, (r.scrape ?? 0) - dt);
    for (let n = 0; n < 3; n++) {
      let deep = 0, nx = 0, nz = 0; for (let a = 0; a < 12; a++) { const w = r.yaw + a * Math.PI / 6, l = T.body * (a === 0 ? 1.7 : a === 6 ? 1.5 : 1), dx = Math.sin(w) * l, dz = Math.cos(w) * l, h = walls.ray(x, y, z, dx, 0, dz, false, this.h); if (h.t < 1) { const d = (1 - h.t) * Math.abs(dx * h.nx + dz * h.nz); if (d > deep) { const q = Math.hypot(h.nx, h.nz) || 1; deep = d; nx = h.nx / q; nz = h.nz / q; } } }
      if (!deep) break; x += nx * (deep + 0.01); z += nz * (deep + 0.01); const into = -(vx * nx + vz * nz);
      if (into > 0) { vx += nx * into * 1.25; vz += nz * into * 1.25; const keep = 1 - clamp(into / 70, 0, 0.6); vx *= keep; vz *= keep; hit = Math.max(hit, into); side = nx * fz - nz * fx; r.v = vx * fx + vz * fz; r.slip = vz * fx - vx * fz; }
    }
    // never through a wall, whatever pushed it
    { const dx = x - r.x, dz = z - r.z, h = walls.ray(r.x, y, r.z, dx, 0, dz, false, this.h); if (h.t < 1) { x = r.x; z = r.z; r.v *= 0.5; r.slip = 0; } }
    if (hit > 1) { const first = r.scrape <= 0; r.scrape = 0.25; r.yaw = wrap(r.yaw + clamp(side, -1, 1) * clamp(hit / 40, 0, 0.12)); if (first || hit > 9) this.tell({ t: 'hit', r, hard: hit, side, x: x - 0, y: r.y, z }); }
    this.settle(r, x, z, dt);
    const f = this.line.find(r.x, r.y, r.z, r.i, this.f); if (f.far > 55) { const g = this.line.find(r.x, r.y, r.z, null, {}); if (g.far < 25 && Math.abs(this.ahead(g.s, r)) < 150) Object.assign(f, g); } this.moved(r, f, dt);
    const along = (vx * f.tx + vz * f.tz), wrong = along < -4; r.wrong = wrong ? r.wrong + dt : 0; if (!!r.turned !== r.wrong > 0.7) { r.turned = r.wrong > 0.7; this.tell({ t: 'wrong', on: r.turned }); }
    // off the track, or under it: put back after a second, or three where one could still ride out (both ours)
    const q = this.line.p[f.i]; r.lost = f.far > (this.lane && r.lap === 1 && r.gone < 200 ? 130 : 70) || r.y < q[1] - 30 || !(r.y > -1e6) ? r.lost + dt : f.far < 70 && r.y < q[1] - 8 ? r.lost + dt / 3 : 0; if (r.lost > 1) this.reset(r);
  }
  ahead(s, r) { const L = this.line.long, now = ((this.finish + r.gone) % L + L) % L; return ((s - now) % L + 1.5 * L) % L - L / 2; }
  moved(r, f) { r.i = f.i; r.side = f.off; r.gone += this.ahead(f.s, r); this.count(r); }
  count(r) { const lap = clamp(Math.floor(r.gone / this.line.long) + 1, 1, this.laps); if (lap > r.lap) { r.lap = lap; this.tell({ t: 'lap', r, lap }); } if (r.end === null && r.gone >= this.laps * this.line.long) { r.end = r.me ? this.time : Math.max(0, r.goalEnd ?? this.time); if (r.me) Object.assign(r, { want: r.side, wave: 0, goal: null }); this.tell({ t: 'end', r, time: r.end }); } }
  reset(r) { const q = this.line.spot(this.finish + r.gone); Object.assign(r, { x: q.x, y: this.seat(q.x, q.y, q.z), z: q.z, yaw: Math.atan2(q.tx, q.tz), v: 0, slip: 0, vy: 0, air: false, lost: 0, step: 0, boost: 0, cap: this.T.top, i: q.i }); this.tell({ t: 'reset', r }); }
  // on the ground, or in the air over it
  settle(r, x, z, dt) {
    const { T, walls } = this, g = walls.ground(x, r.y, z, r.air ? 1.2 : 2.2, this.g), floor = g.y + T.hover, before = r.y; r.x = x; r.z = z; r.kind = g.kind || r.kind;
    if (!(g.y > -1e8)) { r.air = true; r.vy -= T.weight * dt; r.y += r.vy * dt; return; }
    const fall = r.y + (r.vy - T.weight * dt) * dt;
    if (fall > floor + 0.02) { r.vy -= T.weight * dt; r.y = fall; r.air = r.y > floor + 0.5; }
    else { if (r.air && r.vy < -14) this.tell({ t: 'land', r, hard: -r.vy }); r.air = false; r.y = Math.max(floor, before + Math.min(0, (floor - before))); r.vy = clamp((r.y - before) / dt, -30, 22); }
    const nose = (d) => { const q = walls.ground(x + Math.sin(r.yaw) * d, r.y, z + Math.cos(r.yaw) * d, 2.5, this.h2 ??= {}); return q.y > floor - 6 ? q.y : floor - T.hover; }, tilt = r.air ? clamp(-Math.atan2(r.vy, Math.max(20, r.v)), -0.4, 0.5) : -Math.atan2(nose(2.5) - nose(-2.5), 5), bank = r.air ? 0 : Math.atan2(g.nx * Math.cos(r.yaw) - g.nz * Math.sin(r.yaw), g.ny);
    const k = 1 - Math.exp(-9 * dt); r.tilt += (tilt - r.tilt) * k; r.bank = (r.bank ?? 0) + (bank - (r.bank ?? 0)) * k;
  }

  // ---- the others ---- along the line, each at the pace that brings it home at its time: slower in the bends, drifting from side to side, and through pads on its way
  follow(r, dt) {
    const L = this.line.long, total = this.laps * L, { T } = this, q = this.line.spot(this.finish + r.gone, 0, this.q ??= {}), near = this.line.spot(this.finish + r.gone + 14, 0, this.q2 ??= {}), far = this.line.spot(this.finish + r.gone + 34, 0, this.q3 ??= {});
    const bend = Math.abs(wrap(Math.atan2(far.tx, far.tz) - Math.atan2(q.tx, q.tz))), ease = clamp(1.08 - bend * 0.42, 0.62, 1.08); let to = 0;
    if (r.end !== null && r.gone > total) to = Math.max(0, (total + 260 - r.gone) * 0.5); else if (this.running) {
      const mean = total / (r.goal - 1.6); r.pace += ((total - r.gone) / Math.max(1.5, r.goal - this.time) / mean - r.pace) * Math.min(1, dt); to = mean * clamp(r.pace, 0.75, 1.3) * ease / 0.985 * (r.step > 0 ? 1.06 : r.step < 0 ? 0.9 : 1); }
    to = Math.min(to, 75); r.v += clamp(to - r.v, -24 * dt, (r.step > 0 ? 30 : 17) * dt); if (r.end !== null && r.v < 0.4 && to < 0.4) r.v = 0;
    // where to go: the next pad that is worth it, past one that is not, else its own way
    if ((r.pick -= dt) <= 0 && r.end === null) { r.pick = 0.5; let best = null; for (const d of this.pads) { const a = this.ahead(d.s, r); if (a > 12 && a < 90 && d.side > -near.left && d.side < near.right) { const c = a / 30 + Math.abs(d.side - r.side) / 6; if (!best || c < best.c) best = { c, d }; } } r.wave += 0.2; r.want = best ? (best.d.slow ? best.d.side + (r.side >= best.d.side ? 8 : -8) : best.d.side) : Math.sin(r.wave + r.id * 2) * 7; }
    const lo = -Math.min(q.left, near.left) + 2.4, hi = Math.min(q.right, near.right) - 2.4, want = lo > hi ? (lo + hi) / 2 : clamp(r.want, lo, hi), reach = clamp((want - r.side) * 1.2, -11, 11) * clamp(r.v / 30, 0, 1); r.drift = (r.drift ?? 0) + (reach - (r.drift ?? 0)) * Math.min(1, 4 * dt); r.side += r.drift * dt; if (lo <= hi) r.side = clamp(r.side, lo - 1, hi + 1);
    if (r.way !== undefined) return this.along(r, dt);
    r.gone += r.v * dt; if (r.end === null && r.gone >= total) r.goalEnd = this.time - (r.gone - total) / Math.max(1, r.v);
    const w = this.line.spot(this.finish + r.gone, r.side, this.q); r.i = w.i; if (r.v > 0.5) { const yaw = Math.atan2(w.tx, w.tz) - Math.atan2(r.drift, Math.max(12, r.v)) , d = wrap(yaw - r.yaw); r.yaw = wrap(r.yaw + d * Math.min(1, 8 * dt)); r.lean += (clamp(-d * 9, -1, 1) - r.lean) * Math.min(1, 5 * dt); } else r.lean *= 0.95;
    if (Math.abs(w.y + T.hover - r.y) > 9 && !r.air) r.y = w.y + T.hover; this.settle(r, w.x, w.z, dt); if (r.y < w.y - 12) { r.y = w.y + T.hover; r.vy = 0; } this.count(r);
  }

  // from the grid down its own way, closing in on the middle, until it is on the track
  along(r, dt) {
    const l = this.lane; r.way += r.v * dt; const w = l.spot(r.way, r.off * clamp(1 - r.way / l.long, 0, 1)), f = this.line.find(w.x, w.y, w.z, r.i, this.f), d = wrap(Math.atan2(w.tx, w.tz) - r.yaw); r.yaw = wrap(r.yaw + d * Math.min(1, 6 * dt)); r.lean += (clamp(-d * 5, -1, 1) - r.lean) * Math.min(1, 5 * dt);
    this.settle(r, w.x, w.z, dt); r.drift = 0; this.moved(r, f); if (r.way >= l.long) { r.way = undefined; r.want = r.side; }
  }

  // ---- pads ----
  boosts(r, dt) {
    const { T } = this; if (r.boost > 0 && (r.boost -= dt) <= 0) { const was = r.step; r.boost = 0; r.fade = (was > 0 ? T.steps[was] : T.slow).fade; r.step = 0; r.super = false; if (was) this.tell({ t: 'fade', r, step: was }); }
    if (r.end !== null || !this.running) return;
    for (const d of this.pads) {
      const near = (d.x - r.x) ** 2 + (d.z - r.z) ** 2 < T.pad * T.pad && Math.abs(d.y - 2.75 - r.y) < 5; if (!near) { d.used.delete(r.id); continue; } if (d.used.has(r.id) || d.off > 0) continue; d.used.add(r.id); const mid = 1 - Math.hypot(d.x - r.x, d.z - r.z) / T.pad, long = (t) => t[0] + (t[1] - t[0]) * mid;
      d.off = T.rest; d.used.clear(); d.used.add(r.id);
      if (d.slow) { if (!r.super) { r.step = -1; r.boost = long(T.slow.time); } this.tell({ t: 'pad', r, d, step: -1 }); continue; }
      r.chain = r.chain >= 4 ? 1 : r.chain + 1; if (r.super) { this.tell({ t: 'pad', r, d, step: 0 }); continue; }
      r.step = Math.max(r.step > 0 ? r.step : 0, r.chain); r.super = r.chain === 4; r.boost = Math.max(r.boost, long(T.steps[r.chain].time)); this.tell({ t: 'pad', r, d, step: r.chain });
    }
  }
  // ---- one bike against another ---- both are pushed aside
  knock() {
    const { T } = this, R = this.racers;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j], dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 49 || Math.abs(a.y - b.y) > 2.5) continue; const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), long = dx * fx + dz * fz, wide = dx * -fz + dz * fx, gap = T.side * 2 - Math.abs(wide); if (gap <= 0 || Math.abs(long) > T.long * 1.9) continue;
      const s = Math.sign(wide) || 1, part = (r, way) => { if (r.me && r.end === null) { const x = r.x - fz * way * gap * 0.5, z = r.z + fx * way * gap * 0.5, h = this.walls.ray(r.x, r.y + 0.7, r.z, x - r.x, 0, z - r.z, false, this.h); if (h.t > 1) { r.x = x; r.z = z; } r.slip += way * 2; } else { r.side += way * gap * 0.5; r.drift = (r.drift ?? 0) + way * 2; } }; part(a, -s); part(b, s);
      const me = a.me ? a : b.me ? b : null; if (me && !(me.bumped > this.time - 0.6)) { me.bumped = this.time; const speed = Math.abs(a.v - b.v) + 4; if (me === a ? long > T.long : long < -T.long) me.v *= 0.93; this.tell({ t: 'hit', r: me, hard: Math.min(14, speed), side: me === a ? -s : s, bike: true, x: (a.x + b.x) / 2, y: me.y, z: (a.z + b.z) / 2 }); }
    }
  }
  sort() { const l = [...this.racers].sort((a, b) => (a.end !== null && b.end !== null ? a.end - b.end : a.end !== null ? -1 : b.end !== null ? 1 : b.gone - a.gone)); l.forEach((r, i) => { r.place = i + 1; }); this.order = l; }
  // Everybody's time, as the list at the end shows it: who is still on the way gets the time he would need.
  results() { return [...this.racers].map((r) => ({ r, time: r.end ?? Math.max(this.time + 0.5 + (this.laps * this.line.long - r.gone) / 50, r.goal ?? 0) })).sort((a, b) => a.time - b.time); }
}
const NONE = { gas: false, brake: false, turn: 0 };
// Score and pay, as every result screen in the films shows them: 600000 less one for each thousandth of a second, and 200, 175 or 150 credits for the first three, who have won.
export const scoreOf = (time) => Math.max(0, 600000 - Math.round(time * 1000)), payOf = (place) => [200, 175, 150][place - 1] ?? 0;
