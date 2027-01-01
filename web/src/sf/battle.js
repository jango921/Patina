// The rules of Starfighter without any graphics. Everything is reckoned around the player's path: x metres ahead, y up, z to the right; only ships and turrets of the place itself have world positions.
// From the game's files: the paths, the ship's speeds, how fast each rank fires (StarfighterShip*.txt). From the recordings: 10 points a hit and 100 or 500 a kill times the multiplier, the multiplier's steps.
// OURS, not to be found anywhere: how much the enemies take, how much their shots hurt, how often they fire, the number of lives, how long the power-ups last.
import { Rail, add, dot, len, sub, toLocal, toWorld, unit } from './flight.js';

// bolt: the tracer model, trail and flash: the composite effects made for each ship (ActorCompositeEffectDefinitions.xml). The hyena, the rocket droids and what stands on the ground have no flash of their own there: they get the vulture's.
export const KINDS = {
  vulture: { model: 'Ship_VultureDroid', hp: 2, points: 100, size: 3.4, gun: 1, end: 1052, trail: 1048, flash: 1050, bolt: 'Big2_Vulture' },
  hyena: { model: 'Ship_HyenaBomber', hp: 4, points: 100, size: 5.5, gun: 1, end: 1305, trail: 1200, flash: 1050, bolt: 'Big2_Vulture', muzzle: [0, 0, 1.1] },
  tri: { model: 'Ship_TriFighter', hp: 3, points: 100, size: 3.6, gun: 1, end: 1052, trail: 1342, flash: 1343, bolt: 'Big2_Vulture' },
  rocket: { model: 'Ship_SuperBattleDroid', hp: 2, points: 100, size: 2.4, gun: 1, end: 1052, trail: 1405, flash: 1050, bolt: 'BattleDroid' },
  transport: { model: 'Ship_Droid', hp: 14, points: 500, size: 16, gun: 0, end: 1357 },
  turret: { model: 'Ship_CISFrigate01Turret', dead: 'Ship_CISFrigate01TurretDamaged', hp: 6, points: 500, size: 8, gun: 2, end: 1337, still: true, flash: 1329, bolt: 'Big2_FrigateTurret', muzzle: [-1, 7, 14.5] },
  ceiling: { model: 'Ship_CISFrigate01TurretCeiling', dead: 'Ship_CISFrigate01TurretCeilingDamaged', hp: 6, points: 500, size: 8, gun: 2, end: 1338, still: true, under: true, flash: 1330, bolt: 'Big2_FrigateTurret', muzzle: [-1, -7, 14.5] },
  cannon: { model: 'Ship_CISFrigate01Cannon', dead: 'Ship_CISFrigate01CannonDamaged', hp: 10, points: 500, size: 14, gun: 2, end: 1685, still: true, flash: 1310, bolt: 'Huge_FrigateCannon' },
  bigturret: { model: 'Ship_RecusantDestroyer_TurretLarge', dead: 'Ship_RecusantDestroyer_TurretLargeDamaged', hp: 6, points: 500, size: 8, gun: 2, end: 1664, still: true, flash: 1681, bolt: 'Big2_RecusantTurret', muzzle: [0, 7.25, 19] },
  hullgun: { model: 'Ship_MalevolenceTurretgun', dead: 'Ship_MalevolenceTurretgunDamaged', hp: 8, points: 500, size: 14, gun: 2, end: 1067, still: true, bolt: 'Big2_FrigateTurret' },
  hullgun2: { model: 'Ship_MalevolenceTurretgun2', dead: 'Ship_MalevolenceTurretgun2Damaged', hp: 8, points: 500, size: 14, gun: 2, end: 1067, still: true, bolt: 'Big2_FrigateTurret' },
  deck: { model: 'Ship_SuperBattleDroid', hp: 2, points: 100, size: 3, gun: 1, end: 1052, still: true, flash: 1050, bolt: 'BattleDroid' },
  mtt: { model: 'SF_OrtoPlutonia_MTT', hp: 12, points: 500, size: 16, gun: 2, end: 1264, still: true, ground: true, flash: 1050, bolt: 'Big2_Vulture' },
  aat: { model: 'Ship_AAT', hp: 6, points: 500, size: 4, gun: 2, end: 1264, still: true, ground: true, flash: 2041, bolt: 'Big2_Vulture', muzzle: [0, 2, 4.4] },
  spider: { model: 'Char_HomingSpiderDroid', hp: 6, points: 500, size: 6, gun: 2, end: 1264, still: true, ground: true, flash: 2359, bolt: 'Big2_Vulture', muzzle: [0, 5, 1.6] },
  hanging: { model: 'Char_HomingSpiderDroid', hp: 6, points: 500, size: 6, gun: 2, end: 1264, still: true, under: true, flash: 2359, bolt: 'Big2_Vulture', muzzle: [0, 5, 1.6] },          // head down from a bridge
  walker: { model: 'Char_SuperBattleDroid', live: true, hp: 1, points: 100, size: 1.8, gun: 1, end: 1052, still: true, ground: true, flash: 1050, bolt: 'BattleDroid', muzzle: [0.5, 1.4, 0.8] },          // marching
  stap: { model: 'Ship_STAPBattleDroid', hp: 1, points: 100, size: 2, gun: 1, end: 1052, still: true, ground: true, flash: 1050, bolt: 'BattleDroid', muzzle: [0, 1.2, 0.8] },
  grievous: { model: 'Ship_Belbullab', hp: 420, points: 5000, size: 5, gun: 3, end: 1265, boss: true, name: 'General Grievous', trail: 1340, flash: 1341, bolt: 'Big2_Belbullab', muzzle: [0, 0.437, 7.4] },
  dooku: { model: 'Ship_Dooku', hp: 420, points: 5000, size: 6, gun: 3, end: 1265, boss: true, name: 'Dooku', trail: 1584, flash: 1629, bolt: 'Big2_Belbullab' },
};
// where guns sit on a bare Separatist frigate: taken from Ship_CISFrigate01wGuns, the same ship with its guns modelled on ([kind, x, y, z, way it faces])
const pair = (kind, x, y, z) => [[kind, x, y, z, Math.PI / 2], [kind, -x, y, z, -Math.PI / 2]];
export const MOUNTS = {
  frigate: [...[[79.3, 103.3], [73.6, 151.7], [66.5, 195.8], [57.3, 237.3], [44.9, 274.9], [33.5, 303.8]].flatMap(([x, z]) => pair('turret', x, -13.3, z)), ...[[25.2, 93.1], [24.6, 113.9], [24.2, 133.5], [23.4, 154], [22.6, 173.9]].flatMap(([x, z]) => pair('ceiling', x, -23.2, z)), ['cannon', 0, -20.5, 222.4, 0]],
  // and on the bare Recusant, from Ship_RecusantDestroyer
  recusant: [[8.9, 92.8, -114.8], [10.5, 95.4, -61.1], [14.5, 95.5, -37.1], [7, 95.4, -19.3], [14.2, 63.7, 97.4], [14.2, 63.7, 116.7], [9.5, 63.6, 130.7], [9.5, 63.6, 147.8], [12.9, 63.6, 165.4], [3.9, 53.2, 197.5], [11.6, 51.2, 221.1], [11.5, 50.5, 261.8]].flatMap(([x, y, z]) => pair('bigturret', x, y, z)),
};
const DECK = (z, x) => [x, 34 - Math.max(0, z - 100) * 0.05, z];                          // the foredeck of Ship_RepublicDestroyer
// a point of a ship under way, in the world
// how a friend lies: along its way, or level where it only drifts
export function lie(o) { const h = o.path.frame(Math.min(o.age, o.path.time - 0.6), 0.6); if (!o.level) return h; const [a, , c] = o.yaw === undefined ? h.ahead : [Math.sin(o.yaw), 0, Math.cos(o.yaw)], l = Math.hypot(a, c) || 1; return { ...h, ahead: [a / l, 0, c / l], up: [0, 1, 0], side: [-c / l, 0, a / l] }; }
export function aboard(o, [x, y, z]) { const h = lie(o), p = o.path.at(o.age).p; if (o.back) { x = -x; z = -z; } return [0, 1, 2].map((k) => p[k] + (o.off?.[k] ?? 0) + (h.ahead[k] * z + h.up[k] * y - h.side[k] * x) * (o.scale ?? 1)); }
export const POWERS = {
  shield: { loop: 1108, take: 1114, say: 'SHIELD REPAIR' }, missile: { loop: 1112, take: 1273, say: 'MULTI MISSILE' }, safe: { loop: 1119, take: 1116, say: 'INVULNERABILITY' },
  ring: { model: 'BonusRing_01', take: 1118, say: 'SCORE MULTIPLIER' },          // one more on the multiplier and 500 points, as filmed
};
export const STEPS = [10, 20, 30, 40], WORDS = ['GOOD', 'GREAT', 'IMPRESSIVE', 'AMAZING!'];            // hits in a row that raise the multiplier to 2, 3, 4 and 5, and what is said then
export const RULES = { lives: 3, bolt: 0.07, big: 0.1, crash: 0.25, safe: 11, multi: 12, double: 10, ring: 500, spawnSafe: 3, death: 2.2, reach: 480, boostEmpty: 5, boostFull: 14 };

const near = (a, d, l, p) => { const k = Math.max(0, Math.min(l, dot(sub(p, a), d))); return len(sub(p, add(a, d, k))); };          // how close p is to the piece of l metres from a along d

export class Battle {
  // tell(event, thing): spawn, shot, bolt, missile, hit, kill, gone, hurt, dead, back, power, take, word, reset, roll, boost, end
  constructor({ mission, place, patterns, script, ships, film = Infinity, tell = () => {}, random = Math.random }) {
    Object.assign(this, { mission, place, script, film, tell, random });
    this.rail = new Rail(place.rails[mission.rail].points); this.patterns = patterns; this.cache = new Map();
    const [, , , , distance, speed, pull, boost] = ships.configs[0]; this.ship = { distance, speed, pull, boost }; this.ranks = ships.ranks.filter((r) => r[0] === 1);
    // a ship on a fixed way sets off so that it is closest to the player at the moment it should be met
    const setOff = (w) => { const path = this.path(w.path ?? w.on[0]); if (w.ends) return w.meet - path.time; const me = this.rail.at(Math.min(this.rail.time, w.meet)).p; let best = Infinity, s = 0; for (let i = 0; i <= path.time; i += Math.max(0.1, path.time / 400)) { const d = len(sub(path.at(i).p, me)); if (d < best) { best = d; s = i; } } return w.meet - s - (w.ship && best < 45 ? 2.5 : 0); };                    // friends on the player's own way stay well ahead
    this.queue = script.waves.map((w, id) => ({ ...w, id, at: w.meet === undefined ? w.at : setOff(w) })).map((w) => (w.at < 0 ? { ...w, at: 0, late: -w.at } : w)).sort((a, b) => a.at - b.at);
    Object.assign(this, { t: 0, clock: 0, x: 0, y: -2, vx: 0, vy: 0, shield: 1, lives: RULES.lives, reserve: 1, boosting: false, score: 0, kills: 0, streak: 0, best: 0, streakLeft: 0, multiplier: 1, double: 0, fired: 0, struck: 0, safe: RULES.spawnSafe, invulnerable: 0,
      multi: 0, gun: 0, side: 0, rocket: 0, roll: null, down: 0, over: null, enemies: [], shots: [], bolts: [], missiles: [], powers: [], others: [], uid: 0, turn: [0, 0] });
    this.f = this.rail.frame(0, 0.5, 1);
    for (const p of script.powers) this.powers.push({ ...p, world: this.#onPath(p.at, p.y, p.z), id: ++this.uid });
    for (const s of place.guns ?? []) this.enemies.push({ ...this.#still(s), near: this.#nearest(s.world) });
  }
  #onPath(at, y = 0, z = 0) { return toWorld(this.rail.frame(at, 0.5, 1), [this.ship.distance * 0, y, z]); }
  // when the way comes closest to a point: until then it may lie behind the player's back in a bend, and is still to come
  #nearest(p) { let best = Infinity, at = 0; for (let t = 0; t <= this.rail.time; t += 0.5) { const d = len(sub(this.rail.at(t).p, p)); if (d < best) { best = d; at = t; } } return at; }
  #still(s) { const k = KINDS[s.kind]; return { ...s, id: ++this.uid, def: k, hp: k.hp, world: s.world, wait: 1 + this.random() * 2, age: 0, p: [9999, 0, 0], v: [0, 0, 0], still: true }; }
  path(id) { if (Array.isArray(id?.[0])) return new Rail(id); if (Array.isArray(id)) { const [x, y, z, yaw] = id, s = Math.sin(yaw) * 40, c = Math.cos(yaw) * 40; return new Rail([[x - s, y, z - c, 0, 40], [x, y, z, 0, 40]]); }          // a place and a heading: what only hangs there
    if (!this.cache.has(id)) this.cache.set(id, new Rail(this.patterns[id] ?? this.place.rails[id].points)); return this.cache.get(id); }
  get rank() { return this.ranks[Math.min(5, this.multiplier) - 1]; }
  get worth() { return this.multiplier + (this.double > 0 ? 1 : 0); }                                   // the score multiplier picked up adds one
  get left() { return Math.min(this.rail.time, this.film) - this.t; }                    // until the closing film takes over
  get filmed() { return this.t >= this.film; }

  #spawn(w) {
    if (w.ship) {
      const o = { ...w, id: ++this.uid, path: this.path(w.path), age: w.late ?? 0 }; this.others.push(o); this.tell('other', o);
      if (w.armed) for (const m of MOUNTS.frigate) this.enemies.push({ ...this.#still({ kind: m[0] }), on: o, spot: m.slice(1, 4) });
      if (w.deck) for (let i = 0; i < w.deck[1]; i++) this.enemies.push({ ...this.#still({ kind: 'deck' }), on: o, spot: DECK(this.random() * 340 + 60, (this.random() - 0.5) * 60) });
      return;
    }
    const def = KINDS[w.kind], paths = w.on, n = w.n ?? 1;
    for (let i = 0; i < n; i++) {
      const path = this.path(paths[i % paths.length]), row = Math.floor(i / paths.length), off = w.shape ? w.shape[i % w.shape.length] : [0, 0, 0];
      this.enemies.push({ id: ++this.uid, kind: w.kind, def, hp: def.hp * (w.tough ?? 1), full: def.hp * (w.tough ?? 1), path, fixed: !this.patterns[paths[0]], age: (w.late ?? 0) - (w.shape ? 0 : row * (w.gap ?? 0.7)), chain: w.chain ? paths.map((q) => this.path(q)) : null, off, wait: 1.2 + this.random() * 2.5, p: [9999, 0, 0], v: [0, 0, 0], roll: 0, loop: w.loop, group: w.id, skin: w.skin });
    }
    this.tell('spawn', w);
  }
  update(dt, input) {
    if (this.over) return;
    this.clock += dt; const alive = this.down <= 0; if (this.filmed) { input = { ...input, x: 0, y: 0, roll: 0, fire: false, missile: false, boost: false }; if (this.down > 0 && this.lives > 0) this.down = Math.min(this.down, dt); }
    // ---- along the path ----
    const want = !!input.boost && alive && this.left > 6; if (want && !this.boosting && this.reserve > 0.15) { this.boosting = true; this.tell('boost', true); } if (this.boosting && (!want || this.reserve <= 0)) { this.boosting = false; this.tell('boost', false); }
    this.reserve = Math.max(0, Math.min(1, this.reserve + (this.boosting ? -dt / RULES.boostEmpty : dt / RULES.boostFull)));
    this.t = Math.min(this.rail.time, this.t + dt * (this.boosting ? this.ship.boost : 1)); const f = this.f = this.rail.frame(this.t, 0.5, 1), own = f.speed * (this.boosting ? this.ship.boost : 1);
    // ---- the ship ----
    const { speed, pull } = this.ship, step = pull * dt, go = (v, to) => v + Math.max(-step, Math.min(step, to - v)), l = alive ? Math.hypot(input.x, input.y) || 1 : 1;
    let tx = alive ? input.x / Math.max(1, l) * speed : 0, ty = alive ? input.y / Math.max(1, l) * speed : 0;
    if (this.roll) { this.roll.t += dt; tx = this.roll.way * speed * 1.4; if (this.roll.t >= 0.7) this.roll = null; }
    this.vx = go(this.vx, tx); this.vy = go(this.vy, ty); const [wide, high] = input.room; this.x += this.vx * dt; this.y += this.vy * dt;
    if (Math.abs(this.x) > wide) { this.x = Math.sign(this.x) * wide; this.vx = 0; } if (Math.abs(this.y) > high) { this.y = Math.sign(this.y) * high; this.vy = 0; }
    if (input.roll && alive && !this.roll) { this.roll = { way: input.roll, t: 0 }; this.tell('roll', input.roll); }
    if (this.filmed) { this.x *= 1 - dt; this.y += (-this.y) * dt; }
    const me = this.me = [0, this.y, this.x];
    for (const k of ['safe', 'invulnerable', 'multi', 'double', 'gun', 'rocket']) this[k] = Math.max(0, this[k] - dt);
    if (this.down > 0 && (this.down -= dt) <= 0) { if (this.lives <= 0) return this.#end(false); this.shield = 1; this.safe = RULES.spawnSafe; this.x = 0; this.y = -2; this.tell('back'); }
    if (this.streak && (this.streakLeft -= dt) <= 0) { this.streak = 0; this.multiplier = 1; this.tell('reset'); }

    // ---- who comes ----
    while (this.queue.length && this.queue[0].at <= this.t) { const w = this.queue.shift(); if (w.kind && this.filmed) continue; if (this.t - w.at < 3) this.#spawn(w); }
    for (const e of this.enemies) {
      e.age += dt; const before = e.p;
      if (e.still) { if (e.gone) continue; if (e.on) { if (e.on.done) { e.done = true; continue; } e.world = aboard(e.on, e.spot); } e.p = toLocal(f, e.world); e.v = [-own, 0, 0]; if (e.p[0] < -30 && (e.near === undefined || this.t > e.near)) e.done = true; e.hidden = e.p[0] > 900 || e.p[0] < -30 || e.near > this.t + 14; if (e.dead) continue; }
      else {
        if (e.age < 0) { e.hidden = true; continue; } e.hidden = false; if (e.chain && e.age > e.path.time) { e.chain.push(e.chain.shift()); e.path = e.chain[0]; e.age = 0; e.from = e.p; }
        const h = e.path.at(e.age); if (e.fixed) e.world = add(h.p, e.off); e.p = e.fixed ? toLocal(f, e.world) : [h.p[0] + e.off[0], h.p[1] + e.off[1], h.p[2] + e.off[2]]; if (e.from) { const k = Math.max(0, 1 - e.age / 2.5); e.p = add(e.p, sub(e.from, e.path.at(0).p), k * k * (3 - 2 * k)); }          // glides over from one way to the next
        e.roll = h.roll; e.v = before[0] === 9999 ? [0, 0, 0] : sub(e.p, before).map((v) => v / dt);
        if (e.age > e.path.time) { e.done = true; continue; }
      }
      const d = sub(me, e.p), far = len(d);
      if (e.def.gun && alive && e.p[0] > 25 && far < (e.def.gun === 2 ? 420 : 300) && this.left > 4 && (e.wait -= dt) <= 0) {
        e.wait = (e.def.gun === 3 ? 0.55 : 1.8) + this.random() * (e.def.gun === 3 ? 0.5 : 2.6); const v = 150, time = far / (v + 0), aim = [0, this.y + this.vy * time * 0.5 + (this.random() - 0.5) * 5, this.x + this.vx * time * 0.5 + (this.random() - 0.5) * 5], way = unit(sub(aim, e.p));
        const b = { id: ++this.uid, p: add(e.p, way, 4), way, v, life: 4, big: e.def.gun >= 2, from: e }; this.bolts.push(b); this.tell('bolt', b);
      }
      if (alive && !e.dead && !e.def.ground && far < e.def.size * 0.6 + 1.6) { this.#hurt(RULES.crash, e, true); if (!e.def.boss && !e.def.still) this.#damage(e, 99, false); }
    }
    for (const o of this.others) { o.age += dt; if (o.age > o.path.time) { if (o.ends) o.age = o.path.time; else o.done = true; } }

    // ---- guns ---- aim is a ray from the camera; the shots meet where it finds something, with allowance for the way that flies on
    const target = this.target = this.#seek(input.eye, input.way);
    if (input.fire && alive && this.gun <= 0 && this.left > 3) {
      this.gun = this.rank[2] / 1000; const at = target ? this.#lead(target) : add(input.eye, input.way, 300);
      for (const s of [-1, 1]) { const from = [me[0] + 3, me[1] + 0.1, me[2] + s * 0.9], way = unit(sub(at, from)), shot = { id: ++this.uid, p: from, way, v: 420, life: 1.15, side: s, rank: Math.min(5, this.multiplier) }; this.shots.push(shot); this.fired++; this.tell('shot', shot); }
    }
    if (input.missile && alive && this.rocket <= 0 && this.left > 3) {
      this.rocket = this.rank[5] / 1000; const list = this.#best(input.eye, input.way, this.multi > 0 ? 4 : 1), n = this.multi > 0 ? 4 : 1;
      for (let i = 0; i < n; i++) { const m = { id: ++this.uid, p: [me[0] + 1, me[1] - 0.4, me[2] + (i - (n - 1) / 2) * 1.2], way: unit(add(input.way, [0, 0.25 * Math.sin(i * 2.4), 0.25 * Math.cos(i * 2.4)], n > 1 ? 1 : 0)), v: 130, life: 3.5, target: list[i % Math.max(1, list.length)] ?? null, rank: Math.min(5, this.multiplier) }; this.missiles.push(m); }
      this.tell('missile');
    }
    for (const s of this.shots) {
      const go2 = s.v * dt; let hit = null, close = Infinity;
      for (const e of this.enemies) { if (e.hidden || e.dead || e.done) continue; const d = near(s.p, s.way, go2, e.p.length ? this.#middle(e) : e.p); if (d < e.def.size + 0.6 && e.p[0] < close) { hit = e; close = e.p[0]; } }
      if (hit) { s.done = true; this.struck++; this.score += 10 * this.worth; this.tell('hit', { e: hit, p: this.#middle(hit), way: s.way }); this.#damage(hit, 1, true); } else { s.p = add(s.p, s.way, go2); if ((s.life -= dt) <= 0) s.done = true; }
    }
    for (const m of this.missiles) {
      if (m.target && (m.target.done || m.target.dead)) m.target = this.#best(m.p, m.way, 1)[0] ?? null;
      m.v = Math.min(330, m.v + 260 * dt); if (m.target) { const to = unit(sub(this.#middle(m.target), m.p)); m.way = unit(add(m.way, to, dt * 9)); }
      const go2 = m.v * dt, hit = this.enemies.find((e) => !e.hidden && !e.dead && !e.done && near(m.p, m.way, go2, this.#middle(e)) < e.def.size + 1.5);
      m.p = add(m.p, m.way, go2);
      if (hit) { m.done = true; const at = this.#middle(hit); this.tell('blast', { p: at, rank: m.rank }); for (const e of this.enemies) if (!e.hidden && !e.dead && !e.done && len(sub(this.#middle(e), at)) < e.def.size + 14) this.#damage(e, 12, true); } else if ((m.life -= dt) <= 0) m.done = true;
    }
    for (const b of this.bolts) {
      const go2 = b.v * dt; if (alive && near(b.p, b.way, go2, me) < (this.roll ? 0 : 1.7)) { b.done = true; this.#hurt(b.big ? RULES.big : RULES.bolt, b); }
      b.p = add(b.p, b.way, go2); if ((b.life -= dt) <= 0 || b.p[0] < -20) b.done = true;
    }
    for (const p of this.powers) {
      p.p = toLocal(f, p.world); if (p.p[0] < -15 && this.t > p.at) p.done = true;
      if (alive && !p.done && p.p[0] < 3 + own * dt && p.p[0] > -4 && Math.hypot(p.p[1] - this.y, p.p[2] - this.x) < 4.8) { p.done = true; this.#take(p); }
    }
    for (const k of ['enemies', 'shots', 'bolts', 'missiles', 'powers', 'others']) { const gone = this[k].filter((q) => q.done); if (gone.length) { this[k] = this[k].filter((q) => !q.done); for (const g of gone) this.tell('gone', g); } }
    if (this.t >= this.rail.time) this.#end(true);
  }
  #middle(e) { return e.def.still ? [e.p[0], e.p[1] + e.def.size * (e.def.under ? -0.5 : 0.5), e.p[2]] : e.p; }
  #lead(e) { const p = this.#middle(e), t = len(sub(p, this.me)) / 420; return add(p, e.v, Math.min(t, 1)); }
  // what the pointer is on: within its own size, or a little beside it
  #seek(eye, way) { let best = null, least = 1; for (const e of this.enemies) { if (e.hidden || e.dead || e.done || e.p[0] < 8) continue; const d = sub(this.#middle(e), eye), l = len(d); if (l > RULES.reach + 60) continue; const off = Math.acos(Math.min(1, dot(d, way) / l)), room = (e.def.size + 1) / l + 0.022, k = off / room; if (k < least) { least = k; best = e; } } return best; }
  #best(eye, way, n) { return this.enemies.filter((e) => !e.hidden && !e.dead && !e.done && e.p[0] > 10 && e.p[0] < 520).map((e) => { const d = sub(this.#middle(e), eye); return [Math.acos(Math.min(1, dot(d, way) / len(d))), e]; }).filter(([a]) => a < 0.5).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]); }
  #damage(e, much, mine) {
    if (e.dead || e.done) return; e.hp -= much; if (e.hp > 0) return;
    e.dead = true; if (!e.def.still || !e.def.dead) e.done = true;
    if (mine) {
      this.kills++; this.streak++; this.streakLeft = this.rank[7] / 1000; this.best = Math.max(this.best, this.streak);
      const pay = e.def.points * this.worth; this.score += pay; this.tell('pay', { e, p: this.#middle(e), pay });
      const k = STEPS.indexOf(this.streak); if (k >= 0) { this.multiplier = k + 2; this.tell('word', { k, p: this.#middle(e) }); }
    }
    this.tell('kill', e);
  }
  #hurt(much, by) {
    if (this.invulnerable > 0 || this.safe > 0 || this.down > 0 || this.over || this.left < 4) { this.tell('graze', by); return; }
    this.shield -= much; this.safe = by.def ? 0.8 : 0; this.tell('hurt', by); if (this.shield > 0.001) return;
    this.shield = 0; this.lives--; this.down = RULES.death; this.streak = 0; this.multiplier = 1; if (this.boosting) { this.boosting = false; this.tell('boost', false); } this.tell('dead');
  }
  #take(p) {
    if (p.kind === 'shield') this.shield = 1; if (p.kind === 'missile') { this.multi = RULES.multi; this.rocket = 0; } if (p.kind === 'safe') this.invulnerable = RULES.safe;
    if (p.kind === 'ring') { this.double = RULES.double; const pay = RULES.ring * this.worth; this.score += pay; this.tell('pay', { p: p.p, pay }); } this.tell('take', p);
  }
  #end(won) { this.over = won ? 'won' : 'lost'; this.tell('end', won); }
  get accuracy() { return this.fired ? this.struck / this.fired : 0; }
}
