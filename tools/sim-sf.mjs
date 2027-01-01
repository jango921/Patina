// Plays Starfighter missions without graphics:  node tools/sim-sf.mjs [mission id ...] [skill=0.8] [runs=2]
// skill: how well the pilot aims and dodges. Prints how each run ends beside what the recordings show.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Battle } from '../web/src/sf/battle.js';
import { FILM, SCRIPTS } from '../web/src/sf/script.js';
import { dot, len, sub, unit } from '../web/src/sf/flight.js';
const J = (f) => JSON.parse(readFileSync(join(import.meta.dirname, '../web/assets/sf', f), 'utf8')), args = process.argv.slice(2), opt = (n, d) => +(args.find((a) => a.startsWith(n + '='))?.split('=')[1] ?? d);
const ids = args.filter((a) => !a.includes('=')), skill = opt('skill', 0.8), runs = opt('runs', 2), SEEN = { quell: 247, ambush: 151, mustafar: 179, kamino: 171, christophsis: 122, dorin: 160, feluciaground: 169, feluciaspace: 184, austan: 178, saleucami: 202, malevolence: 215 };
const missions = J('missions.json'), patterns = J('rails.json'), ships = J('ships.json');
export function pilot(skill, rnd = Math.random) {
  let on = null, next = 0, off = [0, 0, 0], clock = 0, dodge = [0, 0], think = 0;
  return (b, { room, eye }) => {
    clock += 1 / 60; const seen = b.enemies.filter((e) => !e.hidden && !e.dead && !e.done && e.p[0] > 15 && e.p[0] < 460 && Math.abs(e.p[1]) < (e.p[0] + 13) * 0.36 && Math.abs(e.p[2]) < (e.p[0] + 13) * 0.64);
    if (!seen.includes(on) || clock > next + 2.5) { on = seen.sort((a, c) => a.p[0] * (a.def.still ? 1.3 : 1) - c.p[0] * (c.def.still ? 1.3 : 1))[0] ?? null; next = clock + 0.55 - 0.35 * skill; off = [0, 1, 2].map(() => (rnd() - 0.5) * 2 * (1 - skill) * 0.09); }
    if (clock > think) { think = clock + 0.35; const danger = b.bolts.find((q) => { const d = sub([0, b.y, b.x], q.p), s = dot(d, q.way); return s > 0 && s < 120 && len(sub(d, q.way.map((w) => w * s))) < 3; }); const gift = b.powers.find((p) => p.p && p.p[0] > 0 && p.p[0] < 140); dodge = gift ? [(gift.p[2] - b.x) / 4, (gift.p[1] - b.y) / 4] : danger && rnd() < skill ? [rnd() < 0.5 ? -1 : 1, rnd() - 0.5] : [-b.x / 14 + (rnd() - 0.5), (-2 - b.y) / 14 + (rnd() - 0.5)]; }
    const mid = on && (on.def.still ? [on.p[0], on.p[1] + on.def.size * (on.def.under ? -0.5 : 0.5), on.p[2]] : on.p), way = unit(mid ? unit(sub(mid, eye)).map((v, i) => v + off[i]) : [1, 0, 0]);
    return { x: Math.max(-1, Math.min(1, dodge[0])), y: Math.max(-1, Math.min(1, dodge[1])), fire: !!on && clock > next - 0.15, missile: seen.length > 2 && rnd() < 0.05, roll: rnd() < 0.002 ? 1 : 0, boost: false, eye, way, room };
  };
}
if (process.argv[1] === import.meta.filename) for (const mission of missions.filter((m) => !ids.length || ids.includes(m.id))) for (let r = 0; r < runs; r++) {
  const place = J(mission.id + '.json'), fly = pilot(skill), seen = { spawn: 0 }, room = [8.4, 4.1]; let low = 1, most = 0, empty = 0, longest = 0, down = 0, bossAt = null;
  const b = new Battle({ mission, place, patterns, ships, script: SCRIPTS[mission.id], film: FILM[mission.id], tell: (w, x) => { if (w === 'dead') down++; if (w === 'kill' && x.def.boss) bossAt = b.t; } });
  while (!b.over && b.clock < 600) { b.update(1 / 60, fly(b, { room, eye: [-13, 0, 0] })); low = Math.min(low, b.shield); const near = b.enemies.filter((e) => !e.hidden && !e.dead && e.p[0] > 0 && e.p[0] < 460).length; most = Math.max(most, near); if (near) empty = 0; else longest = Math.max(longest, empty += 1 / 60); }
  console.log(mission.id.padEnd(14), b.over, `${b.clock.toFixed(0)}s of ${b.rail.time.toFixed(0)}`, 'kills', String(b.kills).padStart(3), 'seen', SEEN[mission.id] ?? '?', 'streak', b.best, 'score', b.score, 'hits', Math.round(b.accuracy * 100) + '%', 'ships lost', down, 'most at once', most, 'longest pause', longest.toFixed(1), bossAt ? 'boss down at ' + bossAt.toFixed(0) : '');
}
