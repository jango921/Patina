// How movement travels between browser and server, used by both (server/rooms.mjs, web/src/others.js).
// A state says where someone is and how fast he goes; everybody works out the way in between himself. A new state is only sent when that would go wrong.
export const AIR = 1, SPRINT = 2, FLIP = 4;                 // flags: off the floor, sprinting, on his second jump
export const FALL = 24, FASTEST = 30;                       // m/s² and m/s, as in player.js
export const SIZE = 16;                                     // bytes of a state: place in cm, speed in cm/s, direction, flags
const near = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 100)));
export function write(view, at, s) {
  [s.x, s.y, s.z, s.vx, s.vy, s.vz].forEach((v, i) => view.setInt16(at + i * 2, near(v)));
  view.setInt16(at + 12, Math.round(Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)) * 10000)); view.setUint8(at + 14, s.flags); view.setUint8(at + 15, 0);
}
export function readState(view, at) {
  const n = (i) => view.getInt16(at + i * 2) / 100;
  return { x: n(0), y: n(1), z: n(2), vx: n(3), vy: n(4), vz: n(5), yaw: view.getInt16(at + 12) / 10000, flags: view.getUint8(at + 14) };
}
// Where he is t seconds after a state.
export function ahead(s, t, out = {}) {
  out.x = s.x + s.vx * t; out.z = s.z + s.vz * t;
  if (s.flags & AIR) { const until = Math.min(t, Math.max(0, (s.vy + FASTEST) / FALL)); out.y = s.y + s.vy * until - FALL * until * until / 2 - FASTEST * (t - until); } else out.y = s.y + s.vy * t;
  return out;
}
