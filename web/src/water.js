import * as THREE from 'three';
import { loadDDS } from './textures.js';

// Soft round droplet sprite.
function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#fffb'); r.addColorStop(1, '#fff0');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// Fountain: rippling pool, falling water and spray.
export class Fountain {
  constructor(world) {
    const base = world.children.find(o => /Veranda_Fountain$/.test(o.name));
    const falls = world.children.find(o => /^Waterfall/.test(o.name));
    this.ripple = loadDDS('water3_variedn.dds', { color: false });
    base?.traverse(o => {
      if (!o.isMesh || !/water/i.test(o.material.userData.dds || '')) return;
      o.castShadow = false;
      o.material = new THREE.MeshStandardMaterial({ color: 0x1f7f9c, roughness: 0.06, metalness: 0,
        normalMap: this.ripple, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 1.6 });
    });
    falls?.traverse(o => {
      if (!o.isMesh) return;
      this.flow = loadDDS('Waterfall_VerandaFountain.dds');
      o.castShadow = false;
      o.material = new THREE.MeshStandardMaterial({ map: this.flow, color: 0xffffff, transparent: true,
        opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.2,
        emissive: 0xbfe9ff, emissiveMap: this.flow, emissiveIntensity: 0.55 });
    });
    if (!base) return;
    // Spray where the streams meet the pool.
    this.n = 160; this.life = new Float32Array(this.n); this.vel = new Float32Array(this.n * 3);
    this.pos = new Float32Array(this.n * 3);
    for (let i = 0; i < this.n; i++) { this.emit(i); this.life[i] = Math.random() * 0.6; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.spray = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe8f8ff, size: 0.07, map: dot(),
      transparent: true, opacity: 0.55, depthWrite: false }));
    this.spray.position.copy(base.position); this.spray.position.y += 0.3; this.spray.frustumCulled = false;
    world.parent.add(this.spray);
  }
  dispose() {
    this.spray?.removeFromParent(); this.spray?.geometry.dispose(); this.spray?.material.map.dispose(); this.spray?.material.dispose();
  }
  emit(i) {
    const a = Math.floor(Math.random() * 4) * Math.PI / 2 + (Math.random() - 0.5) * 0.3, r = 1.6 + Math.random() * 0.25;
    this.pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], i * 3);
    this.vel.set([(Math.random() - 0.5) * 0.9, 0.8 + Math.random() * 1.1, (Math.random() - 0.5) * 0.9], i * 3);
    this.life[i] = 0.25 + Math.random() * 0.35;
  }
  update(dt) {
    this.ripple.offset.x = (this.ripple.offset.x + dt * 0.05) % 1;
    this.ripple.offset.y = (this.ripple.offset.y + dt * 0.08) % 1;
    if (this.flow) this.flow.offset.y = (this.flow.offset.y - dt * 0.9) % 1;
    if (!this.spray) return;
    for (let i = 0; i < this.n; i++) {
      if ((this.life[i] -= dt) <= 0) { this.emit(i); continue; }
      this.vel[i * 3 + 1] -= 6 * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
    }
    this.spray.geometry.attributes.position.needsUpdate = true;
  }
}
