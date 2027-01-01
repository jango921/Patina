// The ground battles in plain numbers, without anything drawn: who stands where, sees whom, runs, shoots, falls and comes back. Used by battle.js and by tools/test-combat.mjs.
// From recordings of 2011 and 2012 (youtube eypwujAqmtc, tjEbnV3R3q8, VuXrptLtJqA): the player has 5000 health and 250 power; he hits for about 170 to 230, "critical" hits with two exclamation marks for
// up to about 290; he is hit for 70 to 280; a red power-up gives about 1440 to 1500 health, a blue one 39 to 62 power; a fight brings 2 to 10 credits for each one beaten.
// The server knew the rest, and it is lost. So these are ours: everybody's health, pace, sight and rate of fire, how often he misses, what drops, how soon they come back, and how the player recovers.
export const PLAYER = { health: 5000, power: 250, hit: [170, 230], critical: [235, 290], luck: 0.12, rests: 8, heals: 0.03 };
export const DROP = { health: [1439, 1499], power: [39, 62], chance: 0.3, lies: 30, reach: 1.6 };
const RETURN = 45, LIES = 20, SPREAD = 1.5, LOSES = 55, NOTICES = 0.35, ALARM = 18, FARTHEST = 38;

// health; hit: damage of one shot or blow; every: seconds between them; sight: metres; range: from how far he fights; run: m/s; pays: credits; aim: how often he hits someone standing still; armed: the gun is part of his model
const gun = { range: 24, aim: 0.75, every: [1.6, 2.8], sight: 32, run: 5.5, hit: [100, 180], tall: 1.8 };
export const KINDS = {
  Umbaran: { ...gun, armed: true, name: 4309, health: 900, pays: 2, gun: 'umbaran' }, UmbaranBlue: { ...gun, armed: true, name: 4309, health: 1100, pays: 3, gun: 'umbaran', hit: [120, 200] },
  UmbaranGeneral: { ...gun, armed: true, name: 4835, health: 5000, pays: 10, gun: 'umbaran', hit: [180, 280] },
  BattleDroid: { ...gun, armed: true, name: 10, health: 700, pays: 2, gun: 'b1', aim: 0.65, hit: [95, 160], run: 5 }, BattleDroidCommander: { ...gun, armed: true, name: 10, health: 1000, pays: 3, gun: 'b1', hit: [110, 190] },
  SuperBattleDroid: { ...gun, name: 11, health: 1800, pays: 5, arm: true, hit: [150, 250], run: 3.6, tall: 2.2 }, CommandoDroid: { ...gun, armed: true, name: 4115, health: 1200, pays: 4, gun: 'b1', hit: [120, 200], run: 7, aim: 0.85 },
  Droideka: { ...gun, name: 4116, health: 2400, pays: 7, arm: true, hit: [100, 170], every: [0.9, 1.5], run: 9, tall: 1.9 },
  Millicreep: { name: 50474, health: 450, pays: 2, hit: [80, 130], every: [1.5, 2.2], range: 1.6, sight: 14, run: 6.5, aim: 1, tall: 0.5 },
  Rancor: { name: 50492, health: 12000, pays: 10, hit: [220, 280], every: [2, 3], range: 4.5, sight: 24, run: 6, aim: 1, tall: 5, size: 2.4 },
  DeathWatch: { ...gun, name: 51170, health: 1300, pays: 4, gun: 'watch', hit: [120, 210], run: 6 }, DeathWatchElite: { ...gun, name: 51169, health: 2000, pays: 6, gun: 'watch', hit: [150, 260], run: 6.5, aim: 0.85 },
  Pistoleer: { ...gun, armed: true, name: 50454, health: 900, pays: 2, gun: 'pistol', range: 18, hit: [95, 160], run: 6 }, Rifler: { ...gun, name: 50455, health: 1000, pays: 3, gun: 'b1', range: 26, hit: [110, 190] },
};

// What they shout and roar, by the game's own numbers (DX_UMBARAN_CB_..., DX_TRANDOSHAN_CB_..., CHR_Rancor_...). The others have no such lines in the files.
const umbaran = { attack: [5747], down: [5746] }, pirate = { attack: [5734, 5735, 5826], down: [5736] };
export const VOICES = { Umbaran: umbaran, UmbaranBlue: umbaran, Pistoleer: pirate, Rifler: pirate, Rancor: { attack: [5679], down: [5681] }, player: { down: [5401] } };

const between = ([a, b], r) => a + (b - a) * r();
const turn = (from, to, most) => { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + Math.max(-most, Math.min(most, d)); };

// groups: [kinds, x, z, radius, how many] (places.js). ground(x, z): the height there or null. free(foe, x, z, y): may he stand there? sees(foe, him): is nothing in between?
export class Field {
  constructor(groups, { ground, free = () => true, sees = () => true, random = Math.random }) {
    Object.assign(this, { ground, free, sees, random, foes: [], drops: [], time: 0, quiet: Infinity, out: [] });
    this.me = { health: PLAYER.health, power: PLAYER.power, down: false };
    for (const [g, [kinds, x, z, r, n]] of groups.entries()) for (let i = 0; i < n; i++) {
      const kind = kinds[i % kinds.length], spot = this.spot(x, z, r); if (!spot) continue;
      this.foes.push({ id: this.foes.length, kind, def: KINDS[kind], group: g, home: spot, state: 'idle', yaw: random() * Math.PI * 2, moving: false, wait: 0, seen: 0, ...this.fresh(kind, spot) });
    }
  }
  fresh(kind, [x, y, z]) { return { x, y, z, health: KINDS[kind].health, at: 0, aside: 0 }; }
  // A place to stand, apart from the others and not on a slope.
  spot(x, z, r) {
    for (let k = 0; k < 60; k++) {
      const a = this.random() * Math.PI * 2, d = Math.sqrt(this.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, y = this.ground(px, pz); if (y === null || this.steep(px, pz, y)) continue;
      if (this.foes.every((f) => Math.hypot(f.home[0] - px, f.home[2] - pz) > SPREAD * 2)) return [px, y, pz];
    }
    return null;
  }
  steep(x, z, y) { return [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => { const h = this.ground(x + a, z + b); return h === null || Math.abs(h - y) > 1.8; }); }
  say(what, more) { this.out.push({ what, ...more }); }

  // him: { x, y, z, moving, safe }. Gives what has happened: [{ what, ... }]
  step(dt, him) {
    this.time += dt; this.out = []; const { me } = this;
    if (!me.down) {
      this.quiet += dt; if (this.quiet > PLAYER.rests) me.health = Math.min(PLAYER.health, me.health + PLAYER.health * PLAYER.heals * dt);
      me.power = Math.min(PLAYER.power, me.power + 5 * dt);
    }
    for (const f of this.foes) this.move(f, dt, him);
    for (const d of [...this.drops]) {
      if ((d.left -= dt) <= 0) { this.drops.splice(this.drops.indexOf(d), 1); this.say('faded', { drop: d }); continue; }
      const full = d.kind === 'health' ? me.health >= PLAYER.health : me.power >= PLAYER.power;
      if (me.down || full || Math.hypot(d.x - him.x, d.z - him.z) > DROP.reach || Math.abs(d.y - him.y) > 2) continue;
      const n = Math.round(between(DROP[d.kind], this.random)); me[d.kind] = Math.min(PLAYER[d.kind], me[d.kind] + n); this.drops.splice(this.drops.indexOf(d), 1); this.say('taken', { drop: d, kind: d.kind, n });
    }
    return this.out;
  }
  alarm(f) { for (const o of this.foes) if (o.group === f.group && o.state === 'idle' && Math.hypot(o.x - f.x, o.z - f.z) < ALARM) { o.state = 'fight'; o.wait = between(o.def.every, this.random) * 0.6; } }
  move(f, dt, him) {
    const { def } = f; f.moving = false;
    if (f.state === 'dead') {
      f.at += dt; if (!f.gone && f.at > LIES) { f.gone = true; this.say('gone', { foe: f }); }
      if (f.at > RETURN && Math.hypot(him.x - f.home[0], him.z - f.home[2]) > 12) { Object.assign(f, this.fresh(f.kind, f.home), { state: 'idle', gone: false, seen: 0 }); this.say('back', { foe: f }); }
      return;
    }
    const dx = him.x - f.x, dz = him.z - f.z, d = Math.hypot(dx, dz);
    if (f.state === 'idle') {
      if (d > def.sight || this.me.down || him.safe) { f.seen = 0; return; }
      if ((f.seen += dt) < NOTICES) return; f.seen = 0;
      if (!this.sees(f, him)) return;
      f.state = 'fight'; f.wait = between(def.every, this.random) * 0.5; this.alarm(f); this.say('noticed', { foe: f }); return;
    }
    if (f.state === 'home') {
      const hx = f.home[0] - f.x, hz = f.home[2] - f.z; f.health = Math.min(def.health, f.health + def.health * 0.2 * dt); f.at += dt;
      if (Math.hypot(hx, hz) < 0.6 || f.at > 20) { if (f.at > 20) [f.x, f.y, f.z] = f.home; f.state = 'idle'; f.health = def.health; return; }
      this.walk(f, hx, hz, dt); return;
    }
    if (this.me.down || him.safe || Math.hypot(f.x - f.home[0], f.z - f.home[2]) > LOSES || d > Math.max(def.sight * 2, 50)) { f.state = 'home'; f.at = 0; return; }
    f.look = (f.look ?? 0) - dt; if (f.look <= 0) { f.look = 0.4; f.open = this.sees(f, him); }
    f.wait -= dt;
    // who cannot come nearer, but sees him, shoots from there
    if (f.best === undefined || d < f.best - 0.5 || d > f.best + 3) { f.best = d; f.since = this.time; } const stuck = this.time - f.since > 1.5;
    if (d > def.range || !f.open) {
      if (!stuck || !f.open || def.range < 6 || d > FARTHEST) {
        // something is in between: round it, one way for a while, then the other
        if (stuck && !(f.round > this.time)) { f.round = this.time + 2.5; f.side = f.side ? -f.side : this.random() < 0.5 ? 1 : -1; } const a = f.round > this.time ? f.side * 1.3 : 0, c = Math.cos(a), s = Math.sin(a);
        if (!f.busy || f.busy <= this.time) this.walk(f, dx * c + dz * s, dz * c - dx * s, dt); return;
      }
    }
    f.yaw = turn(f.yaw, Math.atan2(dx, dz), 8 * dt);
    if (f.wait > 0) return;
    f.wait = between(def.every, this.random); f.busy = this.time + 0.6;
    const hits = this.random() < def.aim * (him.moving && def.range > 5 ? 0.6 : 1); this.say('attack', { foe: f, hits, n: hits ? Math.round(between(def.hit, this.random)) : 0, far: d });
  }
  // Towards somewhere, round what is in the way: if it is not free ahead, a little further aside each time.
  // A ledge is no hindrance, a cliff is: what counts is how much higher or lower it is a metre ahead.
  walk(f, dx, dz, dt) {
    const step = f.def.run * dt, to = Math.atan2(dx, dz);
    for (const a of [f.aside, 0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) {
      const x = f.x + Math.sin(to + a) * step, z = f.z + Math.cos(to + a) * step, y = this.ground(x, z); const ahead = this.ground(f.x + Math.sin(to + a), f.z + Math.cos(to + a)); if (y === null || ahead === null || ahead - f.y > 1.3 || f.y - ahead > 2.5) continue;
      if (this.foes.some((o) => o !== f && o.state !== 'dead' && Math.hypot(o.x - x, o.z - z) < SPREAD && Math.hypot(o.x - x, o.z - z) < Math.hypot(o.x - f.x, o.z - f.z))) continue;
      if (!this.free(f, x, z, y)) continue;
      f.aside = a * (1 - dt); f.x = x; f.y = y; f.z = z; f.yaw = turn(f.yaw, to + a, 10 * dt); f.moving = true; return;
    }
    f.aside = 0;
  }

  // ---- the player ----
  // Who can be hit from there, looking that way: the nearest first. reach: metres, arc: half the angle.
  ahead(him, yaw, reach, arc) {
    const list = [];
    for (const f of this.foes) {
      if (f.state === 'dead') continue; const dx = f.x - him.x, dz = f.z - him.z, d = Math.hypot(dx, dz), wide = (f.def.size ?? 1) * 0.5; if (d - wide > reach || (reach < 6 && Math.abs(f.y - him.y) > 2.5)) continue;
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw))); if (off < arc + Math.atan2(wide, Math.max(d, 0.1))) list.push({ foe: f, d, off });
    }
    return list.sort((a, b) => a.d + a.off * 8 - b.d - b.off * 8).map((x) => x.foe);
  }
  hit(f, share = 1) {
    if (f.state === 'dead') return null; const critical = this.random() < PLAYER.luck, n = Math.max(1, Math.round(between(critical ? PLAYER.critical : PLAYER.hit, this.random) * share)); this.quiet = 0;
    f.health -= n; const r = { foe: f, n, critical, dead: f.health <= 0, drop: null, pays: 0 };
    if (!r.dead) { if (f.state !== 'fight') { f.state = 'fight'; f.wait = 0.5; this.alarm(f); } return r; }
    Object.assign(f, { health: 0, state: 'dead', at: 0, gone: false }); r.pays = f.def.pays; this.alarm(f);
    if (this.random() < DROP.chance) this.drops.push(r.drop = { kind: this.random() < 0.65 ? 'health' : 'power', x: f.x, y: f.y, z: f.z, left: DROP.lies });
    return r;
  }
  // The shot of an enemy has arrived. True if he goes down.
  hurt(n) { const { me } = this; if (me.down) return false; this.quiet = 0; me.health = Math.max(0, me.health - n); if (me.health) return false; me.down = true; return true; }
  revive() { Object.assign(this.me, { health: PLAYER.health, power: PLAYER.power, down: false }); this.quiet = Infinity; for (const f of this.foes) if (f.state === 'fight') { f.state = 'home'; f.at = 0; } }
}
