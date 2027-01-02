// Speech bubbles over the heads, as the original program drew them. Artwork and lettering are its own (tools/build-bubble.mjs); every
// number below was read from CloneWars.exe: OverHeadChatBubbleElement (layout 84e490, movement 84fff0, drawing 850180) and what
// makes one (ac4920). The two colours came from the server; these are the ones the Oxide emulator sends.
import * as THREE from 'three';
import { asLabel } from './post.js';

const PIXEL = 0.008;                                     // metres for one pixel of the bubble, at chat size 1
const FONT = 24, WIDEST = 320, SIDES = 40, NARROW = 120, ONE_LINE = 50, LIFT = 0.06;     // pixels; the last one metres
const STAYS = 3.5, PER_PIXEL = 0.004, GROWS = 0.1;       // seconds: how long, more for each pixel of text, and how fast it pops up
const TEXT = '#ffffff', TINT = [240, 226, 212];
const EM = FONT * 1000 / 1058, ASCENT = FONT * 858 / 1058, SHADOW = 0.035;               // of the font file; the shadow as on the names (people.js)
const rise = (p) => p * (1 - 2 * p) ** 2 / 2;            // metres it has moved up after the part p of its time: a small bob, then away
const fade = (p) => Math.min(1, (1 - p) * (1 + 4 * p * p));

const SHARP = 4, picture = new Image(); picture.src = './assets/ui/bubble.png';
const lettering = new FontFace('Bombardier', 'url(./assets/ui/bombardier.ttf)');
const ruler = document.createElement('canvas').getContext('2d');
let scene = null, sheet = null;
export async function createBubbles(where) {
  await Promise.all([picture.decode(), lettering.load()]); document.fonts.add(lettering); ruler.font = `${EM}px Bombardier`;
  sheet = document.createElement('canvas'); sheet.width = 36; sheet.height = 108;        // fill and border take the bubble's colour, the shine stays white
  // Pixel by pixel: the canvas' own 'multiply' lets the bubble's light colour through wherever the picture is see-through, which made the dark blue grey.
  const g = sheet.getContext('2d'); g.drawImage(picture, 0, 0); const dark = g.getImageData(0, 0, 36, 72); for (let i = 0; i < dark.data.length; i++) if (i % 4 < 3) dark.data[i] *= TINT[i % 4] / 255; g.putImageData(dark, 0, 0);
  scene = where;
}
const wide = (s) => ruler.measureText(s).width;
function wrap(text) {
  const lines = [''];
  for (let word of text.split(' ')) {
    const longer = lines.at(-1) ? lines.at(-1) + ' ' + word : word;
    if (wide(longer) <= WIDEST) { lines[lines.length - 1] = longer; continue; }
    if (lines.at(-1)) lines.push('');
    while (wide(word) > WIDEST) { let n = word.length - 1; while (n > 1 && wide(word.slice(0, n)) > WIDEST) n--; lines[lines.length - 1] = word.slice(0, n); lines.push(''); word = word.slice(n); }
    lines[lines.length - 1] = word;
  }
  return lines;
}
function make(text) {
  const lines = wrap(text), w = Math.max(NARROW, Math.ceil(Math.max(...lines.map(wide))) + SIDES), h = ONE_LINE + (lines.length - 1) * FONT;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * SHARP; c.height = h * SHARP; g.scale(SHARP, SHARP);
  const xs = [[0, 16, 0, 16], [16, 4, 16, w - 32], [20, 16, w - 16, 16]], ys = [[0, 16, 0, 16], [16, 4, 16, h - 32], [20, 16, h - 16, 16]];
  for (let k = 0; k < 3; k++) for (const [sx, sw, dx, dw] of xs) for (const [sy, sh, dy, dh] of ys) g.drawImage(sheet, sx, sy + k * 36, sw, sh, dx, dy, dw, dh);
  g.font = ruler.font; g.textAlign = 'center';
  const top = (h - lines.length * FONT) / 2;
  for (const [color, by] of [['#000', SHADOW * EM], [TEXT, 0]]) { g.fillStyle = color; lines.forEach((l, i) => g.fillText(l, w / 2 + by, top + i * FONT + ASCENT + by)); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const sprite = asLabel(new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })));
  sprite.center.set(0.5, 1); sprite.visible = false; scene.add(sprite);                  // it grows from the middle of its top edge
  return { text, sprite, w: w * PIXEL, h: h * PIXEL, t: 0, stays: STAYS + wide(text) * PER_PIXEL, up: 0 };
}

// Whoever speaks: { head, alive, parts still to come, bubbles in the air (the newest first) }
const speakers = new Map();
function drop(b) { b.sprite.removeFromParent(); b.sprite.material.map.dispose(); b.sprite.material.dispose(); }
// parts: [[text, second the next one comes], ...]; head(v): writes the place just over the name into v; alive(): false when nothing more is said
export function speak(who, parts, head, alive = () => true) {
  if (!scene) return;
  const s = speakers.get(who) ?? { air: [] }; speakers.set(who, s);
  let from = 0; Object.assign(s, { head, alive, t: 0, parts: parts.map(([text, end]) => { const p = [text, from]; from = end; return p; }) });
}
export function hush() { for (const s of speakers.values()) s.air.forEach(drop); speakers.clear(); }

const at = new THREE.Vector3();
export function updateBubbles(dt, hidden) {
  for (const [who, s] of speakers) {
    if (s.parts.length && !s.alive()) s.parts = [];
    while (s.parts.length && s.t >= s.parts[0][1]) {                    // a new bubble takes the place over the name and pushes the others up
      s.air.unshift(make(s.parts.shift()[0]));
      for (let i = 1; i < s.air.length; i++) s.air[i].up = s.air[i - 1].up + s.air[i - 1].h;
    }
    s.t += dt; s.head(at);
    s.air = s.air.filter((b) => {
      const p = b.t / b.stays; if (p >= 1) { drop(b); return false; }
      const k = Math.min(1, b.t / GROWS), { sprite } = b;
      sprite.visible = !hidden && k > 0; sprite.scale.set(b.w * k || 1e-6, b.h * k || 1e-6, 1); sprite.material.opacity = fade(p);
      sprite.position.set(at.x, at.y + LIFT + b.up + b.h + rise(p), at.z);
      b.t += dt; return true;
    });
    if (!s.air.length && !s.parts.length) speakers.delete(who);
  }
}
