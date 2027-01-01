// Plays the stages of Republic Defender without graphics, to check their balance: node tools/sim-td.mjs [stage number]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Battle } from '../web/src/td/battle.js';
import { STAGES, TOWERS } from '../web/src/td/stage.js';

const place = (zone) => JSON.parse(readFileSync(join(import.meta.dirname, '../web/assets/td', zone + '.json')));
// plan: turrets in the order they are wanted; the slots with the most road in reach come first. few: how many turrets before upgrading
function play(n, plan, { few = 5, most = 99, tough } = {}) {
  const p = place(STAGES[n].zone), leaks = {}, b = new Battle(n, p, (e, x) => { if (e === 'leak') leaks[b.wave] = (leaks[b.wave] ?? 0) + 1; }, null, tough);
  const road = p.slots.map(([x, , z]) => b.routes.reduce((sum, r, i) => { for (let d = 0; d < r.length; d += 2) { const q = b.along(i, d); if (Math.hypot(q.x - x, q.z - z) < 13) sum++; } return sum; }, 0));
  const order = p.slots.map((_, i) => i).sort((a, c) => road[c] - road[a]);
  const list = plan.filter((k) => TOWERS[k].from <= n);
  if (!list.length) b.begin();
  for (let t = 0; t < 7200 && !b.over; t += 0.05) {
    const free = b.turrets.length < most ? order.find((s) => !b.at(s)) : undefined, want = list[b.turrets.length % list.length];
    const up = b.turrets.filter((x) => b.better(x)).sort((x, y) => b.better(x).cost - b.better(y).cost)[0];
    if (list.length) if (up && (free === undefined || b.turrets.length >= few && b.better(up).cost < b.price(want) * 1.6)) b.upgrade(up); else if (free !== undefined) b.build(want, free);
    b.update(0.05);
  }
  if (tough) return b;
  return `${b.over} w${b.wave}/${b.waves.length} lives ${b.lives} turrets ${b.turrets.length} rank ${Math.max(0, ...b.turrets.map((t) => t.rank))} leaks ${JSON.stringify(leaks)}`;
}
const PLANS = {
  nothing: [[], {}], 'blasters only': [['BlasterTurret'], {}], 'four turrets': [['BlasterTurret', 'ThermalGrenadeTurret'], { most: 4 }],
  mixed: [['BlasterTurret', 'ThermalGrenadeTurret', 'BlasterTurret', 'MissileTurret', 'ParticleBeam', 'IonCannon', 'ThermalGrenadeTurret', 'RepeatingBlaster', 'TurbolaserBattery', 'MortarCannon', 'AntiAir', 'EnergyConverter'], {}],
};
// --tough <stage>: how tough its droids can get before a simple player loses more than eight lives, and what we set: half of that at first, nine tenths at the end
if (process.argv[2] === '--tough') {
  const n = +process.argv[3] - 1, most = (name) => { let best = 0; for (let m = 0.4; m < 12; m *= 1.12) { const b = play(n, PLANS[name][0], { ...PLANS[name][1], tough: m }); if (b.over === 'won' && b.lives >= 12) best = m; else if (best && m > best * 1.6) break; } return best; };
  const m = most('mixed'); console.log(STAGES[n].short, 'mixed', m.toFixed(2), 'four', most('four turrets').toFixed(2), 'set', (m * (0.5 + 0.4 * n / (STAGES.length - 1))).toFixed(2)); process.exit();
}
// --video: the first stage as it is played in the recording, with the energy and the place of the droid that got furthest
if (process.argv[2] === '--video') {
  const order = [[0, 'BlasterTurret', 0], [24, 'BlasterTurret', 8], [53, 'BlasterTurret', 1], [86, 'BlasterTurret', 4], [109, 'ParticleBeam', 2], [113, 'ParticleBeam', 7], [129, 'ParticleBeam', 6], [180, 0], [184, 8], [219, 'ParticleBeam', 5]];
  let far = 0, leaks = 0, paid = false; const b = new Battle(0, place(STAGES[0].zone), (e) => { if (e === 'leak') leaks++; }), out = [];
  for (let t = 0, k = 0; t < 400 && !b.over; t += 0.05) {
    if (t >= 102 && !paid) { paid = true; b.gain(300); }
    const o = order[k]; if (o && t >= o[0] && (o.length === 3 ? b.build(o[1], o[2]) : b.upgrade(b.at(o[1])))) { out.push(`${o.length === 3 ? 'built' : 'upgraded'} ${t.toFixed(0)}`); k++; }
    b.update(0.05); far = Math.max(far, ...b.droids.map((d) => d.d)); if (Math.round(t * 20) % 400 === 0) { out.push(`${t.toFixed(0)}s: energy ${b.energy} score ${b.score} droids ${b.droids.length} furthest ${far.toFixed(0)}`); far = 0; }
  }
  console.log(out.join('\n')); console.log(b.over, 'score', b.score, '(recording: 8040) leaks', leaks, 'lives', b.lives, 'seconds', b.clock.toFixed(0), '(recording: about 262)'); process.exit();
}
const only = process.argv[2] && +process.argv[2] - 1;
for (let n = 0; n < STAGES.length; n++) { if (only !== undefined && only !== n) continue; console.log(`${n + 1} ${STAGES[n].title}`); for (const [name, [plan, how]] of Object.entries(PLANS)) console.log('   ', name.padEnd(14), play(n, plan, how)); }
