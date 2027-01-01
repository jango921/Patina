import * as THREE from 'three';
import { Capsule } from 'three/addons/math/Capsule.js';
import { Avatar } from './avatar.js';
import { findPath, floorUnder } from './path.js';
import { loadDDS } from './textures.js';


const RADIUS = 0.35, HEIGHT = 1.8, GRAVITY = 24, JUMP = 7.5, AIR_JUMP = 6.5;
// Speeds (m/s) at which the feet stay planted in the original run and sprint clips.
const RUN = 7.8, SPRINT = 9, STEP = 1 / 120, SNAP = 0.35, HEAD = 1.5;
const CLIMB = 0.38, COYOTE = 0.1;      // highest stair he walks up (m); how long off the floor before he counts as falling (s)

// Third-person character: capsule-vs-map collision with an orbiting follow camera.
export class Player {
  constructor(camera, dom, scene, octree, { feet, yaw = 0, killY, avatar }) {
    Object.assign(this, { camera, octree, killY, yaw, scene });
    this.pitch = -0.2; this.zoom = 5; this.camDist = 5;
    this.spawn = new THREE.Vector3(...feet);
    this.vel = new THREE.Vector3();
    this.capsule = new Capsule(new THREE.Vector3(), new THREE.Vector3(), RADIUS);
    this.grounded = false; this.acc = 0; this.respawns = 0; this.enabled = true; this.invert = false; this.goal = null;
    this.slope = 0; this.aloft = 0; this.leapt = false;   // steepness underfoot; time off the floor (Infinity in a jump)
    this.airJump = false; this.tapped = false;      // a second jump is left; Space went down since the last step
    this.keys = new Set();
    this.avatar = avatar || new Avatar(); this.avatar.root.rotation.y = yaw; scene.add(this.avatar.root);
    this.setFeet(this.spawn);
    this.smooth = this.spawn.clone();

    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat) this.tapped = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.drag = null; this.endTurn(); });
    // Right button held: the cursor goes away and the mouse turns him and the view, as far as you like (the mouse is held in place,
    // so it never meets the edge of the screen). Left button held and moved: the same, but only the view goes round him; he stays as he is.
    // A finger turns the view by dragging. looked: this press moved the view, so it is not a click.
    dom.addEventListener('contextmenu', e => e.preventDefault());
    const hold = () => {
      this.looked = true; document.documentElement.classList.add('turning');
      try { dom.requestPointerLock()?.catch?.(() => {}); } catch { /* still turns, up to the edge of the screen */ }
    };
    dom.addEventListener('mousedown', e => { if (e.button === 2) { this.turning = true; this.drag = [e.clientX, e.clientY]; hold(); } });
    addEventListener('mouseup', e => { if (e.button === 2) this.endTurn(); });
    // Both buttons held: he runs where the view looks, and the mouse steers him. Counted as a key, so whatever lets go of the keys stops him too.
    dom.addEventListener('mousedown', e => { if (this.turning && (e.buttons & 3) === 3) this.keys.add('BothButtons'); });
    addEventListener('mouseup', e => { if ((e.buttons & 3) !== 3) this.keys.delete('BothButtons'); });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === dom) { if (!this.turning && !this.orbiting) document.exitPointerLock(); } else this.endTurn(); });
    dom.addEventListener('pointerdown', e => { this.looked = false; if (e.pointerType !== 'mouse' || e.button === 0) this.drag = [e.clientX, e.clientY]; });
    addEventListener('pointerup', () => { if (this.turning) return; this.drag = null; this.endTurn(); });
    addEventListener('pointercancel', () => { this.drag = null; this.endTurn(); });
    addEventListener('pointermove', e => {
      if (!this.drag) return;
      if (e.pointerType === 'mouse' && !this.turning && !this.orbiting) {   // a hand shakes a little in a click
        if (Math.abs(e.clientX - this.drag[0]) + Math.abs(e.clientY - this.drag[1]) <= 6) return;
        this.orbiting = true; this.drag = [e.clientX, e.clientY]; return hold();
      }
      const held = document.pointerLockElement === dom, dx = held ? e.movementX : e.clientX - this.drag[0], dy = held ? e.movementY : e.clientY - this.drag[1];
      this.yaw -= dx * 0.0045;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * (this.invert ? -0.0035 : 0.0035), -1.2, 0.6);
      this.drag = [e.clientX, e.clientY];
    });
    dom.style.touchAction = 'none';
    dom.addEventListener('wheel', e => {
      e.preventDefault(); if (this.view) return; this.zoom = THREE.MathUtils.clamp(this.zoom + Math.sign(e.deltaY) * 0.6, 2, 10);
    }, { passive: false });
  }

  // Turn the camera round to his front while the My Character window is open. zoom: distance, height: what it looks at;
  // aside: how far to the right of the middle he stands, as a part of the screen. Dragging still turns the view.
  present(view) {
    if (view && !this.view) {
      const rot = this.avatar.root.rotation, eye = this.smooth.clone().add(new THREE.Vector3(0, HEAD, 0));
      const open = (a) => Math.min(3.5, this.octree.rayIntersect(new THREE.Ray(eye, new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))))?.distance ?? 9);
      let best = rot.y;                                   // keep his direction unless a wall is in the way
      if (open(best) < 3.2) for (let i = 1; i < 12; i++) if (open(rot.y + i * Math.PI / 6) > open(best) + 0.1) best = rot.y + i * Math.PI / 6;
      this.before = { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom };
      rot.y = best; this.yaw = best + Math.PI; this.pitch = -0.04; this.vel.set(0, this.vel.y, 0);
    }
    if (!view && this.view) { Object.assign(this, this.before); this.camera.clearViewOffset(); }
    this.view = view;
    if (view) { this.zoom = view.zoom; this.setAside(); }
  }
  // The view goes to the front of the one he talks to, who stands a little right of the middle, seen down to the belt (as filmed). null: back.
  face(root) {
    if (!root) { this.facing = null; return; }
    const way = new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y)), at = root.position.clone(); at.y += 1.45;
    const d = Math.min(2.3, (this.octree.rayIntersect(new THREE.Ray(at, way))?.distance ?? 9) - 0.2), eye = at.clone().addScaledVector(way, d); at.addScaledVector(new THREE.Vector3(-way.z, 0, way.x), 0.25); at.y -= 0.15;
    this.vel.set(0, this.vel.y, 0); this.facing = { eye, at };
  }
  setAside() { if (this.view) this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * this.view.aside, 0, innerWidth, innerHeight); }

  endTurn() {
    if (!this.turning && !this.orbiting) return;
    this.turning = this.orbiting = false; this.drag = null; this.keys.delete('BothButtons'); document.documentElement.classList.remove('turning');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // Run to the clicked place, with the game's green target on it. crowd: people to go round.
  goTo(p, crowd = []) {
    if (!this.enabled) return;
    this.goal = null; this.search = findPath(this.octree, this.feet, p, crowd); this.think();
  }
  // A few ms of searching in each frame; a clear way is found at once.
  think() {
    const end = performance.now() + 2; let s; do s = this.search.next(); while (!s.done && performance.now() < end);
    if (!s.done) return; this.search = null;
    const path = s.value, [x, z] = path.way.shift() ?? []; if (x === undefined) return;
    this.goal = { x, z, way: path.way, best: Infinity, wait: 0 };
    const m = this.target ??= this.makeTarget(), f = floorUnder(this.octree, path.x, path.y + 0.5, path.z);
    m.position.set(path.x, f?.y ?? path.y, path.z).addScaledVector(f?.normal ?? THREE.Object3D.DEFAULT_UP, 0.03);
    m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, f?.normal ?? THREE.Object3D.DEFAULT_UP); this.shownFor = 0;
  }
  makeTarget() {
    const shape = new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: loadDDS('clicktomove.dds'), transparent: true, depthWrite: false, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.name = 'ClickTarget'; m.renderOrder = 2; this.scene.add(m); return m;
  }
  get feet() { const p = this.capsule.start; return new THREE.Vector3(p.x, p.y - RADIUS, p.z); }
  setFeet(v) {
    this.capsule.start.set(v.x, v.y + RADIUS, v.z);
    this.capsule.end.set(v.x, v.y + HEIGHT - RADIUS, v.z);
  }

  // Move to another room. lowest: the height of its lowest entrance; the net for whoever falls off the map hangs below that, not below where he came in.
  enter(octree, feet, yaw, indoor, lowest = feet[1]) {
    this.octree = octree; this.spawn.set(...feet); this.killY = Math.min(feet[1], lowest) - (indoor ? 25 : 5);
    this.vel.set(0, 0, 0); this.keys.clear(); this.tapped = false; this.drag = null; this.goal = this.search = null; this.acc = 0;
    this.setFeet(this.spawn); this.smooth.copy(this.spawn); this.eye = undefined; this.slope = 0; this.leapt = false;
    this.yaw = yaw; this.pitch = -0.2; this.avatar.root.rotation.y = yaw; this.camDist = Math.min(this.zoom, 3);
  }

  // Out of everything he is in. A floor, stair edge or slope only lifts him, straight up, so that he stays where he stands;
  // walls push him sideways.
  resolve() {
    let floor = false; const { capsule, vel } = this, near = [];
    for (let i = 0; i < 4; i++) {
      let met = false; near.length = 0; this.octree.getCapsuleTriangles(capsule, near);
      for (const triangle of near) {
        const hit = this.octree.triangleCapsuleIntersect(capsule, triangle); if (!hit || hit.depth < 1e-5) continue;
        const { normal, depth } = hit, into = normal.dot(vel); met = true;
        if (normal.y > 0.5) { floor = true; if (into < 0) vel.y = Math.max(vel.y, 0); capsule.translate(normal.set(0, depth / normal.y, 0)); }
        else { if (into < 0) vel.addScaledVector(normal, -into); capsule.translate(normal.multiplyScalar(depth)); }
      }
      if (!met) break;
    }
    this.holdBack();
    return this.octree.lift?.carry(this) || floor;
  }
  // The room's walls nobody sees, [x0, z0, x1, z1, bottom, top]: he stays on the side he is on. They stop neither the view nor clicks.
  holdBack() {
    const c = this.capsule, feet = c.start.y - RADIUS;
    for (const [x0, z0, x1, z1, bottom, top] of this.octree.walls ?? []) {
      if (feet > top || feet + HEIGHT < bottom) continue;
      const ax = x1 - x0, az = z1 - z0, u = THREE.MathUtils.clamp(((c.start.x - x0) * ax + (c.start.z - z0) * az) / (ax * ax + az * az || 1), 0, 1);
      const dx = c.start.x - x0 - ax * u, dz = c.start.z - z0 - az * u, d = Math.hypot(dx, dz); if (d >= RADIUS || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, into = this.vel.x * nx + this.vel.z * nz;
      c.translate(new THREE.Vector3(nx * (RADIUS - d), 0, nz * (RADIUS - d))); if (into < 0) { this.vel.x -= nx * into; this.vel.z -= nz * into; }
    }
  }

  // Walk one step on the floor, up any stair in the way. Returns false if this is not a stair (or there is no room above it);
  // then nothing has moved. x, z: how far he wants to go.
  climb(x, z) {
    const d = Math.hypot(x, z), feet = this.feet, reach = RADIUS + 0.05;
    const f = floorUnder(this.octree, feet.x + x / d * reach, feet.y + CLIMB + 0.02, feet.z + z / d * reach, CLIMB + SNAP);
    if (!f || f.normal.y < 0.6) return false;             // a wall, a steep slope or a drop
    const keep = this.capsule.clone(), free = () => !this.octree.capsuleIntersect(this.capsule), up = new THREE.Vector3();
    this.capsule.translate(up.set(x, CLIMB, z));
    if (!free()) { this.capsule.copy(keep); return false; }
    let open = 0, shut = CLIMB + SNAP;                    // let him down until he touches: first coarsely, then exactly
    for (let y = 0.08; y < shut; y += 0.08) {
      this.capsule.translate(up.set(0, open - y, 0));
      if (!free()) { this.capsule.translate(up.set(0, y - open, 0)); shut = y; break; }
      open = y;
    }
    if (shut === CLIMB + SNAP) { this.capsule.copy(keep); return false; }
    for (let i = 0; i < 6; i++) {
      const y = (open + shut) / 2;
      this.capsule.translate(up.set(0, open - y, 0));
      if (free()) open = y; else { this.capsule.translate(up.set(0, y - open, 0)); shut = y; }
    }
    return true;
  }

  step(dt) {
    const k = this.keys, on = (...c) => this.enabled && !this.fly && c.some(x => k.has(x)) ? 1 : 0;
    const f = on('KeyW', 'ArrowUp', 'BothButtons') - on('KeyS', 'ArrowDown');
    const r = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft');
    const len = Math.hypot(f, r) || 1, sp = on('ShiftLeft', 'ShiftRight') ? SPRINT : RUN;
    this.sprinting = sp === SPRINT;                        // what he means to do: in a turn he slows down for a moment, but goes on sprinting
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let tx = (-s * f + c * r) / len * sp, tz = (-c * f - s * r) / len * sp;
    if (f || r || !this.enabled) this.goal = this.search = null;
    if (this.goal) {                                      // click to move: corner by corner, until arrived or stuck
      const g = this.goal, dx = g.x - this.capsule.start.x, dz = g.z - this.capsule.start.z, d = Math.hypot(dx, dz);
      if (d < g.best - 0.05) { g.best = d; g.wait = 0; } else g.wait += dt;
      if (d < 0.3 && g.way.length) { [g.x, g.z] = g.way.shift(); g.best = Infinity; g.wait = 0; }
      else if (d < 0.3 || g.wait > 0.6) this.goal = null; else { tx = dx / d * sp; tz = dz / d * sp; }
    }
    const a = 1 - Math.exp(-(this.grounded ? 14 : 4) * dt);
    this.vel.x += (tx - this.vel.x) * a; this.vel.z += (tz - this.vel.z) * a;
    if (this.grounded && !tx && !tz && Math.hypot(this.vel.x, this.vel.z) < 0.05) this.vel.x = this.vel.z = 0;     // he stands

    const was = this.grounded;
    const tapped = this.tapped && this.enabled && !this.fly; this.tapped = false;
    let jumped = false;
    if (was) this.airJump = true;
    if (was && (tapped || on('Space'))) { this.vel.y = JUMP; jumped = true; this.avatar.jumped?.(); }
    else if (tapped && this.airJump) {                    // once more in the air: needs a new press, not a held key
      this.vel.y = AIR_JUMP; jumped = true; this.airJump = false;
      if (this.avatar.doubleJumped) this.avatar.doubleJumped(); else this.avatar.jumped?.();
    }
    else this.vel.y = Math.max(this.vel.y - GRAVITY * dt, -30);
    // On stairs he keeps the pace of his feet along the slope, so he covers a little less ground.
    const pace = was && !jumped ? 1 / Math.hypot(1, this.slope) : 1;
    const mx = this.vel.x * dt * pace, mz = this.vel.z * dt * pace, far = Math.hypot(mx, mz), from = this.capsule.clone(), before = this.vel.clone();
    this.capsule.translate(new THREE.Vector3(mx, this.vel.y * dt, mz));
    this.grounded = this.resolve() && !jumped;
    if (was && !jumped && far > 1e-3) {
      const got = ((this.capsule.start.x - from.start.x) * mx + (this.capsule.start.z - from.start.z) * mz) / far;
      if (got < far * 0.97) {                             // something slowed him: a stair?
        const there = this.capsule.clone();
        this.capsule.copy(from);
        if (this.climb(mx, mz)) { this.grounded = true; this.vel.set(before.x, 0, before.z); this.holdBack(); } else this.capsule.copy(there);
      }
    }
    if (was && this.grounded) this.vel.y = Math.min(this.vel.y, 0);     // a stair's edge must not throw him into the air

    // Stay glued to steps and slopes when walking down.
    if (was && !this.grounded && !jumped && this.vel.y <= 0) {
      const keep = this.capsule.clone(), v = this.vel.clone();
      for (let d = 0; d < SNAP && !this.grounded; d += 0.07) {
        this.capsule.translate(new THREE.Vector3(0, -0.07, 0));
        this.grounded = this.resolve();
      }
      if (!this.grounded) { this.capsule.copy(keep); this.vel.copy(v); }
    }
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;
    const rise = this.grounded && was && far > 1e-3 ? Math.min(1, Math.abs(this.capsule.start.y - from.start.y) / far) : 0;
    this.slope += (rise - this.slope) * (1 - Math.exp(-8 * dt));
    this.aloft = this.grounded ? 0 : jumped || this.leapt ? Infinity : this.aloft + dt;
    this.leapt = !this.grounded && (jumped || this.leapt);
    if (this.capsule.start.y < this.killY) {   // safety net: off the edge of the map
      this.setFeet(this.spawn); this.vel.set(0, 0, 0); this.respawns++;
    }
  }

  // Free camera: starts where the view is and goes where the keys say. The speed is ours.
  soar(dt) {
    if (!this.fly) { this.aloftAt = null; return; }
    const at = this.aloftAt ??= this.camera.position.clone(), on = (...c) => +(this.enabled && c.some((x) => this.keys.has(x)));
    const go = new THREE.Vector3(on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), 0, on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp', 'BothButtons')).applyQuaternion(this.camera.quaternion); go.y += on('Space');
    if (go.lengthSq()) at.addScaledVector(go.normalize(), dt * (on('ShiftLeft', 'ShiftRight') ? 2 : 1) * RUN).clamp(...this.fly);
    this.camera.position.copy(at); this.avatar.root.visible = true;
  }

  update(dt) {
    if (this.search) this.think();
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= STEP) { this.step(STEP); this.acc -= STEP; }

    const feet = this.feet, speed = Math.hypot(this.vel.x, this.vel.z);
    // Smooth height only, so steps don't jolt the view.
    if (this.smooth.distanceTo(feet) > 3) this.smooth.copy(feet);
    this.smooth.set(feet.x, THREE.MathUtils.damp(this.smooth.y, feet.y, 18, dt), feet.z);
    // The view rises more softly than he does: stairs pass under it as a ramp.
    this.eye = Math.abs((this.eye ?? feet.y) - feet.y) > 3 ? feet.y : THREE.MathUtils.damp(this.eye ?? feet.y, this.smooth.y, this.leapt ? 18 : 12, dt);
    const root = this.avatar.root;
    root.position.copy(this.smooth);
    if (speed > 0.4) {
      const want = Math.atan2(-this.vel.x, -this.vel.z);
      const diff = Math.atan2(Math.sin(want - root.rotation.y), Math.cos(want - root.rotation.y));
      root.rotation.y += diff * Math.min(1, dt * 12);
    }
    else if (this.turning && !this.view) root.rotation.y = this.yaw;        // standing still, he turns with the mouse
    if (this.target) { this.target.visible = !!this.goal; this.shownFor += dt; this.target.scale.setScalar(1 + 0.12 * Math.cos(this.shownFor * 7)); }
    this.avatar.update(dt, speed, this.aloft < COYOTE, this.sprinting);

    // Follow camera, pulled in when the map is in the way.
    const target = this.smooth.clone(); target.y = this.eye; target.y += this.look = THREE.MathUtils.damp(this.look ?? HEAD, this.view?.height ?? HEAD, 8, dt);
    const back = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const hit = this.octree.rayIntersect(new THREE.Ray(target, back));
    const dist = Math.max(0.3, Math.min(this.zoom, hit ? hit.distance - 0.25 : Infinity));
    this.camDist = dist < this.camDist ? dist : THREE.MathUtils.damp(this.camDist, dist, 6, dt);
    this.camera.position.copy(target).addScaledVector(back, this.camDist);
    this.camera.lookAt(target);
    if (this.facing) { this.camera.position.copy(this.facing.eye); this.camera.lookAt(this.facing.at); this.camDist = 0; }      // he talks to someone
    root.visible = this.camDist > 0.8;
    this.soar(dt);
  }
}
