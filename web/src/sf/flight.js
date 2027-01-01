// The flight paths of Starfighter (txt/Rails.txt, RailPoints.txt): no graphics here.
// Between two points a ship needs their distance divided by the mean of their two speeds. That gives the "Total Time" of every recorded mission to within a second.
const lerp = (a, b, t) => a + (b - a) * t;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Rail {
  constructor(points) {
    this.points = points; this.at0 = [0];
    for (let i = 1; i < points.length; i++) this.at0.push(this.at0[i - 1] + len(sub(points[i], points[i - 1])) / Math.max(0.5, (points[i][4] + points[i - 1][4]) / 2));
    this.time = this.at0.at(-1);
  }
  // where a ship is t seconds after setting off: { p, roll, speed }; the way goes smoothly through the points
  at(t) {
    const P = this.points, n = P.length - 1; if (n < 1) return { p: P[0].slice(0, 3), roll: 0, speed: 0 };
    let i = 0; while (i < n - 1 && this.at0[i + 1] <= t) i++;
    const T = this.at0[i + 1] - this.at0[i] || 1, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], s = t - this.at0[i];
    const speed = lerp(b[4], c[4], Math.max(0, Math.min(1, s / T))), L = T * Math.max(0.5, (b[4] + c[4]) / 2), u = (b[4] * s + (c[4] - b[4]) * s * s / (2 * T)) / L;
    if (u < 0 || u > 1) { const k = u < 0 ? u : u - 1, from = u < 0 ? b : c; return { p: [0, 1, 2].map((j) => from[j] + (c[j] - b[j]) * k), roll: from[3], speed }; }       // straight on, beyond the ends
    // a curve that takes the lengths of its pieces into account does not swing out at sharp turns
    const k1 = Math.sqrt(len(sub(b, a))) || 1, k2 = Math.sqrt(len(sub(c, b))) || 1, k3 = Math.sqrt(len(sub(d, c))) || 1;
    const p = [0, 1, 2].map((j) => { const m1 = i ? ((b[j] - a[j]) / k1 - (c[j] - a[j]) / (k1 + k2) + (c[j] - b[j]) / k2) * k2 : c[j] - b[j], m2 = i < n - 1 ? ((c[j] - b[j]) / k2 - (d[j] - b[j]) / (k2 + k3) + (d[j] - c[j]) / k3) * k2 : c[j] - b[j], v = u * u, w = v * u;
      return (2 * w - 3 * v + 1) * b[j] + (w - 2 * v + u) * m1 + (3 * v - 2 * w) * c[j] + (w - v) * m2; });
    return { p, roll: lerp(b[3], c[3], u), speed };
  }
  // the same with its directions; soft: seconds the view looks around itself, so that it turns gently
  // lean: the roll written at the points tips the whole frame, as it tips the player's view
  frame(t, soft = 0.1, lean = 0) {
    const h = this.at(t), ahead = unit(sub(this.at(t + soft).p, this.at(t - soft).p)), side = unit(cross(ahead, Math.abs(ahead[1]) > 0.999 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, ahead);
    if (lean && h.roll) { const c = Math.cos(h.roll * lean), s = Math.sin(h.roll * lean); return { ...h, ahead, side: add(side.map((q) => q * c), up, s), up: add(up.map((q) => q * c), side, -s) }; }
    return { ...h, ahead, side, up };
  }
}
// Patterns around the player: x ahead, y up, z to the side
export const toWorld = (f, r) => [0, 1, 2].map((k) => f.p[k] + f.ahead[k] * r[0] + f.up[k] * r[1] + f.side[k] * r[2]);
export const toLocal = (f, w) => { const d = sub(w, f.p); return [dot(d, f.ahead), dot(d, f.up), dot(d, f.side)]; };
