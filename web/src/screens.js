// Wall screens: plays the original *Anim files the game showed on monitors, arcade cabinets and holograms.
// Each one draws straight onto the picture its texture uses. The game letterboxed every file into a square, and the models' coordinates expect that.
import * as THREE from 'three';
import { Player } from './movie/player.js';

const SIZE = 512;
const live = new Map();                                 // file name -> { texture, player, gone }
export function screenTexture(file) {
  let s = live.get(file);
  if (!s) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = SIZE;
    const g = canvas.getContext('2d', { alpha: false }); g.fillStyle = '#04070c'; g.fillRect(0, 0, SIZE, SIZE);
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter;
    live.set(file, s = { file, g, texture, player: null, gone: false, wait: 0 });
    begin(s).catch((e) => console.warn('screen failed', file, e));
  }
  return s.texture;
}
async function begin(s) {
  const p = new Player({}); p.fixed = true; p.own = [SIZE, SIZE]; await p.load(s.file.replace(/\.swf$/i, '')); if (s.gone) { p.close(); return; }
  p.measure(); p.tick(); s.player = p;
}

const EACH = 14;                                        // pictures a second for every screen
let due = 0, turn = 0, paused = false;
export function updateScreens(dt) {
  if (paused || !live.size) return;
  for (const s of live.values()) s.wait = Math.min(s.wait + dt * 1000, 400);
  due = Math.min(due + dt * EACH * live.size, 2);
  for (; due >= 1; due--) {
    const s = [...live.values()][turn++ % live.size], p = s.player; if (!p) continue;
    for (; s.wait >= p.period; s.wait -= p.period) p.tick();
    if (p.render()) { const [r, g, b] = p.movie.bg ?? [0, 0, 0]; s.g.fillStyle = `rgb(${r},${g},${b})`; s.g.fillRect(0, 0, SIZE, SIZE); s.g.drawImage(p.canvas, 0, 0); s.texture.needsUpdate = true; }
  }
}
export function pauseScreens(on) { paused = on; }       // no turns, no work
export function closeScreens() {
  for (const s of live.values()) { s.gone = true; s.player?.close(); s.texture.dispose(); }
  live.clear();
}
