// The way to a clicked place: straight if nothing is in between, else around walls, tables and people.
import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';

const CELL = 0.5, WIDE = 0.35, TALL = 1.8, LIFT = 0.4, UP = 0.6, DOWN = 0.9, MOST = 20000, STOREY = 2;
const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), body = new Capsule(new THREE.Vector3(), new THREE.Vector3(), WIDE - 0.04), n = new THREE.Vector3();

export function floorUnder(octree, x, y, z, deep = 60) {
  ray.origin.set(x, y, z);
  const hit = octree.rayIntersect(ray), lift = octree.lift?.under(x, y, z);
  if (lift !== undefined && lift !== null && y - lift < Math.min(deep, hit?.distance ?? Infinity)) return { y: lift, normal: new THREE.Vector3(0, 1, 0) };
  return hit && hit.distance < deep ? { y: y - hit.distance, normal: hit.triangle.getNormal(n).clone() } : null;
}

// Is one of the room's walls nobody sees, [x0, z0, x1, z1, bottom, top], in the way of someone standing there?
function walled(walls, x, y, z) {
  for (const [x0, z0, x1, z1, bottom, top] of walls ?? []) {
    if (y > top || y + TALL < bottom) continue;
    const ax = x1 - x0, az = z1 - z0, u = Math.max(0, Math.min(1, ((x - x0) * ax + (z - z0) * az) / (ax * ax + az * az || 1)));
    if (Math.hypot(x - x0 - ax * u, z - z0 - az * u) < WIDE - 0.04) return true;
  }
  return false;
}

// Returns the corners of the way as [x, z] and the height at its end. crowd: [[x, z], ...] to keep clear of.
// A long search takes a while: it stops at every `yield`, so the caller can spread it over several frames.
export function* findPath(octree, from, to, crowd = []) {
  // the height one can stand at when coming from height y, or null
  const stand = (x, z, y) => {
    const f = floorUnder(octree, x, y + 1.1, z, 1.1 + DOWN);
    if (!f || f.y - y > UP || Math.abs(f.normal.y) < 0.6) return null;
    if (walled(octree.walls, x, f.y, z)) return null;
    for (const c of crowd) if (Math.hypot(c[0] - x, c[1] - z) < 0.6 && Math.hypot(c[0] - from.x, c[1] - from.z) > 0.7) return null;
    body.start.set(x, f.y + WIDE + LIFT, z); body.end.set(x, f.y + TALL - WIDE, z);
    return octree.capsuleIntersect(body) ? null : f.y;
  };
  const line = function* (a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.ceil(d / 0.3); let y = a.y;
    for (let i = 1; i <= steps; i++) { y = stand(a.x + (b.x - a.x) * i / steps, a.z + (b.z - a.z) * i / steps, y); if (y === null) return null; yield; }
    return y;
  };
  const near = (y) => y !== null && Math.abs(y - to.y) < 1;
  if (near(yield* line(from, to))) return { way: [[to.x, to.z]], y: to.y, x: to.x, z: to.z };

  // A* over a grid that starts at his feet; one spot counts once for every floor above another
  const spot = (i, j, y) => i + ',' + j + ',' + Math.round((y - from.y) / STOREY);
  const goal = (p) => Math.hypot(to.x - p.x, to.z - p.z) + Math.abs(to.y - p.y) * 0.5;
  const start = { i: 0, j: 0, x: from.x, y: from.y, z: from.z, g: 0, back: null }; start.f = start.h = goal(start);
  const seen = new Map([[spot(0, 0, from.y), start]]), heap = [start]; let best = start, count = 0;
  const push = (p) => { let k = heap.push(p) - 1; while (k) { const u = (k - 1) >> 1; if (heap[u].f <= p.f) break; heap[k] = heap[u]; k = u; } heap[k] = p; };
  const pop = () => { const top = heap[0], p = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= p.f) break; heap[k] = heap[c]; k = c; } heap[k] = p; } return top; };
  while (heap.length && count++ < MOST) {
    const p = pop(); if (p.done) continue; p.done = true;
    if (p.h < best.h) best = p;
    if (p.h < CELL) break;
    yield;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const i = p.i + di, j = p.j + dj, x = from.x + i * CELL, z = from.z + j * CELL, g = p.g + Math.hypot(di, dj) * CELL, same = seen.get(spot(i, j, p.y));
      if (same && Math.abs(same.y - p.y) < UP && (same.done || same.g <= g)) continue;     // been there: saves looking at the floor
      const y = stand(x, z, p.y); if (y === null) continue;
      const key = spot(i, j, y), old = seen.get(key); if (old && (old.done || old.g <= g)) continue;
      if (di && dj && (stand(x, p.z, p.y) === null || stand(p.x, z, p.y) === null)) continue;     // no cutting corners
      const q = { i, j, x, y, z, g, back: p }; q.h = goal(q); q.f = g + q.h; seen.set(key, q); push(q);
    }
  }
  const all = []; for (let p = best; p; p = p.back) all.unshift(p);
  const last = near(yield* line(best, to)) ? { x: to.x, y: to.y, z: to.z } : best; if (last !== best) all.push(last);
  const way = []; let a = 0;                              // pull the string tight
  while (a < all.length - 1) { let b = Math.min(all.length - 1, a + 40); while (b > a + 1 && (yield* line(all[a], all[b])) === null) b--; way.push([all[b].x, all[b].z]); a = b; }
  return { way, x: last.x, y: last.y, z: last.z };
}
