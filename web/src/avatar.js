import * as THREE from 'three';

// Original explorer character, built from primitives and animated procedurally.
// Origin is at the feet; the character faces -Z.
export class Avatar {
  constructor() {
    this.root = new THREE.Group();
    this.phase = 0; this.blend = 0;
    const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
    const coat = mat(0xd9713c), trim = mat(0xf3e3c3), dark = mat(0x2c3546), skin = mat(0xb97a56), hair = mat(0x3b2430);
    const glow = mat(0x5ff0c0, { emissive: 0x2fbf90, emissiveIntensity: 0.9 });
    const add = (parent, geo, m, x, y, z) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o;
    };
    this.body = new THREE.Group(); this.root.add(this.body);
    add(this.body, new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), coat, 0, 1.13, 0).scale.z = 0.75;
    add(this.body, new THREE.CylinderGeometry(0.2, 0.27, 0.26, 14), coat, 0, 0.84, 0).scale.z = 0.8;
    add(this.body, new THREE.TorusGeometry(0.17, 0.05, 8, 18), trim, 0, 1.42, 0).rotation.x = Math.PI / 2;
    add(this.body, new THREE.BoxGeometry(0.3, 0.38, 0.15), dark, 0, 1.16, 0.22);
    add(this.body, new THREE.BoxGeometry(0.18, 0.05, 0.02), glow, 0, 1.24, 0.3);
    add(this.body, new THREE.SphereGeometry(0.165, 18, 14), skin, 0, 1.6, 0);
    add(this.body, new THREE.SphereGeometry(0.18, 18, 12, 0, Math.PI * 2, 0, 1.7), hair, 0, 1.63, 0.025);
    add(this.body, new THREE.SphereGeometry(0.07, 10, 8), hair, 0, 1.76, 0.12);
    for (const x of [-0.06, 0.06]) add(this.body, new THREE.SphereGeometry(0.02, 8, 6), dark, x, 1.6, -0.155);

    const limb = (x, y, r, len, m, endMat, foot) => {
      const g = new THREE.Group(); g.position.set(x, y, 0); this.body.add(g);
      add(g, new THREE.CapsuleGeometry(r, len, 4, 10), m, 0, -len / 2 - r / 2, 0);
      if (foot) add(g, new THREE.BoxGeometry(0.15, 0.12, 0.27), endMat, 0, -y + 0.06, -0.04);
      else add(g, new THREE.SphereGeometry(r * 1.05, 10, 8), endMat, 0, -len - r, 0);
      return g;
    };
    this.legL = limb(-0.11, 0.78, 0.075, 0.55, dark, trim, true);
    this.legR = limb( 0.11, 0.78, 0.075, 0.55, dark, trim, true);
    this.armL = limb(-0.27, 1.36, 0.06, 0.44, coat, skin, false);
    this.armR = limb( 0.27, 1.36, 0.06, 0.44, coat, skin, false);
  }

  update(dt, speed, grounded) {
    this.blend += (Math.min(speed / 5, 1.3) - this.blend) * Math.min(1, dt * 10);
    this.phase += dt * (4 + speed * 1.1);
    const s = Math.sin(this.phase) * 0.62 * this.blend;
    if (grounded) {
      this.legL.rotation.x = s; this.legR.rotation.x = -s;
      this.armL.rotation.x = -s * 0.9; this.armR.rotation.x = s * 0.9;
    } else {
      this.legL.rotation.x = 0.45; this.legR.rotation.x = -0.35;
      this.armL.rotation.x = this.armR.rotation.x = -0.5;
    }
    this.armL.rotation.z = -0.12; this.armR.rotation.z = 0.12;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.035 * this.blend
      + Math.sin(performance.now() / 700) * 0.006;
    this.body.rotation.x = -0.07 * this.blend;
  }
}
