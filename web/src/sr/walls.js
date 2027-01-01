// What the bikes run on and into: the original collision of a track (tools/build-sr.mjs), looked up in squares. Runs in the browser and in node (tools/sim-sr.mjs).
const CELL = 8, FLAT = 0.35;                               // m; how level a face must be to ride on it
// The kinds in the files. 2 to 43 are what the ground is made of, 5 are the checkpoints across the track, 10 the walls; 1 stands on props.
export const GATE = 5, WALL = 10, SNOW = 40;

export class Walls {
  constructor(buffer) {
    const [n, v, t] = new Uint32Array(buffer, 0, 3), head = new Uint32Array(buffer, 12, n * 3), pos = this.pos = new Float32Array(buffer, 12 + n * 12, v * 3), idx = this.idx = new Uint32Array(buffer, 12 + n * 12 + v * 12, t * 3);
    this.kind = new Uint8Array(t); this.normal = new Float32Array(t * 3); this.cells = new Map(); this.seen = new Uint32Array(t); this.turn = 0; const gates = [];
    for (let k = 0; k < n; k++) this.kind.fill(head[k * 3], head[k * 3 + 1], head[k * 3 + 1] + head[k * 3 + 2]);
    for (let i = 0; i < t; i++) {
      const [a, b, c] = [idx[i * 3] * 3, idx[i * 3 + 1] * 3, idx[i * 3 + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1; this.normal.set([nx / l, ny / l, nz / l], i * 3);
      if (this.kind[i] === GATE) { gates.push(i); continue; }
      const xs = [pos[a], pos[b], pos[c]], zs = [pos[a + 2], pos[b + 2], pos[c + 2]];
      for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++) for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) { const key = x * 4096 + z; (this.cells.get(key) ?? this.cells.set(key, []).get(key)).push(i); }
    }
    this.gates = this.across(gates);
  }
  // Each checkpoint is a sheet of a few triangles: its two ends, its middle on the ground, and the way its faces look.
  across(list) {
    const { pos, idx } = this, up = new Map(), key = (i) => [0, 1, 2].map((k) => pos[idx[i] * 3 + k].toFixed(1)).join(), find = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
    for (const t of list) { const ks = [0, 1, 2].map((j) => key(t * 3 + j)); for (const k of ks) if (!up.has(k)) up.set(k, k); up.set(find(ks[1]), find(ks[0])); up.set(find(ks[2]), find(ks[0])); }
    const sheets = new Map(); for (const t of list) { const k = find(key(t * 3)); (sheets.get(k) ?? sheets.set(k, []).get(k)).push(t); }
    return [...sheets.values()].map((ts) => {
      const nx = this.normal[ts[0] * 3], nz = this.normal[ts[0] * 3 + 2], l = Math.hypot(nx, nz) || 1, way = [nx / l, nz / l], side = [-way[1], way[0]]; let lo = null, hi = null, bottom = Infinity, top = -Infinity;
      for (const t of ts) for (let j = 0; j < 3; j++) { const p = idx[t * 3 + j] * 3, s = pos[p] * side[0] + pos[p + 2] * side[1]; if (!lo || s < lo.s) lo = { s, x: pos[p], z: pos[p + 2] }; if (!hi || s > hi.s) hi = { s, x: pos[p], z: pos[p + 2] }; bottom = Math.min(bottom, pos[p + 1]); top = Math.max(top, pos[p + 1]); }
      return { a: [lo.x, lo.z], b: [hi.x, hi.z], way, bottom, top };
    });
  }
  // The ground under a point: the highest level face not higher than `most` above it.
  ground(x, y, z, most = 2, out = {}) {
    const list = this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)), { pos, idx, normal } = this; out.y = -Infinity; out.kind = 0; if (!list) return out;
    for (const i of list) {
      const ny = normal[i * 3 + 1]; if (Math.abs(ny) < FLAT || this.kind[i] === WALL) continue;
      const a = idx[i * 3] * 3, b = idx[i * 3 + 1] * 3, c = idx[i * 3 + 2] * 3, ax = pos[a] - x, az = pos[a + 2] - z, bx = pos[b] - x, bz = pos[b + 2] - z, cx = pos[c] - x, cz = pos[c + 2] - z;
      const u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx, e = 1e-4; if (!((u >= -e && v >= -e && w >= -e) || (u <= e && v <= e && w <= e))) continue;
      const h = pos[a + 1] - (normal[i * 3] * (x - pos[a]) + normal[i * 3 + 2] * (z - pos[a + 2])) / ny; if (h > y + most || h <= out.y) continue;
      const s = Math.sign(ny); out.y = h; out.kind = this.kind[i]; out.nx = normal[i * 3] * s; out.ny = ny * s; out.nz = normal[i * 3 + 2] * s;
    }
    return out;
  }
  // The first steep face that a line meets; t: how far along it, 0 to 1. Ground is left out, unless all is asked for.
  ray(x, y, z, dx, dy, dz, all = false, out = {}) {
    const { pos, idx, normal, seen } = this, turn = ++this.turn, far = Math.hypot(dx, dz), steps = Math.max(1, Math.ceil(far / (CELL / 2))); out.t = Infinity; let last = null;
    for (let s = 0; s <= steps; s++) {
      if (out.t < (s - 2) / steps) break;
      const key = Math.floor((x + dx * s / steps) / CELL) * 4096 + Math.floor((z + dz * s / steps) / CELL); if (key === last) continue; last = key; const list = this.cells.get(key); if (!list) continue;
      for (const i of list) {
        if (seen[i] === turn) continue; seen[i] = turn; const nx = normal[i * 3], ny = normal[i * 3 + 1], nz = normal[i * 3 + 2]; if (!all && Math.abs(ny) > 0.7) continue;
        const d = nx * dx + ny * dy + nz * dz; if (Math.abs(d) < 1e-9) continue; const a = idx[i * 3] * 3, t = (nx * (pos[a] - x) + ny * (pos[a + 1] - y) + nz * (pos[a + 2] - z)) / d; if (t < 0 || t > 1 || t >= out.t) continue;
        const px = x + dx * t, py = y + dy * t, pz = z + dz * t; let inside = true, sign = 0;
        for (let j = 0; j < 3 && inside; j++) { const p = idx[i * 3 + j] * 3, q = idx[i * 3 + (j + 1) % 3] * 3, ex = pos[q] - pos[p], ey = pos[q + 1] - pos[p + 1], ez = pos[q + 2] - pos[p + 2], fx = px - pos[p], fy = py - pos[p + 1], fz = pz - pos[p + 2]; const k = (ey * fz - ez * fy) * nx + (ez * fx - ex * fz) * ny + (ex * fy - ey * fx) * nz; if (k < -1e-3) { if (sign > 0) inside = false; sign = -1; } else if (k > 1e-3) { if (sign < 0) inside = false; sign = 1; } }
        if (inside) { const s = d > 0 ? -1 : 1; out.t = t; out.nx = nx * s; out.ny = ny * s; out.nz = nz * s; out.kind = this.kind[i]; }
      }
    }
    return out;
  }
}
