// The Training Room's two moving platforms. They go up and down by themselves: up, a rest, down, a rest.
import * as THREE from 'three';

export class Lift {
  constructor(root, def) { Object.assign(this, def, { root, clock: 0 }); this.set(); }
  // height of the platform's top: it takes rise / speed seconds of each `turn` and rests for what is left
  set() {
    const go = this.rise / this.speed, t = this.clock % (this.turn * 2), up = Math.min(1, t / go), down = Math.min(1, Math.max(0, (t - this.turn) / go));
    this.falling = down > 0 && down < 1; this.y = this.low + this.rise * (up - down) + this.thick;
    this.root.position.set(this.x, this.y - this.thick, this.z);
  }
  over(x, z, more = 0) { return Math.abs(x - this.x) <= this.half + more && Math.abs(z - this.z) <= this.half + more; }
  under(x, y, z) { return this.over(x, z) && this.y <= y ? this.y : null; }
  // hold up whoever has his feet at the platform's top; called by the player after he has met the walls
  carry(player) {
    const c = player.capsule, feet = c.start.y - c.radius, deep = this.y - feet;
    if (deep < -0.08 || deep > 0.45 || player.vel.y > 0.01 || !this.over(c.start.x, c.start.z, 0.1)) return false;   // -0.08: stay on it while it sinks
    c.start.y += deep; c.end.y += deep; player.vel.y = 0;
    return true;
  }
  update(dt, feet) {
    const beneath = this.over(feet.x, feet.z, 0.5) && feet.y < this.y - 0.4 && this.y - feet.y < 2.3;
    if (beneath && this.falling) return;                  // it does not come down on anyone (ours)
    this.clock += dt; this.set();
  }
  // where a line of sight meets the platform
  hit(ray) {
    const p = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.y), new THREE.Vector3());
    return p && ray.direction.y < 0 && this.over(p.x, p.z) ? p : null;
  }
}
// all of a room's platforms as one
export class Lifts {
  constructor(list) { this.list = list; }
  under(x, y, z) { let best = null; for (const l of this.list) { const h = l.under(x, y, z); if (h !== null && (best === null || h > best)) best = h; } return best; }
  carry(player) { return this.list.some((l) => l.carry(player)); }
  update(dt, feet) { for (const l of this.list) l.update(dt, feet); }
  hit(ray) { return this.list.map((l) => l.hit(ray)).filter(Boolean).sort((a, b) => a.distanceTo(ray.origin) - b.distanceTo(ray.origin))[0] ?? null; }
}
