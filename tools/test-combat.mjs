// The rules of the ground battles without a picture (web/src/combat/rules.js), on the real ground if it has been built (tools/build-worlds.mjs).     npm run test:combat
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Field, KINDS, PLAYER } from '../web/src/combat/rules.js';
import { PLACES, SAFE } from '../web/src/combat/places.js';
import { readState, write } from '../web/src/wire.js';

const dice = (seed) => () => { seed = seed * 1664525 + 1013904223 >>> 0; return seed / 2 ** 32; }, flat = () => 0;
const run = (field, him, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += 1 / 30) { const all = field.step(1 / 30, him); for (const e of all) each(e, t); } };
const at = (x, z, more) => ({ x, y: 0, z, moving: false, safe: false, ...more });
const tests = {
  'leaves one alone who is far off, and in the safe place'() {
    const f = new Field([[['Umbaran'], 0, 0, 5, 3]], { ground: flat, random: dice(1) }); run(f, at(60, 0), 5, (e) => assert.fail(e.what)); run(f, at(8, 0, { safe: true }), 5, (e) => assert.fail(e.what));
  },
  'notices, calls the others, comes nearer and shoots'() {
    const f = new Field([[['Umbaran'], 0, 0, 6, 4]], { ground: flat, random: dice(2) }), seen = {}; run(f, at(30, 0), 12, (e) => { seen[e.what] = (seen[e.what] ?? 0) + 1; if (e.hits) assert.ok(e.n >= 100 && e.n <= 180); });
    assert.equal(seen.noticed, 1); assert.ok(seen.attack >= 10); assert.ok(f.foes.every((x) => x.state === 'fight' && Math.hypot(x.x - 30, x.z) <= 25));
  },
  'does not see through walls'() { const f = new Field([[['Umbaran'], 0, 0, 4, 2]], { ground: flat, sees: () => false, random: dice(3) }); run(f, at(10, 0), 5, (e) => assert.fail(e.what)); },
  'falls after a few hits, pays, and comes back'() {
    const f = new Field([[['Umbaran'], 0, 0, 1, 1]], { ground: flat, random: dice(4) }), [x] = f.foes; let n = 0, r; do { r = f.hit(x); n++; assert.ok(r.n >= (r.critical ? 235 : 170) && r.n <= (r.critical ? 290 : 230)); } while (!r.dead);
    assert.ok(n >= 4 && n <= 6, n + ' hits'); assert.equal(r.pays, KINDS.Umbaran.pays); assert.equal(f.hit(x), null);
    const seen = []; run(f, at(80, 0), 60, (e) => seen.push(e.what)); assert.deepEqual(seen.filter((w) => w !== 'faded'), ['gone', 'back']); assert.equal(x.health, KINDS.Umbaran.health);
  },
  'goes home and recovers when one runs away'() {
    const f = new Field([[['BattleDroid'], 0, 0, 1, 1]], { ground: flat, random: dice(5) }), [x] = f.foes; f.hit(x); run(f, at(15, 0), 3); run(f, at(200, 0), 25); assert.equal(x.state, 'idle'); assert.equal(x.health, x.def.health); assert.ok(Math.hypot(x.x - x.home[0], x.z - x.home[2]) < 1);
  },
  'knocks one out, and lets one up again'() {
    const f = new Field([], { ground: flat }); let n = 0; while (!f.hurt(140)) n++; assert.equal(n + 1, Math.ceil(PLAYER.health / 140)); assert.equal(f.hurt(10), false); f.revive(); assert.equal(f.me.health, PLAYER.health);
  },
  'gives health for a power-up, only if some is missing'() {
    const f = new Field([], { ground: flat, random: dice(6) }); f.drops.push({ kind: 'health', x: 0, y: 0, z: 0, left: 30 }); run(f, at(0, 0), 1, (e) => assert.fail(e.what)); f.hurt(2000); let got = 0; run(f, at(0, 0), 0.2, (e) => { got = e.n; }); assert.ok(got >= 1439 && got <= 1499); assert.equal(f.drops.length, 0);
  },
  'heals after a while in peace'() { const f = new Field([], { ground: flat }); f.hurt(4000); run(f, at(0, 0), 7); assert.equal(f.me.health, 1000); run(f, at(0, 0), 32); assert.equal(f.me.health, PLAYER.health); },
  'climbs a ledge, and shoots from where he is stuck'() {
    const hits = (ground) => { const f = new Field([[['Umbaran'], 0, 0, 1, 1]], { ground, random: dice(8) }); f.hit(f.foes[0]); let n = 0; run(f, at(33, 0), 12, (e) => { if (e.what === 'attack') n++; }); return [n, f.foes[0]]; };
    const [a, x] = hits((x) => (x > 4 ? 0.95 : 0)); assert.ok(a > 2 && x.x > 5, `ledge: ${a} shots from ${x.x}`); const [b, y] = hits((x) => (x > 4 ? 9 : 0)); assert.ok(b > 2 && y.x < 5, `cliff: ${b} shots from ${y.x}`);
  },
  'goes round what hides the player'() {      // a wall 16 m wide between them
    const wall = (ax, az, bx, bz) => { if ((ax - 8) * (bx - 8) > 0) return true; const t = (8 - ax) / (bx - ax || 1e-9); return Math.abs(az + (bz - az) * t) > 8; }; let him = at(16, 0);
    const f = new Field([[['Umbaran'], 0, 0, 1, 1]], { ground: flat, random: dice(9), sees: (x) => wall(x.x, x.z, him.x, him.z), free: (x, a, b) => wall(x.x, x.z, a + (a - x.x) * 6, b + (b - x.z) * 6) }); f.hit(f.foes[0]); let n = 0; run(f, him, 20, (e) => { if (e.what === 'attack') n++; }); assert.ok(n > 2, `${n} shots`);
  },
  'reaches only those in front'() { const f = new Field([[['Umbaran'], 0, 10, 0.1, 1], [['Umbaran'], 0, -10, 0.1, 1]], { ground: flat }); assert.deepEqual(f.ahead(at(0, 0), 0, 20, 0.5).map((x) => x.group), [0]); assert.equal(f.ahead(at(0, 0), 0, 5, 1).length, 0); },
  'sends places all over a planet'() { const v = new DataView(new ArrayBuffer(16)); for (const [x, z] of [[1000.25, 3.5], [-44.1, 900.77], [128, 383.99], [0, -60]]) { write(v, 0, { x, y: -99.5, z, vx: 1, vy: 0, vz: -2, yaw: 1, flags: 3 }); const s = readState(v, 0); assert.ok(Math.abs(s.x - x) < 0.011 && Math.abs(s.z - z) < 0.011 && s.y === -99.5, JSON.stringify(s)); } },
};
const WEB = new URL('../web/assets/worlds/', import.meta.url).pathname;
for (const [name, groups] of Object.entries(PLACES)) if (existsSync(WEB + name + '.heights.bin')) tests[`${name}: everybody has a place to stand, away from the arrival`] = () => {
  const { world: w, spawn } = JSON.parse(readFileSync(WEB + name + '.scene.json')), b = readFileSync(WEB + name + '.heights.bin'), h = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const ground = (x, z) => { const v = h[Math.round((x - w.x[0]) / 2) * w.wide[1] + Math.round((z - w.z[0]) / 2)]; return v === undefined || v === -32768 ? null : v / 100; };
  const f = new Field(groups, { ground, random: dice(7) }), want = groups.reduce((n, g) => n + g[4], 0), few = groups.filter((g, i) => f.foes.filter((x) => x.group === i).length < g[4]).map((g) => g.slice(1).join()); assert.equal(few.length, 0, `too little room at ${few.join(' | ')}`); assert.equal(f.foes.length, want);
  for (const x of f.foes) assert.ok(Math.hypot(x.x - spawn.position[0], x.z - spawn.position[2]) > SAFE + 10, `${x.kind} at ${x.home}`);
};
let wrong = 0; for (const [name, test] of Object.entries(tests)) try { test(); console.log('ok  ', name); } catch (e) { wrong++; console.log('FAIL', name, '\n     ', e.message); }
console.log(wrong ? `${wrong} wrong` : 'all fine'); process.exit(wrong ? 1 : 0);
