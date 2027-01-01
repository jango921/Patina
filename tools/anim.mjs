// Decode GR2 locomotion animations into glTF AnimationClips.
//
// Granny stores, per bone, three curves (orientation / position / scaleshear), each a
// B-SPLINE (usually degree 2) in one of ~18 compressed formats. The stored controls are
// spline control points, NOT keyframes, so curves are evaluated and resampled at 60 Hz
// before being written as LINEAR glTF samplers (keys in seconds).
// Formats named D3I1* store ONE control per knot shared by all three axes
// (v[d] = scale[d]*c + offset[d]); D9I3* store the three diagonal scale terms.
//
// The normalized-quaternion decode and its two 16-entry scale/offset tables (indexed by
// four 4-bit selectors packed in ScaleOffsetTableEntries) are ported from Arbos/nwn2mdk's
// libgr2 (gr2.cpp decode_D4nK16uC15u / decode_D4nK8uC7u), the same project oodle1.mjs came
// from. Verified: idle frames reconstruct every bone's bind quaternion to <0.02.
import { loadGR2 } from './gr2.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const num = (x) => (typeof x === 'object' && x !== null ? Object.values(x)[0] : x);
// A truncated-float: the stored uint16 is the top 16 bits of a float32.
const truncFloat = (u16) => { const b = Buffer.alloc(4); b.writeUInt32LE((u16 << 16) >>> 0); return b.readFloatLE(0); };

// Normalized-quaternion dequantization tables (per Arbos/nwn2mdk gr2.cpp).
const D4N_SCALE = [1.4142135, 0.70710677, 0.35355338, 0.35355338, 0.35355338, 0.17677669, 0.17677669, 0.17677669,
  -1.4142135, -0.70710677, -0.35355338, -0.35355338, -0.35355338, -0.17677669, -0.17677669, -0.17677669];
const D4N_OFFSET = [-0.70710677, -0.35355338, -0.53033006, -0.17677669, 0.17677669, -0.17677669, -0.088388346, 0.0,
  0.70710677, 0.35355338, 0.53033006, 0.17677669, -0.17677669, 0.17677669, 0.088388346, -0.0];

// Decode a D4nK16uC15u (bits=15) or D4nK8uC7u (bits=7) orientation curve to quaternion
// frames [x,y,z,w]. Knot times are in seconds.
function decodeD4n(obj, bits) {
  const kc = obj.KnotsControls.map(num);
  const nk = Math.floor(kc.length / 4);
  if (nk < 1) return null;
  const oneOver = num(obj.OneOverKnotScale);
  const soe = num(obj.ScaleOffsetTableEntries);
  const sel = [0, 1, 2, 3].map((i) => (soe >> (4 * i)) & 0x0F);
  const K = bits === 15 ? 1 / 32767 : 1 / 127;
  const scales = sel.map((s) => D4N_SCALE[s] * K);
  const offsets = sel.map((s) => D4N_OFFSET[s]);
  const mask = bits === 15 ? 0x7fff : 0x7f, hi = bits === 15 ? 0x8000 : 0x80;
  const times = [], values = [];
  for (let i = 0; i < nk; i++) {
    const a = kc[nk + i * 3], b = kc[nk + i * 3 + 1], c = kc[nk + i * 3 + 2];
    const s1a = bits === 15 ? (b & 0x8000) >> 14 : (b & 0x80) >> 6;   // -> 0 or 2
    const s1b = bits === 15 ? c >> 15 : (c & 0x80) >> 7;              // -> 0 or 1
    const w1 = s1a | s1b, w2 = (w1 + 1) & 3, w3 = (w2 + 1) & 3, w4 = (w3 + 1) & 3;
    const da = (a & mask) * scales[w2] + offsets[w2];
    const db = (b & mask) * scales[w3] + offsets[w3];
    const dc = (c & mask) * scales[w4] + offsets[w4];
    let dd = Math.sqrt(Math.max(0, 1 - (da * da + db * db + dc * dc)));
    if (a & hi) dd = -dd;
    const q = [0, 0, 0, 0];
    q[w2] = da; q[w3] = db; q[w4] = dc; q[w1] = dd;
    times.push(kc[i] / oneOver);                     // already seconds: last knot == Duration
    values.push(q);
  }
  return { times, values };
}

// Split "knots then controls" data; `dim` controls are stored per knot.
function splitKnots(obj, dim) {
  const kc = obj.KnotsControls.map(num);
  const nk = kc.length / (1 + dim);
  if (!Number.isInteger(nk) || nk < 1) throw new Error(`curve has ${kc.length} values, not divisible by ${1 + dim}`);
  const k = truncFloat(num(obj.OneOverKnotScaleTrunc));
  return { times: kc.slice(0, nk).map((t) => t / k), raw: (i, d) => kc[nk + i * dim + d] };
}

const DIM = { rot: 4, pos: 3 };

// Decode one curve object to spline data { degree, times:[sec], values:[[...dim]] }, or
// null for an identity curve.
function decodeCurve(obj, want) {
  const header = obj[Object.keys(obj)[0]];         // header is the first (inline) member
  const degree = num(header.Degree), dim = DIM[want];
  const fmt = num(header.Format);
  const constant = () => ({ degree: 0, times: [0], values: [obj.Controls.map(num)] });
  switch (fmt) {
    case 2: return null;                           // DaIdentity
    case 3: case 4: case 5: return constant();     // Da/D3/D4Constant32f
    case 1: {                                      // DaK32fC32f
      const times = obj.Knots.map(num), ctrl = obj.Controls.map(num);
      return { degree, times, values: times.map((_, i) => ctrl.slice(i * dim, i * dim + dim)) };
    }
    case 6: case 7: {                              // DaK16uC16u / DaK8uC8u: scales, then offsets
      const so = obj.ControlScaleOffsets.map(num);
      const { times, raw } = splitKnots(obj, dim);
      return { degree, times, values: times.map((_, i) =>
        Array.from({ length: dim }, (_, d) => so[d] * raw(i, d) + so[dim + d])) };
    }
    case 8: case 9: {                              // D4nK16uC15u / D4nK8uC7u
      const c = decodeD4n(obj, fmt === 8 ? 15 : 7);
      return c && { degree, ...c };
    }
    case 16: {                                     // D3I1K32fC32f: one value per knot along a line, as plain floats
      const kc = obj.KnotsControls.map(num), n = kc.length / 2, sc = obj.ControlScales.map(num), of = obj.ControlOffsets.map(num);
      return { degree, times: kc.slice(0, n), values: kc.slice(n).map((v) => sc.map((s, d) => s * v + of[d])) };
    }
    case 10: case 11: case 13: case 15:            // D3K16u, D3K8u, D9I3K16u, D9I3K8u
    case 12: case 14: case 17: case 18: {          // D9I1K16u, D9I1K8u, D3I1K16u, D3I1K8u
      const shared = fmt === 12 || fmt === 14 || fmt >= 17;
      const sc = [].concat(obj.ControlScales ?? obj.ControlScale).map(num);
      const of = [].concat(obj.ControlOffsets ?? obj.ControlOffset).map(num);
      const { times, raw } = splitKnots(obj, shared ? 1 : 3);
      return { degree, times, values: times.map((_, i) => [0, 1, 2].map((d) =>
        (sc[d] ?? sc[0]) * raw(i, shared ? 0 : d) + (of[d] ?? of[0]))) };
    }
    default:
      throw new Error(`unsupported curve format ${fmt}`);
  }
}

// Evaluate a clamped B-spline at t (de Boor). Granny's convention: on the span
// [knot[i-1], knot[i]] a degree-n curve blends controls i-n .. i.
function evalSpline({ degree: n, times, values }, t) {
  const last = times.length - 1;
  const at = (k) => Math.min(Math.max(k, 0), last);
  if (last === 0 || t >= times[last]) return values[last];
  let i = 1;
  while (times[i] <= t) i++;
  if (n === 0) return values[i - 1];
  const p = [];
  for (let j = 0; j <= n; j++) p.push(values[at(i - n + j)]);
  for (let r = 1; r <= n; r++) for (let j = n; j >= r; j--) {
    const lo = times[at(i - 1 - n + j)], hi = times[at(i + j - r)];
    const a = hi > lo ? Math.min(Math.max((t - lo) / (hi - lo), 0), 1) : 1;
    p[j] = p[j].map((v, d) => p[j - 1][d] * (1 - a) + v * a);
  }
  return p[n];
}

let FPS = 60, SHORT = false;                    // SHORT: turns as whole numbers of 16 bits and one list of times for a whole clip, a quarter of the size
function resample(curve, want, duration) {
  if (want === 'rot') {                            // keep neighbours in one hemisphere
    curve.values = curve.values.map(normalizeQuat);
    for (let i = 1; i < curve.values.length; i++) {
      const a = curve.values[i - 1], b = curve.values[i];
      if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) curve.values[i] = b.map((v) => -v);
    }
  }
  if (curve.times.length === 1) return curve;
  const n = Math.max(1, Math.round(duration * FPS));
  const times = Array.from({ length: n + 1 }, (_, i) => (i / n) * duration);
  return { times, values: times.map((t) => evalSpline(curve, t)) };
}

// Keep only the seconds from..to of a resampled curve, starting at 0.
function cut(curve, from, to) {
  const { times, values } = curve, end = times[times.length - 1];
  if (times.length === 1 || (from === 0 && to >= end)) return curve;
  const at = (t) => {
    const x = Math.min(Math.max(t / end, 0), 1) * (times.length - 1), i = Math.min(Math.floor(x), times.length - 2), u = x - i;
    return values[i].map((v, d) => v * (1 - u) + values[i + 1][d] * u);
  };
  const n = Math.max(1, Math.round((to - from) * FPS)), step = (to - from) / n;
  return { times: Array.from({ length: n + 1 }, (_, i) => i * step), values: Array.from({ length: n + 1 }, (_, i) => at(from + i * step)) };
}

// Ease the end of a looping curve onto its first frame so the wrap doesn't pop.
function closeLoop({ times, values }, want, duration) {
  const first = values[0], last = values[values.length - 1], span = Math.min(0.4, duration / 3);
  const sign = want === 'rot' && first.reduce((a, v, d) => a + v * last[d], 0) < 0 ? -1 : 1;
  const gap = last.map((v, d) => sign * first[d] - v);
  for (let i = 1; i < values.length; i++) {
    const u = Math.max(0, 1 - (duration - times[i]) / span), k = u * u * (3 - 2 * u);
    values[i] = values[i].map((v, d) => v + gap[d] * k);
  }
}

function normalizeQuat(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

// Emit one LINEAR sampler+channel pair for a node. Pads a single-key curve to two keys
// so the clip has a real duration span. Returns true if a channel was added.
function emitChannel(glb, CT, anim, node, path, curve, duration) {
  let { times, values } = curve;
  if (times.length === 1) { times = [0, duration]; values = [values[0], values[0]]; }
  // de-duplicate a non-increasing final key and clamp tiny negatives
  const flat = [];
  for (const v of values) flat.push(...(path === 'rotation' ? normalizeQuat(v) : v));
  const tmin = times[0], tmax = times[times.length - 1], same = `${times.length} ${tmax}`;
  const input = (SHORT && anim.clocks?.[same]) || glb.accessor(times, 'SCALAR', CT.FLOAT, { min: [tmin], max: [tmax] });
  if (SHORT) { if (!anim.clocks) Object.defineProperty(anim, 'clocks', { value: {} }); anim.clocks[same] = input; }
  const output = SHORT && path === 'rotation' ? glb.accessor(flat.map((v) => Math.round(v * 32767)), 'VEC4', CT.SHORT, { normalized: true }) : glb.accessor(flat, path === 'rotation' ? 'VEC4' : 'VEC3', CT.FLOAT);
  const sampler = anim.samplers.push({ input, output, interpolation: 'LINEAR' }) - 1;
  anim.channels.push({ sampler, target: { node, path } });
  return true;
}

// Some of the stride loops were exported without their closing frame: from the last picture to the first is as far as from one picture to the
// next (1/30 s). Those last a frame longer, and end where they began. Eased shut instead, the knee would swing the wrong way.
const TICK = 1 / 30;
const apart = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(normalizeQuat(a).reduce((n, v, d) => n + v * normalizeQuat(b)[d], 0))));
function lacksFrame(curves) {
  let gap = 0, step = 0;
  for (const { want, out: { values: v } } of curves) if (want === 'rot' && v.length > 8) { const n = v.length - 1; gap += apart(v[n], v[0]); step += (apart(v[n], v[n - 2]) + apart(v[0], v[2])) / 2; }
  return gap > 0.55 * step;
}
function addFrame({ times, values }, want) {
  if (times.length === 1) return;
  const end = times.at(-1), last = values.at(-1), sign = want === 'rot' && last.reduce((n, v, d) => n + v * values[0][d], 0) < 0 ? -1 : 1, first = values[0].map((v) => v * sign);
  for (const u of [0.5, 1]) { times.push(end + TICK * u); values.push(last.map((v, d) => v + (first[d] - v) * u)); }
}

export function buildClips(glb, clips, gr2Dir, boneNames, boneNode, { fps = 60, short = false } = {}) {
  FPS = fps; SHORT = short;
  const CT = { FLOAT: 5126, SHORT: 5122 };
  const nameToNode = new Map();
  boneNames.forEach((n, i) => nameToNode.set(n, boneNode[i]));
  const meta = [];

  for (const [clipName, { gr2: gr2Base, loop = true, hipY, part, lower = 0 }] of Object.entries(clips)) {
    let g;
    try { g = loadGR2(join(gr2Dir, gr2Base + '.gr2')); }
    catch (e) { console.log(`  clip ${clipName}: cannot read ${gr2Base}.gr2 (${e.message}) - skipped`); continue; }
    const animation = g.root.Animations?.[0];
    const tg = animation?.TrackGroups?.[0];
    if (!tg) { console.log(`  clip ${clipName}: no track group - skipped`); continue; }
    const whole = animation.Duration, [from, to] = part ?? [0, whole]; let duration = to - from;   // part: only these seconds of it

    const anim = { name: clipName, samplers: [], channels: [] };
    const count = { rot: 0, pos: 0 }, curves = [];
    for (const track of tg.TransformTracks) {
      const node = nameToNode.get(track.Name) ?? nameToNode.get(track.Name.replace(/^.*\|/, ''));
      if (node == null) continue;
      // ScaleShearCurve is deliberately not exported: the leg squash/stretch relies on shear,
      // which glTF cannot store, and its scale part alone warps the limbs.
      for (const [want, key, path] of [['rot', 'OrientationCurve', 'rotation'],
        ['pos', 'PositionCurve', 'translation']]) {
        const cd = track[key]?.CurveData;
        if (cd?.type == null) continue;
        const c = decodeCurve(g.readObject(cd.type, cd.obj), want);
        // an identity curve means zero, not "keep bind": write it so clips blend cleanly
        const id = { rot: [0, 0, 0, 1], pos: [0, 0, 0] }[want];
        const out = c ? cut(resample(c, want, whole), from, to) : { times: [0], values: [id] };
        // game physics supplies the airborne height, so hold the hips at standing height
        if (want === 'pos' && track.Name === 'COG' && hipY != null) out.values = out.values.map((v) => [v[0], hipY, v[2]]);
        if (want === 'pos' && track.Name === 'COG' && lower) out.values = out.values.map((v) => [v[0], v[1] - lower, v[2]]);
        curves.push({ node, path, want, out });
        if (c) count[want]++;
      }
    }
    if (loop && /_(run|walk)$|_sprint/i.test(gr2Base) && lacksFrame(curves)) { for (const { out, want } of curves) addFrame(out, want); duration += TICK; }
    for (const { node, path, want, out } of curves) { if (loop) closeLoop(out, want, duration); emitChannel(glb, CT, anim, node, path, out, duration); }
    if (!anim.channels.length) { console.log(`  clip ${clipName}: nothing decodable - skipped`); continue; }
    glb.animation(anim);
    meta.push({ name: clipName, source: gr2Base, duration: +duration.toFixed(4), rotTracks: count.rot, posTracks: count.pos });
    console.log(`  clip ${clipName}: ${count.rot} rot + ${count.pos} pos tracks over ${duration.toFixed(2)}s`);
  }
  return meta;
}
