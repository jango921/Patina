// npm run load:rooms [players] [seconds] : that many players run about, turn, jump and talk like real ones; says what it costs the server.
import { readFileSync } from 'node:fs';
import { accounts, done, line, serve, wait, wipe } from './players.mjs';
import { AIR } from '../web/src/wire.js';
const N = Number(process.argv[2] ?? 200), SECONDS = Number(process.argv[3] ?? 15), PORT = 8092, ROOMS = ['Veranda', 'Hallway', 'Lounge', 'Hangar', 'Club'];
await wipe(); const server = await serve(PORT), list = await accounts(N), { pid } = server;
const cpu = () => { const f = readFileSync(`/proc/${pid}/stat`, 'latin1').split(') ')[1].split(' '); return (+f[11] + +f[12]) / 100; }, memory = () => Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'latin1'))[1]) / 1024;
const t0 = Date.now(), lines = [];
for (let i = 0; i < N; i += 50) { const some = list.slice(i, i + 50).map((a) => line(PORT, a)); lines.push(...some); await Promise.all(some.map((p) => p.ready)); }
lines.forEach((p, i) => p.go(ROOMS[Math.floor(i / 40) % ROOMS.length], { x: Math.random() * 20 })); const took = Date.now() - t0; await wait(1500);
const ages = []; lines.forEach((p, i) => { if (i % 10 === 0) { let was = 0; p.onmove = () => { const now = performance.now(); if (was) ages.push(now - was); was = now; }; } });
for (const p of lines) p.bytes = 0; const c = cpu(), start = Date.now(); let sent = 0;
// A real player sends about 4 states a second while he runs and turns, and none while he stands. Here 7 in 10 are always running.
const timers = lines.map((p, i) => { const s = { x: 0, y: 0, z: 0 }; return i % 10 < 7 ? setInterval(() => { const yaw = Math.random() * 6; p.move({ ...s, yaw, vx: 7.8 * Math.sin(yaw), vz: 7.8 * Math.cos(yaw), vy: 0, flags: Math.random() < 0.1 ? AIR : 0 }); sent++; }, 250 + Math.random() * 20) : setInterval(() => p.say({ t: 'say', text: 'May the Force be with you' }), 8000 + Math.random() * 2000); });
await wait(SECONDS * 1000); timers.forEach(clearInterval);
const s = (Date.now() - start) / 1000, bytes = lines.reduce((n, p) => n + p.bytes, 0); ages.sort((a, b) => a - b);
console.log(`${N} players (joined in ${(took / 1000).toFixed(1)} s): server cpu ${((cpu() - c) / s * 100).toFixed(1)}% of one core, ${memory().toFixed(0)} MB memory, out ${(bytes / s / 1e6).toFixed(2)} MB/s (${(bytes / s / N / 1000).toFixed(1)} kB/s each), in ${(sent / s).toFixed(0)} states/s, beat ${ages[ages.length >> 1]?.toFixed(0)} ms, slowest 1% ${ages[Math.floor(ages.length * 0.99)]?.toFixed(0)} ms, still connected ${lines.filter((p) => p.ws.readyState === 1).length}`);
for (const p of lines) p.ws.terminate(); await done(server); process.exit();
