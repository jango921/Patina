// Puts the guns of Starfighter in place and writes them into web/assets/sf/<id>.json: on the bare ships the player passes (mounts in web/src/sf/battle.js),
// on the ground where script.js wants them, and on the hull of the Malevolence. Called by build-sf.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MOUNTS } from '../web/src/sf/battle.js';
import { Rail, len, sub, toWorld } from '../web/src/sf/flight.js';
import { SCRIPTS } from '../web/src/sf/script.js';
const WEB = join(import.meta.dirname, '../web/assets'), J = (f) => JSON.parse(readFileSync(join(WEB, 'sf', f), 'utf8'));

// the triangles of a .glb, found by their place on the map; asks how high the surface is
function surface(file, put = (p) => p, lowest = false) {
  const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), base = 28 + n, cells = new Map(), C = 60;
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], at = base + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), k = a.type === 'VEC3' ? 3 : 1, [size, get] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'], 5121: [1, 'readUInt8'] }[a.componentType], step = v.byteStride ?? size * k;
    return Array.from({ length: a.count }, (_, q) => (k === 1 ? b[get](at + q * step) : [0, 1, 2].map((c) => b[get](at + q * step + c * size)))); };
  const seen = (index, move) => { for (const p of j.meshes[index].primitives) { const P = read(p.attributes.POSITION).map((q) => put(move(q))), I = read(p.indices);
    for (let i = 0; i < I.length; i += 3) { const t = [P[I[i]], P[I[i + 1]], P[I[i + 2]]], x = t.map((q) => q[0]), z = t.map((q) => q[2]); for (let a = Math.floor(Math.min(...x) / C); a <= Math.floor(Math.max(...x) / C); a++) for (let c = Math.floor(Math.min(...z) / C); c <= Math.floor(Math.max(...z) / C); c++) { const k = a + ' ' + c; (cells.get(k) ?? cells.set(k, []).get(k)).push(t); } } } };
  for (const node of j.nodes) if (node.mesh !== undefined) { const t = node.translation ?? [0, 0, 0], s = node.scale ?? [1, 1, 1]; seen(node.mesh, (q) => q.map((c, k) => c * s[k] + t[k])); }
  return (x, z, below = Infinity) => { let best = null; for (const [a, b2, c] of cells.get(Math.floor(x / C) + ' ' + Math.floor(z / C)) ?? []) {
    const d = (b2[2] - c[2]) * (a[0] - c[0]) + (c[0] - b2[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue; const u = ((b2[2] - c[2]) * (x - c[0]) + (c[0] - b2[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; if (u < 0 || v < 0 || u + v > 1) continue;
    const y = u * a[1] + v * b2[1] + (1 - u - v) * c[1]; if (y < below && (best === null || (lowest ? y < best : y > best))) best = y; } return best; };
}
const turned = ([x, y, z, yaw, pitch, roll, size]) => { const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];                 // the order the game's scenery is turned in: roll, pitch, yaw
  return ([a, b, c]) => { const x1 = (a * cr - b * sr) * size, y1 = (a * sr + b * cr) * size, z1 = c * size, y2 = y1 * cp - z1 * sp, z2 = y1 * sp + z1 * cp; return [x + x1 * cy + z2 * sy, y + y2, z - x1 * sy + z2 * cy]; }; };

export function placeGuns() {
  for (const mission of J('missions.json')) {
    const place = J(mission.id + '.json'), rail = new Rail(place.rails[mission.rail].points), guns = [], round = (v) => Math.round(v * 100) / 100;
    const add = (kind, world, face = 0) => guns.push({ kind, world: world.map(round), face: round(face) });
    const way = []; for (let t = 0; t < rail.time; t += 0.25) way.push(rail.at(t).p);
    const close = (p) => { let b = Infinity; for (const q of way) b = Math.min(b, len(sub(q, p))); return b; };
    for (const [model, mounts] of [['Ship_CISFrigate01', MOUNTS.frigate], ['Ship_RecusantDestroyer_Gunless', MOUNTS.recusant]]) for (const s of place.scenery[model] ?? []) { const to = turned(s); for (const [kind, x, y, z, face] of mounts) { const p = to([x, y, z]); if (close(p) < 300) add(kind, p, face + s[3]); } }
    const { ground } = SCRIPTS[mission.id];
    // under a bridge: where its lowest face is above the player's way, three to a bridge
    const hanging = ([from, to]) => { for (const [name, all] of Object.entries(place.scenery)) if (/Bridge/.test(name)) for (const s of all) { let best = null; for (let t = from; t <= to; t += 0.1) { const p = rail.at(t).p, d = Math.hypot(p[0] - s[0], p[2] - s[2]); if (!best || d < best.d) best = { d, t }; } if (best.d > 90) continue;
      const low = surface(join(WEB, 'glb/sf', name + '.glb'), turned(s), true), f = rail.frame(best.t, 0.5), flat = Math.hypot(f.side[0], f.side[2]) || 1; let n = 0;
      for (const z of [-14, 14, 0, -26, 26]) for (const x of [0, 6, -6, 12, -12, 18, -18]) { if (n >= 3) break; const q = toWorld(f, [x, 0, 0]), px = q[0] + f.side[0] / flat * z, pz = q[2] + f.side[2] / flat * z, y = low(px, pz); if (y !== null && y > f.p[1] + 4 && y < f.p[1] + 60) { add('hanging', [px, y, pz], Math.atan2(-f.ahead[0], -f.ahead[2])); n++; break; } } } };
    if (ground.length) { const high = surface(join(WEB, 'sf', mission.zone + '.glb')); for (const g of ground) { if (g.hang) { hanging(g.hang); continue; } const f = rail.frame(g.at, 0.5), flat = Math.hypot(f.side[0], f.side[2]) || 1; let y = null, z = g.z; const on = Math.hypot(f.ahead[0], f.ahead[2]) || 1, at = () => [f.p[0] + f.side[0] / flat * z + f.ahead[0] / on * (g.back ?? 0), 0, f.p[2] + f.side[2] / flat * z + f.ahead[2] / on * (g.back ?? 0)];
      const p = at(); y = high(p[0], p[2]); if (y === null) { console.log('  no ground for', mission.id, g.kind, g.at); continue; } if (y > f.p[1] + 25) { z *= 0.5; const q = at(); y = high(q[0], q[2]) ?? y; p[0] = q[0]; p[2] = q[2]; } p[1] = y; add(g.kind, p, Math.atan2(-f.ahead[0], -f.ahead[2])); } }
    if (mission.id === 'malevolence') { const high = surface(join(WEB, 'glb/sf/Ship_Malevolence.glb'), turned(place.scenery.Ship_Malevolence[0])); let k = 0;
      for (let t = 40; t < 150; t += 2.6) for (const z of t < 90 ? [-34, 34] : [-75, -34, 34, 75]) { const f = rail.frame(t, 0.5), p = toWorld(f, [0, 0, z + (k % 3 - 1) * 9]), y = high(p[0], p[2], f.p[1] + 5); if (y !== null && f.p[1] - y < 150) add(k++ % 2 ? 'hullgun' : 'hullgun2', [p[0], y, p[2]], Math.atan2(-f.ahead[0], -f.ahead[2])); } }
    // the clones' camp in Felucia's jungle: a blaster turret on two corners of every platform and troopers around it, as filmed
    const friends = []; for (const s of [...(place.scenery.TD_Platform_3x3 ?? []), ...(place.scenery.TD_Platform_2x2 ?? [])]) if (mission.id === 'feluciaground') { const to = turned(s), high = surface(join(WEB, 'sf', mission.zone + '.glb'));
      for (const at of [[-6, 2.38, -11], [12, 2.38, 5]]) friends.push(['td/Tower_BlasterTurret_Rank1', ...to(at).map(round), round(s[3] + Math.PI)]);
      for (const at of [[-11, 0, 2], [-12, 0, 5], [3, 0, 12], [18, 0, -3]]) { const p = to(at), y = high(p[0], p[2]); if (y !== null) friends.push(['actors/Clone', round(p[0]), round(y), round(p[2]), round(s[3] + at[2])]); } }
    place.friends = friends; place.guns = guns; writeFileSync(join(WEB, 'sf', mission.id + '.json'), JSON.stringify(place));
    const kinds = {}; for (const g of guns) kinds[g.kind] = (kinds[g.kind] ?? 0) + 1; console.log(mission.id.padEnd(14), guns.length, 'guns', JSON.stringify(kinds));
  }
}
