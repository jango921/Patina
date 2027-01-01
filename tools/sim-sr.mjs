// Rides the speeder bike races without a browser: a simple driver with the same keys a player has, on every track. It shows whether the tracks can be ridden, how long a race takes, and when the rivals arrive.
// node tools/sim-sr.mjs [track] [overdrive | dampened]
import { existsSync, readFileSync } from 'node:fs';
import { Race, scoreOf } from '../web/src/sr/race.js';
import { Walls } from '../web/src/sr/walls.js';
import { STAGES } from './sr-tracks.mjs';

const [only, challenge = null] = process.argv.slice(2), at = new URL('../web/assets/sr/', import.meta.url).pathname; if (!existsSync(at + 'race.json')) { console.log('no game files here: skipped'); process.exit(0); }
const table = JSON.parse(readFileSync(at + 'race.json')), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0;
// pads: does it ride through them, or only keep to the middle
export function drive(race, { pads = true, max = 400 } = {}) {
  const dt = 1 / 60, me = race.me, q = {}, log = { hits: 0, hard: 0, resets: 0, slow: 0, steps: [0, 0, 0, 0, 0], where: [], top: 0 }; race.tell = (e) => { if (e.r !== me) return; if (e.t === 'hit' && !e.bike) { log.hits++; if (e.hard > 15) { log.hard++; log.where.push(Math.round(me.gone % race.line.long)); } } if (e.t === 'reset') { log.resets++; log.where.push('reset ' + Math.round(me.gone % race.line.long)); } if (e.t === 'pad') { if (e.step < 0) log.slow++; else log.steps[e.step]++; } };
  race.start(); let stuck = 0;
  while (me.end === null && race.time < max) {
    const ahead = 10 + me.v * 0.45; let side = 0; const near = race.line.spot(race.finish + me.gone + ahead, 0, q), lo = -near.left + 3, hi = near.right - 3;
    if (pads) for (const d of race.pads) { const a = race.ahead(d.s, me); if (a > 6 && a < 70 && !d.slow && d.side > lo - 2 && d.side < hi + 2) { side = d.side * Math.min(1, ahead / a + 0.3); break; } }
    side = lo > hi ? 0 : Math.max(lo, Math.min(hi, side)); let x = near.x - near.tz * side, z = near.z + near.tx * side; if (race.lane && me.lap === 1 && me.gone < 90) { let d = 0, far = Infinity; for (let s = 0; s <= race.lane.long; s += 2) { const w = race.lane.spot(s), l = Math.hypot(w.x - me.x, w.z - me.z); if (l < far) { far = l; d = s; } } const w = race.lane.spot(d + ahead); x = w.x; z = w.z; }
    const want = wrap(Math.atan2(x - me.x, z - me.z) - me.yaw), turn = Math.max(-1, Math.min(1, -want * 4));
    const back = me.v < 3 && race.time > 3 ? (stuck += dt) > 1 : false; if (back && stuck > 2.2) stuck = 0; race.step(dt, { gas: !back && !(Math.abs(want) > 0.5 && me.v > 30), brake: back || (Math.abs(want) > 0.5 && me.v > 30), turn: back ? -turn : turn }); log.top = Math.max(log.top, me.v);
  }
  return log;
}
if (import.meta.url === 'file://' + process.argv[1]) for (const stage of STAGES) {
  if (only && only !== 'all' && only !== stage.id) continue; const buf = readFileSync(`${at}${stage.id}.walls.bin`), walls = new Walls(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), scene = JSON.parse(readFileSync(`${at}${stage.id}.scene.json`));
  const race = new Race({ line: scene.line, ...table.stages.find((s) => s.id === stage.id).race }, walls, { challenge, seed: 7 }), t0 = performance.now(), log = drive(race), rest = race.results();
  console.log(`${stage.id}: ${race.me.end?.toFixed(1) ?? 'NOT HOME at ' + race.me.gone.toFixed(0) + ' of ' + (2 * race.line.long).toFixed(0)}, place ${race.me.place}, score ${scoreOf(race.me.end ?? 600)}; walls ${log.hits} (${log.hard} hard), put back ${log.resets}, pads ${log.steps.slice(1).join('/')} slow ${log.slow}, top ${log.top.toFixed(0)}; others ${rest.filter((x) => !x.r.me).map((x) => x.time.toFixed(0)).join(' ')} (${Math.round(performance.now() - t0)} ms)`);
  if (log.where.length) console.log('   hard at', log.where.join(' ')); if (race.me.end === null || log.resets) bad++;
}
if (import.meta.url === 'file://' + process.argv[1] && bad) process.exitCode = 1;
