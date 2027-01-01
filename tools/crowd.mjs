// npm run crowd [players] : a second game with simulated players walking about in the Veranda, to look at. Its own server and the test database: real accounts are not touched.
// Where they can walk: local/veranda-floor.json (made from the game's own ground, so not part of this repository), one height for every metre of floor.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accounts, done, line, serve, wait, wipe } from './players.mjs';
import { AIR, SPRINT } from '../web/src/wire.js';
const N = Math.min(240, Number(process.argv[2] ?? 100)), PORT = 8091, GUEST = { username: 'visitor', password: 'veranda lamp 1138 blue' };
const { at: [X, Z], cells } = JSON.parse(readFileSync(join(import.meta.dirname, 'local/veranda-floor.json'))), floor = new Map(Object.entries(cells)), spots = [...floor.keys()].map((k) => k.split(',').map(Number));
const custom = JSON.parse(readFileSync(join(import.meta.dirname, '../web/assets/ui/custom.json'))), any = (a) => a[Math.floor(Math.random() * a.length)], chance = (p) => Math.random() < p;
const wear = (slot) => custom.items.filter((x) => x.wear && x.slot === slot), weapons = custom.items.filter((x) => x.weapon), hilts = custom.items.filter((x) => x.slot === 7 && !x.weapon), gems = custom.items.filter((x) => x.slot === 11);
const [head, hands, body, feet] = [1, 2, 3, 4].map(wear), look = () => ({ race: any(Object.keys(custom.races)), features: {}, wear: { 1: chance(0.5) ? any(head).id : 0, 2: chance(0.4) ? any(hands).id : 0, 3: any(body).id, 4: any(feet).id }, saber: { 7: any(hilts).id, 11: any(gems).id }, held: chance(0.35) ? 'saber' : chance(0.3) ? any(weapons).id : null });
const WORDS = ['Hello there!', 'May the Force be with you', 'Anyone for Republic Defender?', 'Nice outfit!', 'Where is the Lightsaber Shop?', 'For the Republic!', 'Meet me in the Hangar', 'I just won a tournament!', 'Who wants to duel?', 'This place is busy today'];
const EMOTES = ['Wave', 'Bow', 'Laugh', 'DanceBasic1', 'NodYes', 'Point', 'FistPump', 'Cry'];

await wipe(); const server = await serve(PORT, { ROOM_SIZE: 250 });
const r = await fetch(`http://127.0.0.1:${PORT}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${PORT}` }, body: JSON.stringify({ ...GUEST, name: 'Visitor', email: 'a@example.org', gender: 'male', terms: true }) }); if (!r.ok) console.log('guest account:', await r.text());
let over = false; const end = async () => { if (over) return; over = true; await done(server); process.exit(); }; process.on('SIGINT', end); process.on('SIGTERM', end);
server.on('exit', () => { if (!over) process.exit(1); });

const height = (x, z) => floor.get(`${Math.round(x)},${Math.round(z)}`), clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 3); for (let i = 0; i <= n; i++) if (height(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) === undefined) return false; return true; };
async function live(p) {
  let at = any(spots), yaw = Math.random() * 6; const put = (m, o = {}) => m({ x: X + at[0], y: height(...at), z: Z + at[1], yaw, ...o });
  put((s) => p.go('Veranda', s)); await wait(Math.random() * 6000);
  while (!over && p.ws.readyState === 1) {
    const to = [...Array(12)].map(() => any(spots)).find((s) => { const d = Math.hypot(s[0] - at[0], s[1] - at[1]); return d > 3 && d < 22 && clear(at, s); });
    if (to) {
      const from = at, d = Math.hypot(to[0] - from[0], to[1] - from[1]), fast = chance(0.25), speed = fast ? 9 : 7.8, vx = (to[0] - from[0]) / d * speed, vz = (to[1] - from[1]) / d * speed, start = Date.now(); yaw = Math.atan2(-vx, -vz);
      const flags = fast ? SPRINT : 0; let jump = chance(0.2) ? Math.random() * d / speed : Infinity;
      for (;;) {
        const t = (Date.now() - start) / 1000, k = t * speed / d; if (k >= 1) break; at = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
        if (t > jump && d / speed - t > 0.7) { jump = Infinity; put(p.move, { vx, vz, vy: 7.5, flags: flags | AIR }); await wait(620); continue; }
        const soon = [at[0] + vx * 0.2, at[1] + vz * 0.2], y = height(...at); put(p.move, { vx, vz, vy: ((height(...soon) ?? y) - y) / 0.2, flags }); await wait(200);
      }
      at = to; put(p.move);
    }
    if (chance(0.25)) p.say({ t: 'emote', name: any(EMOTES) }); else if (chance(0.06)) p.say({ t: 'say', text: any(WORDS) }); else if (chance(0.12)) p.say({ t: 'attack', n: Math.floor(Math.random() * 4) });
    await wait(chance(0.4) ? 200 : 1500 + Math.random() * 7000);
  }
}
for (const a of await accounts(N, look)) { const p = line(PORT, a); await p.ready; live(p); }
console.log(`${N} players are in the Veranda.  http://127.0.0.1:${PORT}   username: ${GUEST.username}   password: ${GUEST.password}   (Ctrl+C ends it)`);
