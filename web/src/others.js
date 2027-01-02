// The other players in the same copy of the room: where they are, how they look, what they say and do. Server: server/rooms.mjs; without accounts there are none.
// Everybody is shown DELAY late. By then what he did next is known, so he jumps, lands and turns just where he did on his own screen.
// The way of sending, the delay and the distances below are ours; the look of names and bubbles is the original's.
import * as THREE from 'three';
import { account } from './saves.js';
import { loadCharacter } from './character.js';
import { person } from './looks.js';
import { Troupe } from './troupe.js';
import { HIGHER, playerTag, poked } from './people.js';
import { setWalkers } from './crowd.js';
import { setClock } from './shared.js';
import { lineBegun, onLine } from './voices.js';
import { heard, onSay } from './chat.js';
import { speak } from './bubbles.js';
import { titleOf } from './tournament.js';
import { AIR, FLIP, SIZE, SPRINT, ahead, readState, write } from './wire.js';

const DELAY = 180, HOLD = 900;                             // ms: how late, and how long someone goes on without news
const OFF = 0.12, TURN = 0.2, AGAIN = 500, SOONEST = 50;   // send when others would see him this far (m) or turned (rad) from where he is; while he moves at least, and at most, this often (ms)
const DARK = 20, NAMES = 45, EARS = 12, SPARKS = 15;      // m: shadows, names, footsteps, sparks and light beams on weapons and clothes
const PACE = [[8, 60], [18, 30], [Infinity, 20]], UNSEEN = 6;                        // how often someone moves his limbs, times a second, up to which distance (m); out of sight
const COYOTE = 0.1;                                        // as in player.js

let onDuel = () => {}; export const whenDuel = (f) => { onDuel = f; };          // news of a Lightsaber Duel (src/duel/)
export function createOthers({ renderer, scene, camera, player, say }) {
  const all = new Map(), view = new THREE.Frustum(), eyes = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 1.6), now = () => performance.now();
  let ws = null, room = null, you = 0, tries = 0, over = !account, busy = 0, strain = 1; const troupe = new Troupe(renderer, scene);

  // ---- the line to the server ----
  const post = (data) => { if (ws?.readyState === 1) ws.send(typeof data === 'object' && !(data instanceof ArrayBuffer) ? JSON.stringify(data) : data); };
  function connect() {
    if (over || ws) return;
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/room?seat=${account.seat}`); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { tries = 0; join(); };
    ws.onmessage = ({ data }) => { try { if (typeof data === 'string') { const m = JSON.parse(data); NEWS[m.t]?.(m); } else moves(new DataView(data)); } catch (e) { console.warn('from the room', e); } };
    ws.onclose = ({ code }) => { ws = null; clear(); onDuel({ t: 'lost' }); if (code === 4001 || code === 4003) over = true; else setTimeout(connect, Math.min(30e3, 1000 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); };       // not all at once after a restart
  }
  function join() {
    if (!room) return post({ t: 'room', room: null });
    const s = mine(0), b = new DataView(new ArrayBuffer(SIZE)); write(b, 0, s); last = { ...s, at: now() };
    post({ t: 'room', room, at: btoa(String.fromCharCode(...new Uint8Array(b.buffer))) });
  }

  // ---- what comes in ----
  const NEWS = {
    clock: (m) => setClock(m.now), walk: (m) => { if (room) setWalkers(m); },
    line: (m) => { if (room) lineBegun(m.g, m.n); },
    poke(m) { const o = all.get(m.id); if (o) poked(m.n, o.at); },
    room(m) { setClock(m.now); if (m.room !== room) return; if (m.walk) setWalkers(m.walk); clear(); you = m.you; m.who.forEach(add); },
    in: (m) => { if (room) add(m.who); }, out: (m) => remove(m.id),
    looks(m) { const o = all.get(m.id); if (o) { Object.assign(o, { gender: m.gender, look: m.look }); if (o.title !== m.title) { o.title = m.title; label(o); } dress(o); } },
    say(m) { const o = all.get(m.id); if (!o) return; heard(o.name, m.text, o.role); speak('player' + o.key, [[m.text, 0]], (v) => { v.copy(o.at).y += 2.15 + HIGHER(o.role); }, () => all.get(m.id) === o); },
    emote: (m) => all.get(m.id)?.acts.push({ at: now(), emote: m.name }), attack: (m) => all.get(m.id)?.acts.push({ at: now(), attack: m.n }),
    duel: (m) => onDuel(m.e),
    slow: () => say('You are talking too fast. Your last message was not heard.'),
  };
  function moves(v) {
    for (let i = 0; i + SIZE + 3 <= v.byteLength; i += SIZE + 3) {
      const o = all.get(v.getUint8(i)); if (!o || v.getUint8(i) === you) continue;
      const s = readState(v, i + 3); s.at = Math.max(now() - v.getUint16(i + 1), (o.next.at(-1) ?? o.state).at + 1);
      o.next.push(s); if (o.next.length > 30) o.next.shift();
    }
  }
  let keys = 0;
  function add(c) {
    remove(c.id);
    const s = readState(new DataView(Uint8Array.from(atob(c.at), (x) => x.charCodeAt(0)).buffer), 0); s.at = now() - c.age - DELAY;
    const o = { id: c.id, key: ++keys, name: c.name, gender: c.gender, title: c.title, role: c.role, membership: c.membership, look: c.look, state: s, next: [], acts: [], at: new THREE.Vector3(), off: new THREE.Vector3(), yaw: s.yaw, late: 1 };
    o.at.copy(place(o, now())); all.set(o.id, o); label(o); dress(o);
  }
  function remove(id) { const o = all.get(id); if (!o) return; all.delete(id); unlabel(o); o.who?.close(); }
  const clear = () => { for (const id of [...all.keys()]) remove(id); };
  function label(o) {
    unlabel(o); const s = playerTag(o.name, titleOf(o.title), o.role, o.membership); if (o.role) { s.visible = false; scene.add(o.sign = s); return; }      // the few with a sign of their own are drawn by themselves
    o.tag = troupe.names.add(s); s.material.map.dispose(); s.material.dispose();
  }
  function unlabel(o) { troupe.names.remove(o.tag); o.tag = null; if (o.sign) { o.sign.removeFromParent(); o.sign.material.map.dispose(); o.sign.material.dispose(); o.sign = null; } }
  // One after the other, the nearest first: a full room must not stop the picture. Until then only his name is there.
  const waiting = new Set(); let dressing = false;
  async function dress(o) {
    waiting.add(o); if (dressing) return; dressing = true;
    while (waiting.size) {
      const next = [...waiting].reduce((a, b) => (b.at.distanceToSquared(player.feet) < a.at.distanceToSquared(player.feet) ? b : a)); waiting.delete(next);
      if (all.get(next.id) !== next) continue;
      try {
        next.av ??= await loadCharacter(player.avatar); next.who ??= person(next.av, troupe);
        const seen = await next.who.wear(next.look, next.gender);
        if (all.get(next.id) !== next) next.who.close(); else if (seen) { next.late = 1; if (!next.av.root.parent) { next.av.root.position.copy(next.at); next.av.root.rotation.y = next.yaw; next.av.root.visible = next.av.root.matrixWorldAutoUpdate = false; scene.add(next.av.root); } }
      } catch (e) { console.warn('player not shown', e); }
      await new Promise((r) => setTimeout(r));
    }
    dressing = false;
  }

  // ---- what goes out ----
  let last = null, lastY = 0, climb = 0;
  function mine(dt) {
    const { x, z } = player.feet, y = player.avatar.root.position.y, air = player.aloft >= COYOTE; let { x: vx, y: vy, z: vz } = player.vel;
    if (dt) climb += ((y - lastY) / dt - climb) * (1 - Math.exp(-15 * dt)); else climb = 0; lastY = y;
    if (Math.hypot(vx, vz) < 0.05) vx = vz = 0; if (!air) vy = Math.abs(climb) < 0.05 ? 0 : climb;
    return { x, y, z, vx, vy, vz, yaw: player.avatar.root.rotation.y, flags: (air ? AIR : 0) | (player.sprinting ? SPRINT : 0) | (air && !player.airJump ? FLIP : 0) };
  }
  const guess = {}, wrap = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), goes = (s) => !!(s.vx || s.vy || s.vz || s.flags & AIR);
  function report(dt) {
    if (ws?.readyState !== 1 || !room || !last) return;
    const s = mine(dt), t = now(), since = t - last.at; ahead(last, since / 1000, guess);
    const off = Math.hypot(guess.x - s.x, guess.y - s.y, guess.z - s.z), other = s.flags !== last.flags || goes(s) !== goes(last);
    if (!other && (since < SOONEST || (off < (goes(s) ? OFF : 0.02) && wrap(s.yaw - last.yaw) < TURN && !(goes(s) && since > AGAIN)))) return;
    const b = new ArrayBuffer(SIZE); write(new DataView(b), 0, s); post(b); last = { ...s, at: t };
  }

  // ---- in every frame ----
  const spot = new THREE.Vector3(), to = {};
  const place = (o, t) => { ahead(o.state, Math.min(HOLD, Math.max(0, t - o.state.at)) / 1000, to); return spot.set(to.x, to.y, to.z); };
  function update(dt, hidden) {
    report(dt); troupe.clear(); if (!all.size) return troupe.done();
    const t = now() - DELAY; busy += (dt - busy) * 0.02; strain = busy > 1 / 35 ? Math.max(0.4, strain - dt * 0.2) : busy < 1 / 50 ? Math.min(1, strain + dt * 0.1) : strain;      // a slow computer moves limbs less often
    camera.updateMatrixWorld(); view.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const o of all.values()) {
      while (o.next.length && o.next[0].at <= t) { o.state = o.next.shift(); o.off.copy(o.at).sub(place(o, t)); if (o.off.length() > 3) o.off.set(0, 0, 0); }       // from where he was seen to where he is: gently
      o.off.multiplyScalar(Math.exp(-10 * dt)); o.at.copy(place(o, t)).add(o.off);
      const s = o.state, still = t - s.at > HOLD, speed = still ? 0 : Math.hypot(s.vx, s.vz), turn = Math.atan2(Math.sin(s.yaw - o.yaw), Math.cos(s.yaw - o.yaw)); o.yaw += turn * Math.min(1, dt * 12);
      const far = o.at.distanceTo(camera.position); ball.center.copy(o.at).y += 1; const seen = view.intersectsSphere(ball);
      if (o.sign) { o.sign.visible = !hidden && seen && far < NAMES; o.sign.position.copy(o.at).y += 2.05; } else if (!hidden && seen && far < NAMES) troupe.names.show(o.tag, o.at.x, o.at.y + 2.05, o.at.z);
      if (!o.av?.root.parent) continue;
      const { root } = o.av; root.position.copy(o.at); root.rotation.y = o.yaw; o.av.near = far < EARS;
      const flip = !still && (s.flags & (AIR | FLIP)) === (AIR | FLIP); if (flip && !o.flip) o.av.doubleJumped(); else if (!still && s.flags & AIR && !o.air && s.vy > 2) o.av.jumped(); o.flip = flip; o.air = !!(s.flags & AIR);
      while (o.acts.length && o.acts[0].at <= t) { const a = o.acts.shift(); if (a.emote) o.av.emote(a.emote); else o.who.attack(a.attack); }
      // He goes on in every frame, but moves his limbs only as often as one can tell at that distance.
      const body = o.who.place, dark = far < DARK; o.late += dt; root.updateMatrix(); root.matrixWorld.copy(root.matrix);
      const sparks = body?.rest.length && seen && far < SPARKS; if (root.visible !== !!sparks) root.visible = !!sparks;
      if (body && o.late >= 1 / (seen || far < 6 ? PACE.find(([d]) => far < d)[1] * strain : UNSEEN) - dt / 2) {
        const step = Math.min(o.late, 0.2); o.late = 0; o.av.update(step, speed, still || !(s.flags & AIR), !!(s.flags & SPRINT)); o.who.update(step);
        root.updateMatrixWorld(true); troupe.pose(body, root);
      }
      if (body && (seen || dark)) { troupe.place(body, root.matrixWorld.elements); troupe.show(body, dark); }
    }
    troupe.done();
  }
  onSay((text) => post({ t: 'say', text })); onLine((g, n) => { if (room) post({ t: 'line', g, n }); }); connect();
  return { update, troupe, tell: post, enter(id) { room = id; join(); }, leave() { if (room) { room = null; post({ t: 'room', room: null }); } clear(); }, get list() { return [...all.values()]; }, get online() { return ws?.readyState === 1; } };
}
