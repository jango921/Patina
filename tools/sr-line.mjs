// The way round a track, worked out from its collision: the cheapest way through its checkpoints that keeps off the walls. Rivals ride along it, and it tells how far round everybody is. The line is ours, as the original one was on the server.
const STEP = 2.5, APART = 4, HIGH = 0.9, CLEAR = 9;         // m: squares of the search, points of the line, height at which it feels for walls, and how far off them it would like to be

export function lineOf(walls, gates) {
  const g = {}, r = {}, e = {}, far = new Map(), G = gates.map((i) => walls.gates[i]), key = (i, k, y) => `${i},${k},${Math.round(y / 5)}`;
  const open = (x, y, z, dx, dz) => { const h = walls.ray(x, y + HIGH, z, dx, 0, dz, false, r); return h.t === Infinity ? 1 : h.t; };
  const edge = (x, y, z, cx, cz) => { for (const d of [3, 6, CLEAR]) { walls.ground(x + cx * d, y, z + cz * d, 1 + d * 0.8, e); if (!(e.y > y - 3 - d * 0.8)) return (d - 3) / CLEAR; } return 1; };      // a drop beside the road counts as a wall
  const clear = (x, y, z) => { let m = 1; for (let a = 0; a < 8; a++) m = Math.min(m, open(x, y, z, CLEAR * Math.cos(a * Math.PI / 4), CLEAR * Math.sin(a * Math.PI / 4)), edge(x, y, z, Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4))); return m * CLEAR; };
  const middle = (q) => [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2];
  const on = (q, x, z, px, pz) => { const s = (x - q.a[0]) * q.way[0] + (z - q.a[1]) * q.way[1], t = (px - q.a[0]) * q.way[0] + (pz - q.a[1]) * q.way[1]; if (!(t < 0 && s >= 0) && !(t > 0 && s <= 0)) return false; const wx = q.b[0] - q.a[0], wz = q.b[1] - q.a[1], u = ((x - q.a[0]) * wx + (z - q.a[1]) * wz) / (wx * wx + wz * wz); return u > -0.02 && u < 1.02; };
  // (either way through: on the second track of Coruscant some of them face the other way, as the third shares them)
  // from one checkpoint to the next, over squares; cost: metres, more of them near a wall
  function search(from, q) {
    const [tx, tz] = middle(q), heap = [], best = new Map(), put = (n) => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p].f <= n.f) break; heap[i] = heap[p]; i = p; } heap[i] = n; }, pull = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= n.f) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    const start = { x: from.x, y: from.y, z: from.z, c: 0, f: 0, up: null }; put(start); let left = 250000;
    while (heap.length && left--) {
      const n = pull(), k = key(Math.round(n.x / STEP), Math.round(n.z / STEP), n.y); if (best.has(k) && best.get(k) < n.c) continue;
      if (n.up && on(q, n.x, n.z, n.up.x, n.up.z) && n.y > q.bottom - 12 && n.y < q.top + 12) { const out = []; for (let m = n; m; m = m.up) out.unshift(m); return out; }
      for (let a = 0; a < 16; a++) {
        const w = a * Math.PI / 8, l = a % 2 ? STEP * 2.236 : a % 4 ? STEP * 1.414 : STEP, x = (Math.round(n.x / STEP) + Math.round(Math.cos(w) * l / STEP)) * STEP, z = (Math.round(n.z / STEP) + Math.round(Math.sin(w) * l / STEP)) * STEP, dx = x - n.x, dz = z - n.z, d = Math.hypot(dx, dz); if (!d) continue;
        walls.ground(x, n.y, z, 1 + d * 0.8, g); const y = g.y; if (!(y > n.y - 1.2 - d * 1.5)) continue;                   // one can ride up a little, and drop further
        if (open(n.x, n.y, n.z, dx, dz) < 1) continue; const kk = key(Math.round(x / STEP), Math.round(z / STEP), y); let free = far.get(kk); if (free === undefined) far.set(kk, free = clear(x, y, z));
        const c = n.c + d * (1 + 12 * ((CLEAR - free) / CLEAR) ** 2) + Math.abs(y - n.y) * 0.5; if (best.has(kk) && best.get(kk) <= c) continue; best.set(kk, c); put({ x, y, z, c, f: c + Math.hypot(tx - x, tz - z) * 0.9, up: n });
      }
    }
    return null;
  }
  const seat = (x, z, y) => { walls.ground(x, y, z, 3, g); return g.y; }, [mx, mz] = middle(G[0]); let all = null;
  for (let turn = 0; turn < 2; turn++) {                    // the second time it begins where the first came round
    let at = all ? all[all.length - 1] : { x: mx, z: mz, y: seat(mx, mz, G[0].top) }; if (!(at.y > -1e9)) at.y = (G[0].bottom + G[0].top) / 2; const pts = [];
    for (let i = 1; i <= G.length; i++) { const way = search(at, G[i % G.length]); if (!way) { console.warn('  no way to checkpoint', gates[i % G.length]); return null; } pts.push(...way.slice(1).map((n) => ({ x: n.x, y: n.y, z: n.z }))); at = pts[pts.length - 1]; } all = pts;
  }
  const even = (p) => { const out = [], n = p.length; let left = 0; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); for (; left < l; left += APART) { const u = left / l; out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u }); } left -= l; } return out; };
  let p = even(all);
  const room = p.map((q) => clear(q.x, q.y, q.z)); let free = 0;
  for (let k = 0; k < 120; k++) p = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], x = (a.x + b.x + 2 * q.x) / 4, z = (a.z + b.z + 2 * q.z) / 4, y = seat(x, z, q.y); return y > q.y - 3 && open(q.x, q.y, q.z, x - q.x, z - q.z) === 1 && (free = clear(x, y, z), free >= 4.5 || free >= room[i]) ? (room[i] = free, { x, y, z }) : q; });
  p = even(p); const fix = (v) => +v.toFixed(2);
  return p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, y = seat(q.x, q.z, q.y); return [fix(q.x), fix(y > -1e9 ? y : q.y), fix(q.z), fix(40 * open(q.x, q.y, q.z, -nx * 40, -nz * 40)), fix(40 * open(q.x, q.y, q.z, nx * 40, nz * 40))]; });       // x, y, z, room to the left, to the right
}
