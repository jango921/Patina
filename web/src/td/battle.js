// The rules of Republic Defender, without any graphics: also runs in Node, see tools/sim-td.mjs.
// How the original's server worked its fights out is not in the files; what is known (energy from destroyed droids, five ranks, selling, shields that ion weapons
// break, air and ground targets, power-ups, specials, lives) is kept, and so is what a recording of the first stage shows: one clock for all waves, which starts
// with the first turret, droids in formation, five points per energy received, two bolts at a time, a beam that grows. The rest of the arithmetic is ours.
import { BEAM, DROIDS, POINTS, POWERUPS, SELL, TOWERS, rankOf, startOf, topRank, toughness, wavesOf } from './stage.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Battle {
  // n: number of the stage; place: its file from assets/td/ (slots [x, y, z, yaw] and routes [[x, z], ...]); special: one of SPECIALS or null
  // tell(event, thing): build, upgrade, sell, spawn, shoot, hit, lock, stun, death, leak, wave, drop, take, strike, end
  constructor(n, place, tell = () => {}, special = null, tough = undefined) {
    const start = startOf(n);
    Object.assign(this, { n, tell, special, start, slots: place.slots, tough, waves: wavesOf(n), energy: start.energy, earned: start.energy, lives: start.lives, wave: 0, running: false, over: null,
      droids: [], turrets: [], shots: [], drops: [], strikes: [], next: 0, clock: 0, count: 0, ids: 0, kills: 0, specialWait: 0, nextSpawn: 0 });
    this.groups = this.waves.flatMap((w, i) => w.map((g) => ({ ...g, wave: i + 1 })));      // wave: 0 until the first one sets off
    this.routes = place.routes.map((p) => {
      let at = 0;
      const legs = p.slice(1).map(([x, z], i) => { const [a, b] = p[i], length = Math.hypot(x - a, z - b), l = { x: a, z: b, dx: (x - a) / length, dz: (z - b) / length, length, at }; at += length; return l; });
      return { legs, length: at };
    });
  }
  along(route, d) {
    const { legs } = this.routes[route]; let l = legs[0];
    for (const x of legs) { if (x.at > d) break; l = x; }
    const k = Math.min(l.length, Math.max(0, d - l.at)); return { x: l.x + l.dx * k, z: l.z + l.dz * k, dx: l.dx, dz: l.dz };
  }
  get score() { return this.earned * POINTS; }
  gain(n) { this.energy += n; this.earned += n; }
  left(d) { return this.routes[d.route].length - d.d; }

  // ---- turrets ----
  at(slot) { return this.turrets.find((t) => t.slot === slot); }
  price(key) { return rankOf(key, 1).cost; }
  build(key, slot) {
    if (this.over || !this.slots[slot] || this.at(slot) || this.energy < this.price(key)) return null;
    this.energy -= this.price(key);
    const [x, y, z] = this.slots[slot], t = { key, slot, x, y, z, rank: 1, spent: this.price(key), cool: 1.8, tick: TOWERS[key].every ?? 0, target: null, held: 0, kills: 0 };   // the hatch opens and the turret rises: 1.8 seconds
    this.turrets.push(t); this.tell('build', t); this.begin(); return t;
  }
  stats(t) { return rankOf(t.key, t.rank); }
  better(t) { return t.rank < topRank(this.n) ? rankOf(t.key, t.rank + 1) : null; }
  upgrade(t) {
    const n = this.better(t); if (this.over || !n || this.energy < n.cost) return false;
    this.energy -= n.cost; t.spent += n.cost; t.rank++; t.cool = 4; t.target = null; t.held = 0; this.tell('upgrade', t); return true;
  }
  worth(t) { return Math.floor(t.spent * SELL); }
  sell(t) { if (this.over || !this.turrets.includes(t)) return; this.energy += this.worth(t); this.turrets.splice(this.turrets.indexOf(t), 1); this.tell('sell', t); }

  // ---- waves ----
  begin() { if (!this.running && !this.over) { this.running = true; this.tell('begin'); } }
  skip() { if (this.over) return; if (!this.running) return this.begin(); const g = this.groups[this.next]; if (g) this.clock = Math.max(this.clock, g.at); }      // straight to the next group
  send({ kinds, wave }) {                                  // a group sets off in rows, and stays together
    if (wave !== this.wave) { this.wave = wave; this.tell('wave', wave); }
    const wide = DROIDS[kinds[0]].row === 1 ? 1 : kinds.length === 4 ? 2 : DROIDS[kinds[0]].row, route = this.count++ % this.routes.length;
    const line = Math.min(...kinds.map((k) => DROIDS[k].speed));
    kinds.forEach((kind, i) => { const row = Math.floor(i / wide), abreast = Math.min(wide, kinds.length - row * wide); this.spawn(kind, route, -row * 3.2, (i % wide - (abreast - 1) / 2) * 1.8, line); });
  }
  spawn(kind, route, d, side = 0, speed = DROIDS[kind].speed) {
    const def = DROIDS[kind], k = toughness(this.n, this.wave - 1, this.tough), hp = Math.round(def.hp * k), shield = Math.round(def.shield * k);
    const x = { id: ++this.ids, kind, hp, max: hp, shield, maxShield: shield, route, d, side, speed, slow: 0, slowFor: 0, stun: 0, burn: 0, burnFor: 0, dead: false, ...this.along(route, d) };
    this.droids.push(x); this.tell('spawn', x); return x;
  }

  update(dt) {
    if (this.over) return;
    this.specialWait = Math.max(0, this.specialWait - dt);
    if (this.running) { this.clock += dt; while (this.groups[this.next]?.at <= this.clock) this.send(this.groups[this.next++]); }
    const wells = this.turrets.filter((t) => TOWERS[t.key].kind === 'slow').map((t) => ({ t, ...this.stats(t) }));
    const domes = this.droids.filter((d) => DROIDS[d.kind].aura);
    for (const d of this.droids) {
      const def = DROIDS[d.kind];
      if (d.slowFor > 0 && (d.slowFor -= dt) <= 0) d.slow = 0;
      d.stun = Math.max(0, d.stun - dt); if (d.burnFor > 0) { d.burnFor -= dt; this.#hurt(d, d.burn * dt, 1, d.burnBy); if (d.dead) continue; }
      const drag = Math.max(d.slow, ...wells.filter((w) => flat(w.t, d) <= w.range).map((w) => w.slow), 0) * (def.boss ? 0.5 : 1);
      d.pace = d.stun ? 0 : d.speed * (1 - drag); d.d += d.pace * dt; Object.assign(d, this.along(d.route, d.d));
      d.covered = !def.aura && domes.some((g) => flat(g, d) <= DROIDS[g.kind].aura);
      if (d.d >= this.routes[d.route].length) { d.dead = true; this.lives = Math.max(0, this.lives - def.hurts); this.tell('leak', d); }
    }
    for (const t of this.turrets) this.#work(t, dt);
    for (const s of this.shots) { s.t += dt; if (s.t >= s.time) { s.done = true; this.#land(s); } }
    for (const s of this.strikes) if ((s.t += dt) >= s.time) { s.done = true; this.tell('boom', s); for (const d of this.#near(s, s.splash)) { if (s.stun) d.stun = Math.max(d.stun, s.stun); this.#hurt(d, s.damage, 1.5); } }
    for (const p of this.drops) if ((p.t -= dt) <= 0) { p.done = true; this.tell('gone', p); }
    this.shots = this.shots.filter((s) => !s.done); this.strikes = this.strikes.filter((s) => !s.done); this.drops = this.drops.filter((p) => !p.done); this.droids = this.droids.filter((d) => !d.dead);
    if (this.lives <= 0) return this.#end(false);
    if (this.next === this.groups.length && !this.droids.length) this.#end(true);
  }
  #near(p, r) { return this.droids.filter((d) => !d.dead && d.d >= 0 && flat(d, p) <= r); }

  #work(t, dt) {
    const def = TOWERS[t.key], s = this.stats(t);
    t.cool -= dt;
    if (def.kind === 'income') { if (this.running && (t.tick -= dt) <= 0) { t.tick = s.every; this.gain(Math.round(s.energy)); this.tell('income', t); } return; }
    if (def.kind === 'stun') {
      if ((t.tick -= dt) > 0) return;
      const list = this.#near(t, s.range); if (!list.length) return;
      t.tick = s.every; for (const d of list) d.stun = Math.max(d.stun, s.stun * (DROIDS[d.kind].boss ? 0.4 : 1)); this.tell('stun', t); return;
    }
    if (!s.damage) return;
    // the droid closest to the end; cryo looks for ones it has not slowed yet, ion for ones with a shield
    let best = null, rank = -Infinity;
    for (const d of this.droids) {
      const air = !!DROIDS[d.kind].air; if (d.dead || d.d < 0 || (air ? !def.air : !def.ground) || flat(d, t) > s.range) continue;
      const v = -this.left(d) + (s.slow && !d.slow ? 1000 : 0) + (def.shields > 2 && d.shield > 0 ? 500 : 0) + (def.kind === 'beam' && d === t.target ? 2000 : 0); if (v > rank) { rank = v; best = d; }
    }
    const fresh = best !== t.target; t.target = best; if (fresh) t.held = 0;
    if (!best || t.cool > 0) return;
    const boost = 1 + Math.min(1, this.turrets.reduce((n, o) => n + (TOWERS[o.key].kind === 'boost' && flat(o, t) <= rankOf(o.key, o.rank).range ? rankOf(o.key, o.rank).boost : 0), 0));
    if (def.kind === 'beam') {                             // holds on to one droid
      if (!t.held) this.tell('lock', t);
      t.held += dt; const dps = s.damage * boost * Math.min(BEAM.most, 1 + t.held * BEAM.grow); best.burn = Math.max(best.burnFor > 0 ? best.burn : 0, dps * BEAM.burn); best.burnFor = BEAM.after; best.burnBy = t;
      return this.#hurt(best, dps * dt * (1 - BEAM.burn), s.shields, t);
    }
    t.shot = ((t.shot ?? 0) + 1) % (def.burst ?? 1); t.cool = t.shot ? 0.2 : 1 / s.rate - 0.2 * ((def.burst ?? 1) - 1);
    const time = Math.max(0.05, flat(best, t) / def.flight);
    // what is thrown is aimed at where the droid will be
    const spot = def.arc ? this.along(best.route, Math.min(this.routes[best.route].length, best.d + (best.pace ?? 0) * time)) : null;
    const shot = { from: t, key: t.key, rank: t.rank, target: best, spot, time, t: 0, ...s, damage: s.damage * boost };
    this.shots.push(shot); this.tell('shoot', shot);
  }
  #land(s) {
    const def = TOWERS[s.key], p = s.spot ?? s.target;
    const list = s.splash ? this.#near(p, s.splash).filter((d) => (DROIDS[d.kind].air ? def.air : def.ground)) : s.target.dead ? [] : [s.target];
    this.tell('hit', { ...s, x: p.x, z: p.z });
    for (const d of list) { if (s.slow) { d.slow = Math.max(d.slow, s.slow); d.slowFor = s.slowFor; } this.#hurt(d, s.damage, s.shields, s.from); }
  }
  #hurt(d, damage, ion, from = null) {
    if (d.dead) return;
    if (d.covered) damage *= 0.5;                          // ours: a shield generator halves what reaches the droids around it
    if (d.shield > 0) { const take = Math.min(d.shield, damage * ion); d.shield -= take; damage -= take / ion; }
    d.hp -= damage; if (d.hp > 0) return;
    d.dead = true; this.kills++; if (from) from.kills++;
    const def = DROIDS[d.kind], share = Math.min(1, this.turrets.reduce((n, t) => { const s = this.stats(t); return n + (s.share && flat(t, d) <= s.range ? s.share : 0); }, 0));
    d.pay = Math.round(def.pay * (1 + share)); this.gain(d.pay); this.tell('death', d);
    const lesson = this.n === 1 && this.kills === 4;       // the second stage explains power-ups with the first one, a thermal detonator
    if (this.n && (this.kills % 23 === 0 || lesson) && !this.over) { const kinds = Object.keys(POWERUPS), p = { kind: lesson ? 'thermal' : kinds[Math.floor(this.kills / 23 * 3) % kinds.length], x: d.x, z: d.z, t: 14 }; this.drops.push(p); this.tell('drop', p); }
  }

  // ---- power-ups and specials ---- take gives back a power-up that still has to be thrown somewhere
  take(p) {
    if (this.over || p.done) return null; p.done = true; this.drops.splice(this.drops.indexOf(p), 1); this.tell('take', p);
    const def = POWERUPS[p.kind]; if (def.energy) this.gain(def.energy); if (def.lives) this.lives += def.lives;
    return def.damage ? p.kind : null;
  }
  strike(def, x, z, time) { if (this.over) return; const s = { ...def, damage: def.damage * (1 + this.n * 0.16), x, z, t: 0, time }; this.strikes.push(s); this.tell('strike', s); }
  throwPower(kind, x, z) { this.tell('throw', kind); this.strike({ ...POWERUPS[kind], kind }, x, z, 0.6); }
  useSpecial(x, z) { if (!this.special || this.specialWait > 0 || this.over) return false; this.specialWait = this.special.wait; this.strike(this.special, x, z, 2); return true; }

  #end(won) { this.over = won ? 'won' : 'lost'; this.tell('end', won); }
}
