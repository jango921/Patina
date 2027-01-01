// Plays the game's own particle files (extracted/xml): smoke, sparks, dust, console bars, waterfall spray.
// Covers sprite emitters with the controllers those files use. Beam emitters are played on lightsaber blades only.
import * as THREE from 'three';
import { loadDDS } from './textures.js';

const nums = (s, d) => (s == null ? d : s.split(',').map((v) => parseFloat(v) || 0));          // one file has "0=" for a number
const lerp = (a, b, t) => a + (b - a) * t;
const files = new Map();
const quad = new THREE.PlaneGeometry(1, 1);

async function readFile(name, tint = null) {
  const r = await fetch('./assets/effects/' + name);
  if (!r.ok) throw new Error('no effect ' + name);
  const body = (await r.text()).replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(=\s*"[^"]*")(?=\w)/g, '$1 ');          // rows of dashes as comments, no space between two values: not allowed, and browsers stop reading there
  const doc = new DOMParser().parseFromString(`<all>${body}</all>`, 'text/xml'), root = doc.querySelector('ParticleEntity');
  const vars = Object.fromEntries([...root.querySelectorAll('Variable')].map((v) => ['@' + v.getAttribute('Name'), v.getAttribute('Value') ?? v.getAttribute('Vector') ?? v.getAttribute('Integer')]));
  if (tint) for (const v of root.querySelectorAll('Variable')) if (v.getAttribute('Name') === 'Tint') vars['@Tint'] = tint.join(',');   // the crystal's colour
  const at = (e, k) => { const a = e && [...e.attributes].find((x) => x.name.toLowerCase() === k.toLowerCase()); return a ? vars[a.value.trim()] ?? a.value.trim() : undefined; };
  const num = (e, k, d) => { const v = parseFloat(at(e, k)); return Number.isFinite(v) ? v : d; };
  const curve = (c) => {
    const k = c.querySelector('Curve, Amplitude'), d = c.querySelector('Domain');
    const keys = ['Start', 'Mid', 'End'].map((n) => nums(at(k, n))).filter(Boolean); if (keys.some((q) => q.length === 4)) for (const q of keys) if (q.length === 3) q.push(0);          // one file forgot the fourth number
    return { keys, min: num(d, 'Min', 0), max: num(d, 'Max', 1) };
  };
  const emitters = {};
  for (const e of root.querySelectorAll('SpriteEmitter')) {
    const shape = e.querySelector('Shape'), life = e.querySelector('LifetimeRange');
    const param = (n) => [...e.querySelectorAll('Parameter')].find((p) => at(p, 'Name') === n);
    const c = [...e.querySelectorAll('Controller')].map((x) => ({ type: (at(x, 'Type') ?? '').toLowerCase(), x }));
    const get = (t) => c.find((k) => k.type === t.toLowerCase())?.x, all = (t) => c.filter((k) => k.type === t.toLowerCase()).map((k) => k.x);
    const texture = at(param('ColorTexture'), 'File'); if (!texture) continue;
    if (/^distort/i.test(at(e.querySelector('Material'), 'Name') ?? '')) continue;          // bends what is seen through it, like hot air: not something to draw in white
    const range = (x, d) => (x ? [num(x, 'Min', d), num(x, 'Max', d)] : null);
    const color = get('ColorRange') ? [nums(at(get('ColorRange'), 'Min')), nums(at(get('ColorRange'), 'Max'))]
      : [nums(at(get('ConstantColor'), 'Color'), [1, 1, 1, 1]), null];
    const vel = get('VelocityFromShape'), wave = get('OffsetWave'), seq = get('FrameSequence')?.querySelector('Sequence');
    emitters[at(e, 'Name')] = {
      count: Math.min(tint ? 250 : 80, num(e, 'Count', 1)), spread: num(e, 'TimeDistribution', 1), life: [num(life, 'Min', 1), num(life, 'Max', 1)],
      face: (at(e, 'FaceCamera') ?? 'true').toLowerCase() !== 'false', facing: nums(at(e, 'FacingDirection'), [0, 0, 1]),
      shape: { type: (at(shape, 'Type') ?? 'sphere').toLowerCase(), launch: num(shape, 'LaunchAngle', 0), r: num(shape, 'Radius', 0), inner: num(shape, 'InnerRadius', 0), h: num(shape, 'Height', 0), edge: /true/i.test(at(shape, 'Perimeter') ?? ''),
        even: /true/i.test(at(shape, 'RegularSpacing') ?? ''), steps: num(shape, 'SpacingSteps', 1), a: nums(at(shape, 'Start')), b: nums(at(shape, 'End')) },
      texture, front: num(param('DepthBias'), 'Value', 0), frames: num(param('FrameCount'), 'Value', 1), screen: /screen|add/i.test(at(param('BlendMode'), 'BlendMode') ?? ''),
      size: range(all('SizeRange').at(-1)) ?? [num(get('ConstantSize'), 'Size', 1), num(get('ConstantSize'), 'Size', 1)], scale: all('ScaleCurve').map(curve),
      color, fades: all('ColorCurve').map(curve), hsv: !!get('HSVColor'), base: !!(get('ColorRange') || get('ConstantColor')),
      angle: range(get('AngleRange')) ?? [num(get('ConstantAngle'), 'Angle', 0), num(get('ConstantAngle'), 'Angle', 0)],
      spin: range(get('SpinRange')) ?? [0, 0], frame: range(get('RandomFrame')), play: seq && [num(seq, 'Start', 0), num(seq, 'End', 1), num(seq, 'Duration', 1)],
      moves: !!get('ApplyVelocity') && !!vel, bias: nums(at(vel, 'Bias'), [0, 0, 0]), speed: range(vel?.querySelector('SpeedRange')) ?? [0, 0],
      fall: nums(at(get('ApplyConstantAcceleration'), 'Acceleration'), [0, 0, 0]),
      orbit: get('Orbit') && { r: range(get('Orbit').querySelector('Radius')) ?? [0, 0], rate: range(get('Orbit').querySelector('Frequency')) ?? [0, 0] },
      wave: wave && { amp: curve(wave), rate: range(wave.querySelector('Frequency')) ?? [0, 0] },
      all: num(e, 'Count', 1), any: range(get('RandomVelocity')?.querySelector('SpeedRange')), steady: nums(at(get('ConstantVelocity'), 'Velocity')),            // for looseEffect
    };
  }
  // beams as looseEffect plays them: wing-tip trails, laser bolts
  const ribbons = {};
  for (const e of root.querySelectorAll('BeamEmitter')) {
    const c = [...e.querySelectorAll('Controller')], all = (t) => c.filter((x) => at(x, 'Type')?.toLowerCase() === t.toLowerCase()), get = (t) => all(t)[0], range = (x, d) => (x ? [num(x, 'Min', d), num(x, 'Max', d)] : null);
    const param = (n) => [...e.querySelectorAll('Parameter')].find((p) => at(p, 'Name') === n), shape = e.querySelector('Shape'), life = e.querySelector('LifetimeRange'), vel = get('VelocityFromShape');
    ribbons[at(e, 'Name')] = { ribbon: true, count: Math.min(80, num(e, 'Count', 1)), segments: Math.min(get('Orbit') ? 30 : 10, num(e, 'Segments', 1)), orbit: get('Orbit') && { r: range(get('Orbit').querySelector('Radius')) ?? [0, 0], rate: range(get('Orbit').querySelector('Frequency')) ?? [0, 0], axis: nums(at(get('Orbit'), 'Axis'), [0, 1, 0]) }, long: num(e, 'Length', 1), spread: num(e, 'TimeDistribution', 1), life: [num(life, 'Min', 1), num(life, 'Max', 1)],
      shape: { type: (at(shape, 'Type') ?? 'sphere').toLowerCase(), launch: num(shape, 'LaunchAngle', 0), r: num(shape, 'Radius', 0), inner: num(shape, 'InnerRadius', 0), h: num(shape, 'Height', 0), edge: /true/i.test(at(shape, 'Perimeter') ?? ''), even: /true/i.test(at(shape, 'RegularSpacing') ?? ''), steps: num(shape, 'SpacingSteps', 1), a: nums(at(shape, 'Start')), b: nums(at(shape, 'End')) },
      texture: at(param('ColorTexture'), 'File'), mask: at(param('MaskTexture'), 'File'), screen: /screen|add/i.test(at(param('BlendMode'), 'BlendMode') ?? ''), scroll: num(param('Scroll'), 'Value', 0), tiling: num(param('Tiling'), 'Value', 1),
      size: range(all('SizeRange').at(-1)) ?? [num(get('ConstantSize'), 'Size', 1), num(get('ConstantSize'), 'Size', 1)], scale: all('ScaleCurve').map(curve), fades: all('ColorCurve').map(curve), hsv: !!get('HSVColor'),
      color: get('ColorRange') ? [nums(at(get('ColorRange'), 'Min')), nums(at(get('ColorRange'), 'Max'))] : [nums(at(get('ConstantColor'), 'Color'), [1, 1, 1, 1]), null],
      moves: !!get('ApplyVelocity'), speed: range(vel?.querySelector('SpeedRange')) ?? range(get('RandomVelocity')?.querySelector('SpeedRange')) ?? [0, 0], bias: nums(at(vel ?? get('RandomVelocity'), 'Bias'), [0, 0, 0]), steady: nums(at(get('ConstantVelocity'), 'Velocity'), [0, 0, 0]), fall: nums(at(get('ApplyConstantAcceleration'), 'Acceleration'), [0, 0, 0]) };
  }
  if (tint) for (const e of root.querySelectorAll('BeamEmitter')) {
    const c = [...e.querySelectorAll('Controller')], all = (t) => c.filter((x) => at(x, 'Type')?.toLowerCase() === t.toLowerCase()), get = (t) => all(t)[0];
    const param = (n) => [...e.querySelectorAll('Parameter')].find((p) => at(p, 'Name') === n), shape = e.querySelector('Shape'), life = e.querySelector('LifetimeRange'), speed = get('VelocityFromShape')?.querySelector('SpeedRange');
    const size = get('ConstantSize') ? [num(get('ConstantSize'), 'Size', 1), num(get('ConstantSize'), 'Size', 1)] : [num(get('SizeRange'), 'Min', 1), num(get('SizeRange'), 'Max', 1)];
    emitters[at(e, 'Name')] = { beam: true, count: num(e, 'Count', 1), segments: num(e, 'Segments', 1), long: num(e, 'Length', 1), spread: num(e, 'TimeDistribution', 1), life: [num(life, 'Min', 1), num(life, 'Max', 1)],
      along: at(shape, 'Type')?.toLowerCase() === 'skeleton', r: [num(shape, 'InnerRadius', num(shape, 'Radius', 0)), num(shape, 'Radius', 0)], speed: [num(speed, 'Min', 0), num(speed, 'Max', 0)],
      texture: at(param('ColorTexture'), 'File'), mask: at(param('MaskTexture'), 'File'), scroll: num(param('Scroll'), 'Value', 0), tiling: num(param('Tiling'), 'Value', 1),
      size, scale: all('ScaleCurve').map(curve), fades: all('ColorCurve').map(curve), color: nums(at(get('ConstantColor'), 'Color'), [1, 1, 1, 1]), fall: nums(at(get('ApplyConstantAcceleration'), 'Acceleration'), [0, 0, 0]),
      waves: all('OffsetWave').map((w) => ({ amp: curve(w), rate: [num(w.querySelector('Frequency'), 'Min', 0), num(w.querySelector('Frequency'), 'Max', 0)], phase: nums(at(w.querySelector('Phase'), 'Offset'), [0, 0, 0]) })) };
  }
  const named = (list, n) => list[n] ?? list[Object.keys(list).find((k) => k.toLowerCase() === n?.toLowerCase())];          // the files are not careful about capitals
  const every = [...root.querySelectorAll('Instance')].map((i) => ({ e: named(emitters, at(i, 'Emitter')), ribbon: named(ribbons, at(i, 'Emitter')), world: /world/i.test(at(i, 'ParticleCoordinates') ?? ''), trail: /world/i.test(at(i, 'TrailCoordinates') ?? ''), way: nums(at(i, 'Direction'), [0, 0, 1]), at: nums(at(i, 'Location'), [0, 0, 0]),
    scale: nums(at(i, 'Scale'), [1, 1, 1]), turn: nums(at(i, 'Orientation')), spin: nums(at(i, 'Spin')), slow: num(i, 'TimeDilation', 1),
    gates: [...i.children].filter((x) => /Emission/.test(x.tagName)).map((x) => [num(x, 'Time', 0), x.tagName === 'StartEmission']) })), list = every.filter((i) => i.e);
  return { end: num(root, 'EndTime', 10), beams: every.filter((i) => i.ribbon), parts: list.length || root.querySelector('Instance') ? list : Object.values(emitters).map((e) => ({ e, at: [0, 0, 0], scale: [1, 1, 1], gates: [] })) };
}

// The curve that applies at time t: the last one already begun, held at its ends.
function along(curves, t) {
  let c = null;
  for (const k of curves) if (k.min <= t || !c) c = k;
  if (!c || !c.keys.length) return null;
  const u = Math.min(1, Math.max(0, (t - c.min) / (c.max - c.min || 1))) * (c.keys.length - 1), i = Math.min(c.keys.length - 2, Math.floor(u));
  return c.keys.length === 1 ? c.keys[0] : c.keys[i].map((v, k) => lerp(v, c.keys[i + 1][k], u - i));
}
const fromHsv = ([h, s, v, a]) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1), a]; };

const VERT = `attribute vec4 tint, place; attribute vec2 look; uniform float frames, tall, face, bias, wide; uniform vec4 facing;
varying vec2 vUv; varying vec4 vTint;
void main(){
  vTint = tint; float f = floor(mod(look.y, frames));
  vUv = tall > .5 ? vec2(uv.x, (1. - uv.y + f) / frames) : vec2((uv.x + f) / frames, 1. - uv.y);
  float c = cos(look.x), s = sin(look.x); vec2 q = mat2(c, s, -s, c) * position.xy * place.w * wide;
  vec4 at = modelViewMatrix * vec4(place.xyz, 1.);
  if (face > .5) at.xy += q * length(modelMatrix[0].xyz);
  else { vec3 o = vec3(q, 0.); o += 2. * cross(facing.xyz, cross(facing.xyz, o) + facing.w * o); at = modelViewMatrix * vec4(place.xyz + o, 1.); at.z += .02; }
  gl_Position = projectionMatrix * at;
float big = place.w * wide * length(modelMatrix[0].xyz); if (big > 4.) vTint.a *= clamp(-(modelViewMatrix * vec4(place.xyz, 1.)).z / big - .3, 0., 1.);     // smoke and clouds thin out as one flies into them
  if (bias > 0.) { vec4 c = projectionMatrix * vec4(at.xy, min(at.z + bias, -.9), 1.); gl_Position.z = c.z / c.w * gl_Position.w; } }`;
const FRAG = `uniform sampler2D map; uniform float screen, stack, gain, pile; varying vec2 vUv; varying vec4 vTint;
void main(){
  vec4 m = texture2D(map, vUv) * vTint;
  // The game added these up in display brightness. For the many faint ones along a blade that comes out much brighter, hence 'stack'.
  if (screen > .5) m.rgb = stack > .5 ? m.rgb * pow(m.a, .5) : m.rgb * m.a;
  if (screen > .5 && gain <= 1.) m.rgb = min(m.rgb, 1.);                    // brighter than white would turn what is behind it black
  gl_FragColor = vec4(pow(max(m.rgb, 0.), vec3(2.2)) * gain, m.a); if (pile > 1.) gl_FragColor.rgb = min(gl_FragColor.rgb * pile, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// What is drawn in the world's own metres, though it hangs on something that moves: three would still move it along whenever its parent has moved
const inWorld = (mesh) => { mesh.matrixWorldAutoUpdate = false; mesh.matrixWorld.identity(); mesh.updateMatrixWorld = () => {}; };
const LEFT = new THREE.Vector3(), NEXT = new THREE.Vector3(), ZERO = new THREE.Vector3();
class Emitter {
  constructor({ e, at, scale, turn, gates, aim }, end, once = false, world = false) {
    Object.assign(this, { e, aim, gates, end, once, world, seat: { at: new THREE.Vector3(...at) }, clock: once ? 0 : Math.random() * end });
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; g.attributes.uv = quad.attributes.uv;
    for (const [n, k] of [['tint', 4], ['place', 4], ['look', 2]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(e.count * k), k).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = e.count;
    const map = loadDDS(e.texture, { color: false });
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.facing).normalize());
    this.uniforms = { map: { value: map }, frames: { value: e.frames }, tall: { value: 0 }, face: { value: e.face ? 1 : 0 }, screen: { value: e.screen ? 1 : 0 }, stack: { value: e.length ? 1 : 0 }, gain: { value: e.gain ?? 1 }, pile: { value: 1 }, bias: { value: 0 }, wide: { value: 1 }, facing: { value: q } };
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      ...(e.screen ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: e.gain > 1 ? THREE.OneFactor : THREE.OneMinusSrcColorFactor } : {}) });
    g.instanceCount = 0;                       // nothing until its picture is there
    map.ready.then((t) => { g.instanceCount = t ? e.count : 0; if (t) this.uniforms.tall.value = t.image.height > t.image.width ? 1 : 0; });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.userData.effect = true;
    this.mesh.position.set(...at); this.mesh.scale.set(...scale);
    if (turn?.length === 4) this.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(...turn).normalize(), turn[3] * Math.PI / 180);
    this.p = Array.from({ length: e.count }, (_, i) => ({ i, age: -(i / e.count) * e.spread * e.life[1], life: 0 }));
    if (aim?.world) { this.mesh.position.set(0, 0, 0); this.mesh.scale.set(1, 1, 1); this.mesh.quaternion.identity(); }
    if (aim && !once) return;
    if (world) { inWorld(this.mesh); for (const p of this.p) p.age = -Math.random() * e.life[1]; return; }
    if (once) return void this.restart();
    for (const p of this.p) this.birth(p, true);
    for (let k = 0; k < 12; k++) this.update(e.life[1] / 12);   // start already running
  }
  // Once only: everything begins with the file's first moment, and what comes after its last one is not born again.
  restart() {
    this.clock = 0; const from = this.gates.find((g) => g[1])?.[0] ?? 0, to = this.gates.find((g) => !g[1] && g[0] > from)?.[0] ?? this.end;
    this.p.forEach((p, i) => { this.birth(p, true); const wait = i / this.e.count * this.e.spread * this.e.life[1]; p.age = -from - wait; p.on = wait <= to - from + 1e-3; });
  }
  get over() { return this.once && this.p.every((p) => !p.on || p.age > p.life); }
  open() { if (this.closed) return false; let on = this.gates.length === 0; const t = this.clock % this.end; for (const [at, start] of this.gates) if (at <= t) on = start; return on; }
  birth(p, first) {
    const { e } = this, s = e.shape, R = Math.random, pick = ([a, b]) => lerp(a, b, R());
    p.life = pick(e.life); if (!first) p.age = 0;
    const slot = s.even ? (p.i % s.steps) / Math.max(1, s.type === 'line' ? s.steps - 1 : s.steps) : R();
    let d;
    if (s.type === 'skeleton') { const a = R() * Math.PI * 2; d = [Math.cos(a), 0, Math.sin(a)]; p.x = [0, R() * (e.length ?? 0), 0]; }   // anywhere along the blade
    else if (s.type === 'line' && s.a) { p.x = s.a.map((v, k) => lerp(v, s.b[k], slot)); d = [0, 0, 0]; }
    else if (s.type === 'cylinder') { const a = slot * Math.PI * 2; d = [Math.cos(a), 0, Math.sin(a)]; p.x = [d[0] * s.r, (R() - 0.5) * s.h, d[2] * s.r]; }
    else if (s.type === 'circle') { const a = slot * Math.PI * 2, r = s.edge ? s.r : Math.sqrt(lerp(Math.min(s.inner, s.r) ** 2, s.r ** 2, R())); d = [Math.cos(a), 0, Math.sin(a)]; p.x = d.map((v) => v * r); }
    else { const y = R() * 2 - 1, a = R() * Math.PI * 2, w = Math.sqrt(1 - y * y), r = s.r * Math.cbrt(R()); d = [Math.cos(a) * w, y, Math.sin(a) * w]; p.x = d.map((v) => v * r); }
    const v = pick(e.speed); p.v = e.moves ? d.map((q, k) => q * v + e.bias[k]) : [0, 0, 0];
    p.size = pick(e.size); p.angle = pick(e.angle) * Math.PI / 180; p.spin = pick(e.spin) * Math.PI / 180 * (R() < .5 ? -1 : 1);
    p.frame = e.frame ? Math.floor(pick(e.frame)) : 0; p.orbit = e.orbit && [pick(e.orbit.r), pick(e.orbit.rate) * Math.PI / 180, R() * 6.283]; p.rate = e.wave ? pick(e.wave.rate) * Math.PI / 180 : 0;
    const u = R(); p.color = e.color[1] ? e.color[0].map((q, k) => lerp(q, e.color[1][k], u)) : e.color[0];
    p.on = this.open(); if (this.aim) return void launch(p, d, v, e, this.aim);
    // born anywhere on the way flown since the last picture, and it stays there
    if (this.world && this.seat.now) { const { now, last, turn, size, away } = this.seat; LEFT.set(...p.x).multiplyScalar(size).applyQuaternion(turn).add(this.seat.at.lengthSq() ? away : ZERO).add(now).addScaledVector(NEXT.copy(now).sub(last), -R()); p.x = [LEFT.x, LEFT.y, LEFT.z]; p.size *= size; }
  }
  update(dt) {
    if (this.world) { const s = this.seat, m = this.mesh.parent; m.updateWorldMatrix(true, false); s.last = s.now; s.turn ??= new THREE.Quaternion(); s.now = new THREE.Vector3(); m.matrixWorld.decompose(s.now, s.turn, NEXT); s.size = NEXT.x; s.away = s.at.clone().multiplyScalar(s.size).applyQuaternion(s.turn); s.last ??= s.now; if (s.last.distanceTo(s.now) > 60) s.last = s.now; }
    const { e, mesh: { geometry: { attributes: A } } } = this; this.clock += dt;
    for (const p of this.p) {
      if (this.aim && p.age <= 0 && p.age + dt > 0 && (p.on || !this.once)) this.birth(p);
      p.age += dt; if (p.age > p.life) { if (!this.once) this.birth(p); else { const on = p.on && this.clock < this.end && this.gates.length > 1 && this.open(); if (on) this.birth(p); else p.on = false; } }
      const t = p.age / p.life, i = p.i;
      if (t < 0 || !p.on || p.age > p.stop) { A.place.setXYZW(i, 0, 0, 0, 0); continue; }
      for (let k = 0; k < 3; k++) { p.v[k] += e.fall[k] * dt; p.x[k] += p.v[k] * dt; }
      const s = along(e.scale, t)?.[0] ?? 1, f = along(e.fades, t);
      let c = f ? (e.base ? p.color.map((v, k) => v * f[k]) : f) : p.color; if (e.hsv) c = fromHsv(c);
      const w = e.wave ? along([e.wave.amp], t).map((a) => a * Math.sin(p.age * p.rate + i)) : p.orbit ? [Math.cos(p.orbit[2] + p.age * p.orbit[1]) * p.orbit[0], 0, Math.sin(p.orbit[2] + p.age * p.orbit[1]) * p.orbit[0]] : [0, 0, 0];
      if (this.aim && (e.wave || p.orbit)) LEFT.set(...w).applyQuaternion(p.turn).toArray(w);
      A.place.setXYZW(i, p.x[0] + w[0], p.x[1] + w[1], p.x[2] + w[2], p.size * s);
      A.tint.setXYZW(i, ...c); A.look.setXY(i, p.angle + p.spin * p.age, e.play ? e.play[0] + (p.age / e.play[2] % 1) * (e.play[1] - e.play[0]) : p.frame);
    }
    A.place.needsUpdate = A.tint.needsUpdate = A.look.needsUpdate = true;
  }
}

let running = [], turn = 0;
export async function addEffect(piece, def) {
  const mine = turn;
  if (!files.has(def.file)) files.set(def.file, readFile(def.file));
  const { parts, end } = await files.get(def.file);
  if (mine !== turn) return;                            // the room was left meanwhile
  const holder = new THREE.Group();
  holder.position.set(...def.position); holder.rotation.set(def.pitch, def.yaw, def.roll, 'YXZ');
  (piece.getObjectByName(def.bone) ?? piece).add(holder);
  for (const p of parts) { const x = new Emitter(p, end); holder.add(x.mesh); running.push(x); }
}
// The effects of a player's furniture. They stand beside the piece, not in it (its outline and what one walks against are made from what is in it), and follow it until it is taken away.
let seats = [];
export async function furnish(scene, root, def) {
  const mine = turn; if (!files.has(def.file)) files.set(def.file, readFile(def.file)); const { parts, beams, end } = await files.get(def.file); if (mine !== turn || !root.parent) return;
  const node = root, own = new THREE.Matrix4().compose(new THREE.Vector3(...def.position), new THREE.Quaternion().setFromEuler(new THREE.Euler(def.pitch, def.yaw, def.roll, 'YXZ')), new THREE.Vector3(1, 1, 1)), whole = new THREE.Matrix4(); if (def.seat) own.premultiply(whole.fromArray(def.seat));          // seat: the bone it hangs on
  if (beams.length) return void await shoot(scene, def.file, (at, way) => { node.updateWorldMatrix(true, false); whole.multiplyMatrices(node.matrixWorld, own).decompose(at, way, NEXT); return root.visible ? NEXT.x : 1e-4; }, { on: true, free: true, alive: () => !!root.parent });
  const holder = new THREE.Group(), list = []; holder.matrixAutoUpdate = false; holder.userData.effect = true; scene.add(holder);
  for (const p of parts) { const x = new Emitter(p, end); x.uniforms.bias.value = p.e.front; x.uniforms.wide.value = 2; holder.add(x.mesh); running.push(x); list.push(x); }
  seats.push({ holder, root, node, own, list }); followPieces();
}
function followPieces() {
  for (const s of [...seats]) {
    if (!s.root.parent) { s.holder.removeFromParent(); for (const x of s.list) { x.mesh.geometry.dispose(); x.mesh.material.dispose(); } running = running.filter((x) => !s.list.includes(x)); seats.splice(seats.indexOf(s), 1); continue; }
    s.holder.visible = s.root.visible; s.node.updateWorldMatrix(true, false); s.holder.matrix.multiplyMatrices(s.node.matrixWorld, s.own); s.holder.matrixWorldNeedsUpdate = true;
  }
}
// One effect apart from the room's own list (Starfighter): the caller adds .group somewhere, calls update and dispose. once: it plays through a single time, restart() plays it again.
// lit: the game laid sprites over each other in display brightness, where three half-bright ones make white. Counted in light they would stay dim, so each is raised by how many lie on one spot.
export async function looseEffect(file, { once = false, lit = false } = {}) {
  if (!files.has(file)) files.set(file, readFile(file));
  const { parts, beams, end } = await files.get(file), group = new THREE.Group(), list = [];
  for (const p of parts) {
    const world = !!p.world && !once, moves = { ...p.e, count: world ? Math.min(300, p.e.all) : p.e.count }; if (p.e.any && !p.e.moves) Object.assign(moves, { moves: true, speed: p.e.any }); if (p.e.steady) Object.assign(moves, { moves: true, bias: p.e.steady });
    const x = new Emitter({ ...p, e: moves }, end, once, world); x.uniforms.bias.value = p.e.front; x.uniforms.wide.value = 2;          // the files give half a sprite's width: measured on Starfighter's missile pick-up beside the bonus ring
    if (lit && p.e.screen) { const e = p.e, size = e.size[1] * 2 * (e.scale.length ? Math.max(...e.scale.flatMap((c) => c.keys.map((k) => k[0]))) : 1), go = (e.moves ? Math.max(...e.speed) * e.life[1] : 0) + (e.shape.even ? 0 : e.shape.r ?? 0), deep = e.count / (e.shape.even ? e.shape.steps || 1 : 1) * (size / (size + go)) ** 2; if (go < size * 0.5) x.uniforms.pile.value = Math.min(6, Math.max(1, deep)) ** 1.6; }          // only what stays put, like an engine's glow
    group.add(x.mesh); list.push(x);
  }
  for (const p of beams) { const x = new Ribbons(p, end, once); group.add(x.mesh); list.push(x); }
  return { file, group, update(dt) { for (const x of list) x.update(dt); }, get over() { return list.every((x) => x.over); }, restart() { for (const x of list) x.restart(); }, close() { for (const x of list) x.closed = true; },          // closed: nothing new is born, what is there lives on
    dispose() { group.removeFromParent(); for (const x of list) { x.mesh.geometry.dispose(); x.mesh.material.dispose(); } } };
}
// Beams of a loose effect. Each particle draws a ribbon along where it was during the last 'Length' seconds: in the world for the wing-tip trails, beside the ship itself for bolts.
const ROUND = new THREE.Vector3(), ROUNDED = new THREE.Quaternion(), UPWARD = new THREE.Vector3(0, 1, 0);
const PATH = 48, AT = new THREE.Vector3(), SIDEWAYS = new THREE.Quaternion();
class Ribbons {
  constructor({ ribbon: e, at, scale, turn, gates, trail, aim }, end, once) {
    Object.assign(this, { e, aim, end, once, gates, trail, at0: new THREE.Vector3(...at), size0: new THREE.Vector3(...scale), turn0: new THREE.Quaternion(), clock: 0, ways: new Map() });
    if (turn?.length === 4) this.turn0.setFromAxisAngle(new THREE.Vector3(...turn).normalize(), turn[3] * Math.PI / 180);
    const n = e.count * (e.segments + 1) * 2, g = new THREE.BufferGeometry(), index = [];
    for (const [k, w] of [['position', 3], ['ahead', 3], ['tint', 4], ['look', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < e.count; i++) for (let s = 0; s < e.segments; s++) { const v = (i * (e.segments + 1) + s) * 2; index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
    g.setIndex(index); g.setDrawRange(0, 0);
    this.uniforms = { map: { value: loadDDS(e.texture, { color: false }) }, mask: { value: e.mask ? loadDDS(e.mask, { color: false }) : null }, masked: { value: e.mask ? 1 : 0 }, plain: { value: /^white_square/i.test(e.texture) ? 1 : 0 }, gain: { value: 1 }, shift: { value: 0 }, tiling: { value: e.tiling } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RIBBON, fragmentShader: RIBBON_COLOR, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: e.screen ? THREE.OneMinusSrcColorFactor : THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.userData.effect = true; if (trail) { inWorld(this.mesh); }
    Promise.all([this.uniforms.map.value?.ready, this.uniforms.mask.value?.ready]).then(() => g.setDrawRange(0, Infinity));
    this.restart();
  }
  open() { if (this.closed) return false; let on = this.gates.length === 0; for (const [at, start] of this.gates) if (at <= this.clock % this.end) on = start; return on; }
  restart() { const { e } = this, from = this.gates.find((g) => g[1])?.[0] ?? 0; this.clock = 0; this.ways.clear(); this.p = Array.from({ length: e.count }, (_, i) => { const p = this.birth({ i }); p.age = -from - i / e.count * e.spread * e.life[1]; p.on = true; return p; }); }
  get over() { return this.once && this.p.every((p) => !p.on || p.age > p.life); }
  birth(p) {
    const { e } = this, s = e.shape, R = Math.random, pick = ([a, b]) => lerp(a, b, R()), slot = s.even ? (p.i % s.steps) / Math.max(1, s.type === 'line' ? s.steps - 1 : s.steps) : R(), a = slot * Math.PI * 2; let d = [Math.cos(a), 0, Math.sin(a)];
    if (s.type === 'line' && s.a) { p.from = s.a.map((v, k) => lerp(v, s.b[k], slot)); d = [0, 0, 0]; } else if (s.type === 'cylinder') p.from = [d[0] * s.r, (R() - 0.5) * s.h, d[2] * s.r];
    else if (s.type === 'circle') { const r = s.edge ? s.r : Math.sqrt(lerp(Math.min(s.inner, s.r) ** 2, s.r ** 2, R())); p.from = d.map((v) => v * r); } else { const y = R() * 2 - 1, w = Math.sqrt(1 - y * y), r = s.r * Math.cbrt(R()); d = [d[0] * w, y, d[2] * w]; p.from = d.map((v) => v * r); }
    p.slot = s.even ? p.i % s.steps : p.i; const v = pick(e.speed), u = R(); p.v = e.moves ? d.map((q, k) => q * v + e.bias[k] + e.steady[k]) : [0, 0, 0]; p.life = pick(e.life); p.age = 0; p.size = pick(e.size); p.color = e.color[1] ? e.color[0].map((q, k) => lerp(q, e.color[1][k], u)) : e.color[0]; if (this.aim) { p.orbit = e.orbit && [pick(e.orbit.r), pick(e.orbit.rate) * Math.PI / 180, R() * Math.PI * 2]; p.x = p.from; launch(p, d, e.moves ? v : 0, e, this.aim); p.from = p.x; } return p;
  }
  local(p, age, out) { const f = this.e.fall, h = age * age / 2; out.set(p.from[0] + p.v[0] * age + f[0] * h, p.from[1] + p.v[1] * age + f[1] * h, p.from[2] + p.v[2] * age + f[2] * h); if (this.aim && p.orbit) out.add(this.round(p, age)); return this.aim ? out : out.multiply(this.size0).applyQuaternion(this.turn0).add(this.at0); }
  round(p, age) {                                       // circling around the orbit's axis, as the hologram table's rings do
    const [r, rate, from] = p.orbit, a = from + age * rate, { aim: { scale, turn, muzzle } } = this;
    return ROUND.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyQuaternion(ROUNDED.setFromUnitVectors(UPWARD, NEXT.set(...this.e.orbit.axis).normalize())).multiply(scale).applyQuaternion(turn).multiplyScalar(muzzle.size).applyQuaternion(muzzle.turn);
  }
  update(dt) {
    const { e, mesh, trail } = this, { position, ahead, tint, look } = mesh.geometry.attributes; this.clock += dt; this.uniforms.shift.value = this.clock * e.scroll % 1; let wide = 2, v = 0;
    if (trail) { mesh.parent.updateWorldMatrix(true, false); mesh.parent.matrixWorld.decompose(NEXT, SIDEWAYS, LEFT); wide = 2 * LEFT.x; }
    for (const p of this.p) {
      if (this.aim && p.age <= 0 && p.age + dt > 0 && p.on) { this.birth(p); p.on = this.once || this.open(); }
      p.age += dt; if (p.age > p.life) { if (this.once) p.on = false; else { const over = p.age - p.life; this.birth(p); p.age = Math.min(over, p.life); p.on = this.open(); } }
      let way = null;
      if (trail) { way = this.ways.get(p.slot); if (!way) this.ways.set(p.slot, way = { at: new Float32Array(PATH * 3), t: new Float64Array(PATH), n: 0, now: -1 });
        if (!way.n || way.now !== this.clock && dt > 0) { this.local(p, Math.max(0, p.age), AT).applyMatrix4(mesh.parent.matrixWorld); const k = way.n++ % PATH; way.at.set([AT.x, AT.y, AT.z], k * 3); way.t[k] = way.now = this.clock; } }
      const on = p.on && p.age >= 0 && p.age <= p.life && !(p.age > p.stop), t = Math.max(0, Math.min(1, p.age / p.life)); let c = p.color.slice(), size = on ? p.size * wide * (along(e.scale, t)?.[0] ?? 1) : 0; for (const f of e.fades.length ? [along(e.fades, t)] : []) if (f) c = c.map((q, k) => q * f[k]); if (e.hsv) c = fromHsv(c);
      const long = Math.min(Math.max(0, p.age), e.long); const pts = [];
      for (let s = 0; s <= e.segments; s++) {
        const back = long * (1 - s / e.segments);
        if (!trail) this.local(p, Math.max(0, p.age) - back, AT);
        else { const T = this.clock - back; let k = way.n - 1; const first = Math.max(0, way.n - PATH); while (k > first && way.t[k % PATH] > T) k--; const a = k % PATH, b = Math.min(way.n - 1, k + 1) % PATH, u = b === a || way.n < 1 ? 0 : Math.max(0, Math.min(1, (T - way.t[a]) / (way.t[b] - way.t[a] || 1))); AT.set(lerp(way.at[a * 3], way.at[b * 3], u), lerp(way.at[a * 3 + 1], way.at[b * 3 + 1], u), lerp(way.at[a * 3 + 2], way.at[b * 3 + 2], u)); }
        pts.push(AT.x, AT.y, AT.z);
      }
      for (let s = 0; s <= e.segments; s++) { const a = Math.max(0, s - 1) * 3, b = Math.min(e.segments, s + 1) * 3;
        for (const side of [-1, 1]) { position.setXYZ(v, pts[s * 3], pts[s * 3 + 1], pts[s * 3 + 2]); ahead.setXYZ(v, pts[b] - pts[a], pts[b + 1] - pts[a + 1], pts[b + 2] - pts[a + 2]); tint.setXYZW(v, c[0], c[1], c[2], c[3]); look.setXYZ(v++, s / e.segments, side, size); } }
    }
    position.needsUpdate = ahead.needsUpdate = tint.needsUpdate = look.needsUpdate = true;
  }
}
// Beams: ribbons that trail behind particles flying up (or off) a lightsaber blade. +y is the way the blade points.
const RIBBON = `attribute vec3 ahead; attribute vec4 tint; attribute vec3 look; varying vec2 vUv; varying vec4 vTint;
void main(){ vUv = vec2(look.x, look.y * .5 + .5); vTint = tint;
  vec4 p = modelViewMatrix * vec4(position, 1.); vec2 d = (modelViewMatrix * vec4(ahead, 0.)).xy; d = length(d) > 1e-6 ? normalize(d) : vec2(0., 1.);
  p.xy += vec2(-d.y, d.x) * look.y * look.z * .5; gl_Position = projectionMatrix * p; }`;
const RIBBON_COLOR = `uniform sampler2D map, mask; uniform float shift, tiling, plain, masked, gain; varying vec2 vUv; varying vec4 vTint;
void main(){
  vec4 m = texture2D(map, vec2(vUv.x * tiling + shift, vUv.y)); if (plain > .5) m = vec4(1.);
  m *= vTint; if (masked > .5) { vec4 k = texture2D(mask, vUv); m.a *= k.a; if (plain > .5) m.rgb *= k.rgb; }
  gl_FragColor = vec4(pow(max(m.rgb, 0.), vec3(2.2)) * pow(m.a, 1.1) * gain, m.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DOWN = new THREE.Vector3(), HOW = new THREE.Quaternion();
class Beams {
  constructor(e, { gates, slow }, length) {
    Object.assign(this, { e, length, clock: 0, slow });
    const n = e.count * (e.segments + 1) * 2, g = new THREE.BufferGeometry(), index = [];
    for (const [k, w] of [['position', 3], ['ahead', 3], ['tint', 4], ['look', 3]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < e.count; i++) for (let s = 0; s < e.segments; s++) { const v = (i * (e.segments + 1) + s) * 2; index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
    g.setIndex(index);
    this.uniforms = { map: { value: loadDDS(e.texture, { color: false }) }, mask: { value: e.mask ? loadDDS(e.mask, { color: false }) : null }, masked: { value: e.mask ? 1 : 0 },
      plain: { value: /^white_square/i.test(e.texture) ? 1 : 0 }, gain: { value: e.gain ?? 1 }, shift: { value: 0 }, tiling: { value: e.tiling } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RIBBON, fragmentShader: RIBBON_COLOR, uniforms: this.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: e.gain > 1 ? THREE.OneFactor : THREE.OneMinusSrcColorFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.userData.effect = true;
    const wait = gates[0]?.[1] ? gates[0][0] : 0;         // starts a little later than the others
    this.p = Array.from({ length: e.count }, (_, i) => { const p = this.birth({}); p.age = -wait - i / e.count * e.spread * e.life[1]; return p; });
  }
  birth(p) {
    const { e } = this, R = Math.random, pick = ([a, b]) => lerp(a, b, R()), a = R() * Math.PI * 2, r = pick(e.r), v = pick(e.speed);
    p.age = 0; p.life = pick(e.life); p.size = pick(e.size); p.rate = e.waves.map((w) => pick(w.rate) * Math.PI / 180); p.turn = R() * Math.PI * 2;
    if (e.along) { p.from = [0, R() * this.length, 0]; const y = R() * 2 - 1, w = Math.sqrt(1 - y * y); p.v = [Math.cos(a) * w * v, y * v, Math.sin(a) * w * v]; }
    else { p.from = [Math.cos(a) * r, 0, Math.sin(a) * r]; p.v = [0, v, 0]; }
    p.speed = Math.max(v, 1e-3); return p;
  }
  at(p, age, out) {
    const { e } = this, f = this.fall, half = age * age / 2;
    for (let k = 0; k < 3; k++) out[k] = p.from[k] + p.v[k] * age + f[k] * half;
    e.waves.forEach((w, i) => {                           // the file's x and y are the two directions across the beam
      const amp = along([w.amp], age / p.life), a = p.turn + age * p.rate[i];
      out[0] += amp[0] * Math.sin(a + w.phase[0] * Math.PI / 180); out[2] += amp[1] * Math.sin(a + w.phase[1] * Math.PI / 180);
    });
    return out;
  }
  update(dt) {
    const { e, mesh } = this, { position, ahead, tint, look } = mesh.geometry.attributes, A = [0, 0, 0], B = [0, 0, 0];
    dt *= this.slow; this.clock += dt; this.uniforms.shift.value = this.clock * e.scroll % 1;
    DOWN.set(...e.fall).applyQuaternion(mesh.getWorldQuaternion(HOW).invert()); this.fall = [DOWN.x, DOWN.y, DOWN.z];   // sparks fall to the floor however he holds it
    let v = 0;
    for (const p of this.p) {
      p.age += dt; if (p.age > p.life) this.birth(p);
      const on = p.age >= 0, t = Math.max(0, p.age) / p.life, fade = along(e.fades, t) ?? [1, 1, 1, 1], width = on ? p.size * (along(e.scale, t)?.[0] ?? 1) : 0, tail = Math.min(Math.max(0, p.age), e.long / p.speed);
      for (let s = 0; s <= e.segments; s++) {
        const u = s / e.segments, age = Math.max(0, p.age) - tail * (1 - u);
        this.at(p, age, A); this.at(p, age + 0.004, B);
        for (const side of [-1, 1]) {
          position.setXYZ(v, ...A); ahead.setXYZ(v, B[0] - A[0], B[1] - A[1], B[2] - A[2]);
          tint.setXYZW(v, ...e.color.map((c, k) => c * fade[k])); look.setXYZ(v++, u, side, width);
        }
      }
    }
    position.needsUpdate = ahead.needsUpdate = tint.needsUpdate = look.needsUpdate = true;
  }
}

// Turned up by hand where the file's own values come out too faint here: [brightness, width of the sparks].
const STRONGER = { 'weapon_sparking.xml': [4, 2.2] };
// A crystal's effect along a lightsaber blade, in the crystal's colour. The caller updates and disposes it.
export async function bladeEffect(file, tint, length) {
  const { parts, end } = await readFile(file, [...tint, 1]), group = new THREE.Group(), [gain, wide] = STRONGER[file] ?? [1, 1];
  const list = parts.map((p) => {
    const gates = p.gates.some(([, start]) => !start) ? p.gates : [];     // "start" alone only means a late start
    const x = p.e.beam ? new Beams({ ...p.e, gain, size: p.e.size.map((v) => v * wide) }, p, length) : new Emitter({ ...p, gates, e: { ...p.e, length, gain } }, end);
    if (!p.e.beam && p.e.life[0] > 5) for (const q of x.p) q.age = q.life * 0.4;   // the slow ones would take many seconds to fade in
    const turning = new THREE.Group(); turning.add(x.mesh); group.add(turning);
    return { x, turning, spin: (p.spin?.[3] ?? 0) * Math.PI / 180, slow: p.e.beam ? 1 : p.slow ?? 1 };
  });
  return { group, update: (dt) => { for (const q of list) { q.turning.rotation.y += q.spin * dt; q.x.update(dt * q.slow); } } };
}
const spot = new THREE.Vector3();
export function updateEffects(dt, eye, octree) {
  flyBolts(dt, eye, octree); flyShots(dt, octree);
  followPieces();
  for (const x of running) if (x.mesh.getWorldPosition(spot).distanceToSquared(eye) < 70 * 70) x.update(dt);
}
export function clearEffects() { turn++; for (const s of seats) s.holder.removeFromParent(); seats = []; clearShots(); for (const x of running) { x.mesh.geometry.dispose(); x.mesh.material.dispose(); } running = []; }

// ---- the player's guns ---- The weapon's own particle file, played from its muzzle. Emitters fly along their instance's Direction (+z: out of the barrel)
// or up to 'LaunchAngle' away from it. What is in "World" coordinates stays where it was fired; the rest goes on sitting on the muzzle.
// 'TimeDilation' (.2 on flames, cold and flowers) is left out: slowed down five times, the flame would leave the barrel only when the attack is nearly over.
const FAST = 10, NORMAL = new THREE.Vector3(), PLACE = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), beam = new THREE.Ray();
function launch(p, d, speed, e, aim) {                 // turns a particle just born from its shape's own space into the shot's
  const s = e.shape, a = s.launch * Math.PI / 180, bias = e.steady && !e.any ? e.bias.map((v, k) => v + e.steady[k]) : e.bias;
  if (s.type === 'circle' || s.type === 'cylinder') NORMAL.set(d[0] * Math.sin(a), Math.cos(a), d[2] * Math.sin(a)); else NORMAL.set(...d);
  NORMAL.multiplyScalar(speed).applyQuaternion(aim.way); if (e.moves) NORMAL.add(PLACE.set(...bias));
  PLACE.set(...p.x).applyQuaternion(aim.way); p.turn = aim.way; p.stop = Infinity;
  if (aim.world) {
    const { muzzle } = aim; p.size *= muzzle.size * aim.scale.x;
    PLACE.multiply(aim.scale).applyQuaternion(aim.turn).add(aim.at).multiplyScalar(muzzle.size).applyQuaternion(muzzle.turn).add(muzzle.at);
    NORMAL.multiplyScalar(muzzle.size).applyQuaternion(aim.turn).applyQuaternion(muzzle.turn); p.turn = muzzle.turn.clone().multiply(aim.turn).multiply(aim.way);
    const fast = NORMAL.length(); if (fast >= FAST) p.stop = muzzle.reach() / fast;          // the quick ones end at a wall
  }
  p.x = PLACE.toArray(); p.v = NORMAL.toArray();
}
let fired = [];
const shotFile = (file) => { if (!files.has(file)) files.set(file, readFile(file).catch((e) => { files.delete(file); throw e; })); return files.get(file); };
// Loads a gun's effect with its pictures, so that the first shot is not late.
export async function readyShot(file) { const { parts, beams } = await shotFile(file); await Promise.all([...parts.map((p) => p.e), ...beams.map((p) => p.ribbon)].flatMap((e) => [e.texture, e.mask]).filter(Boolean).map((t) => loadDDS(t, { color: false }).ready)); }
// place(at, turn) says where the muzzle is and which way it points, asked again every picture. on: goes on until close() is called.
// free: it does not end at walls. alive: once this says no, it is taken away.
export async function shoot(scene, file, place, { on = false, free = false, alive = null } = {}) {
  const mine = turn, { parts, beams, end } = await shotFile(file); if (mine !== turn) return null;
  const muzzle = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: 1, wall: null, reach() { if (free) return Infinity; if (this.wall == null) { beam.set(this.at, new THREE.Vector3(0, 0, 1).applyQuaternion(this.turn)); this.wall = this.octree?.rayIntersect(beam)?.distance ?? Infinity; } return this.wall; } };
  const seat = new THREE.Group(), still = new THREE.Group(), list = []; seat.userData.effect = still.userData.effect = true; muzzle.size = place(muzzle.at, muzzle.turn) || 1; scene.add(seat, still);
  const aim = (p) => ({ muzzle, world: p.world, way: new THREE.Quaternion().setFromUnitVectors(Y, new THREE.Vector3(...p.way).normalize()), at: new THREE.Vector3(...p.at), scale: new THREE.Vector3(...p.scale),
    turn: p.turn?.length === 4 ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...p.turn).normalize(), p.turn[3] * Math.PI / 180) : new THREE.Quaternion() });
  for (const p of parts) {
    const e = { ...p.e, count: Math.min(300, p.e.all) }; if (e.any && !e.moves) Object.assign(e, { moves: true, speed: e.any }); if (e.steady) e.moves = true;
    const x = new Emitter({ ...p, e, aim: aim(p) }, end, !on); x.uniforms.bias.value = e.front; x.uniforms.wide.value = 2; (p.world ? still : seat).add(x.mesh); list.push(x);
  }
  for (const p of beams) { const x = new Ribbons({ ...p, aim: { ...aim(p), world: true } }, end, !on); still.add(x.mesh); list.push(x); }
  const shot = { file, list, muzzle, seat, still, place, alive, close() { for (const x of list) x.closed = true; } }; fired.push(shot); return shot;
}
const dropShot = (s) => { s.seat.removeFromParent(); s.still.removeFromParent(); for (const x of s.list) { x.mesh.geometry.dispose(); x.mesh.material.dispose(); } };
const spent = (x) => (!x.once && !x.closed ? false : x.p.every((p) => (!p.on && (x.closed || x.once)) || p.age > Math.min(p.life, p.stop ?? Infinity)));
function flyShots(dt, octree) {
  for (const s of [...fired]) {
    if (s.alive && !s.alive()) { dropShot(s); fired.splice(fired.indexOf(s), 1); continue; }
    s.muzzle.octree = octree; s.muzzle.wall = null; s.muzzle.size = s.place(s.muzzle.at, s.muzzle.turn) || 1; s.seat.scale.setScalar(s.muzzle.size); s.seat.position.copy(s.muzzle.at); s.seat.quaternion.copy(s.muzzle.turn);
    for (const x of s.list) x.update(dt);
    if (s.list.every(spent)) { dropShot(s); fired.splice(fired.indexOf(s), 1); }
  }
}
function clearShots() { fired.forEach(dropShot); fired = []; }
export const shotCount = () => fired.map((s) => s.file);

// ---- the shooting range ---- A shot as BlasterBolt_Rifle_Blue.xml describes it: a flash .2 m wide for a quarter of a second, and a capsule of light
// .07 wide, 40 metres a second, for one second. Its length there, .035, is shorter than it is wide and shows as a dot at that speed, so it is drawn longer (ours).
const BOLT = { speed: 40, life: 1, wide: 0.07, long: 0.55, flash: 0.2, flashLife: 0.25 };
const strip = new THREE.PlaneGeometry(1, 1), shots = [], UP = new THREE.Vector3(), SIDE = new THREE.Vector3(), OUT = new THREE.Vector3(), M = new THREE.Matrix4();
const glow = (map) => new THREE.MeshBasicMaterial({ map: loadDDS(map), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
let boltLook, flashLook;
export function bolt(scene, from, way) {
  boltLook ??= Object.assign(glow('beam_mask_capsule_fatter_blue.dds'), { toneMapped: false }); flashLook ??= glow('glow_muzzleflash_01_blue.dds');
  const line = new THREE.Mesh(strip, boltLook), puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashLook.map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  puff.position.copy(from); puff.scale.setScalar(BOLT.flash); line.matrixAutoUpdate = false; line.frustumCulled = false; line.renderOrder = puff.renderOrder = 5; line.userData.effect = puff.userData.effect = true;
  scene.add(line, puff); shots.push({ line, puff, at: from.clone(), way: way.clone().normalize(), age: 0 });
}
const far = new THREE.Ray();
function flyBolts(dt, eye, octree) {
  for (let i = shots.length; i--;) {
    const s = shots[i]; let step = BOLT.speed * dt; s.age += dt;
    if (!s.hit) { if (octree) { far.set(s.at, s.way); s.reach ??= octree.rayIntersect(far)?.distance ?? Infinity; } s.gone = (s.gone ?? 0) + step; if (s.gone >= s.reach || s.age > BOLT.life) { s.hit = true; s.line.visible = false; } s.at.addScaledVector(s.way, step); }
    OUT.copy(eye).sub(s.at); UP.crossVectors(OUT, s.way).normalize(); SIDE.crossVectors(s.way, UP);
    s.line.matrix.copy(M.makeBasis(OUT.copy(s.way).multiplyScalar(BOLT.long), UP.multiplyScalar(BOLT.wide), SIDE).setPosition(s.at));
    s.puff.material.opacity = Math.max(0, 1 - Math.max(0, s.age / BOLT.flashLife - 0.5) * 2);
    if (s.hit && s.age > BOLT.flashLife) { s.line.removeFromParent(); s.puff.removeFromParent(); s.puff.material.dispose(); shots.splice(i, 1); }
  }
}
export function clearBolts() { for (const s of shots) { s.line.removeFromParent(); s.puff.removeFromParent(); s.puff.material.dispose(); } shots.length = 0; }
export const boltCount = () => shots.filter((s) => !s.hit).length;

// ---- a lightsaber cutting a wall ---- after Lightsaber_Cut_Trail.xml and Lightsaber_Cut_Ring.xml: a glowing ribbon .15 m wide that follows the blade's tip
// and cools over five seconds, and the whole ring, .9 across at its middle, once it is cut through.
export function cutTrail(kind, bone, off, scene) {
  const look = Object.assign(glow(kind === 'ring' ? 'ring_lightsaber_cut.dds' : 'tile_lightsaber_cut.dds'), { color: new THREE.Color(1.6, 1.5, 1.1), opacity: 0 }), at = new THREE.Vector3();
  if (kind === 'ring') {
    const m = new THREE.Mesh(strip, look); m.position.set(...off); m.scale.setScalar(1.8); m.renderOrder = 5; m.userData.effect = true; bone.add(m); let a = 0;
    return { update(dt, on) { a = Math.min(1, Math.max(0, a + (on ? dt / 0.85 : -dt / 2))); look.opacity = a; m.visible = a > 0; }, dispose() { m.removeFromParent(); look.dispose(); } };
  }
  const MOST = 160, g = new THREE.BufferGeometry(), index = [], marks = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(MOST * 4), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MOST * 6), 3));
  for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  g.setIndex(index); g.setDrawRange(0, 0); look.vertexColors = true; look.opacity = 1;
  const m = new THREE.Mesh(g, look); m.frustumCulled = false; m.renderOrder = 5; m.userData.effect = true; scene.add(m);
  const n = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), d = new THREE.Vector3(), side = new THREE.Vector3();
  return {
    update(dt, on) {
      for (const k of marks) k.age += dt; while (marks.length && marks[0].age > 5) marks.shift();
      if (on) { bone.localToWorld(at.set(...off)); const last = marks.at(-1); if (!last || last.at.distanceTo(at) > 0.03 || (last.age > 0.2 && last.at.distanceTo(at) < 0.03)) { if (last && last.at.distanceTo(at) < 0.03) last.age = 0; else marks.push({ at: at.clone(), age: 0 }); } }
      if (marks.length > MOST) marks.shift();
      let host = bone; while (host.parent && !/^Actor_/.test(host.name)) host = host.parent; n.set(0, 0, 1).applyQuaternion(host.getWorldQuaternion(q));
      const { position: P, uv: U, color: C } = g.attributes; let long = 0;
      marks.forEach((k, i) => {
        const a = marks[Math.max(0, i - 1)].at, b = marks[Math.min(marks.length - 1, i + 1)].at; d.subVectors(b, a); if (d.lengthSq() < 1e-8) d.set(1, 0, 0); side.crossVectors(d.normalize(), n).multiplyScalar(0.075);
        if (i) long += k.at.distanceTo(marks[i - 1].at); const heat = Math.max(0, 1 - k.age / 5);
        P.setXYZ(i * 2, k.at.x + side.x, k.at.y + side.y, k.at.z + side.z); P.setXYZ(i * 2 + 1, k.at.x - side.x, k.at.y - side.y, k.at.z - side.z); U.setXY(i * 2, long * 1.5, 0); U.setXY(i * 2 + 1, long * 1.5, 1);
        for (const v of [0, 1]) C.setXYZ(i * 2 + v, heat, heat * heat, heat ** 3);
      });
      P.needsUpdate = U.needsUpdate = C.needsUpdate = true; g.setDrawRange(0, Math.max(0, marks.length - 1) * 6);
    },
    dispose() { m.removeFromParent(); g.dispose(); look.dispose(); },
  };
}
