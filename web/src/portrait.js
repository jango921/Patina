// The player panel asks the game client for `imgps://<player id>`. Answer it with a head-and-shoulders
// picture of the current character, so the portrait always matches what he is wearing.
import * as THREE from 'three';

let deliver;
let picture = new Promise((r) => { deliver = (u) => { r(u); picture = Promise.resolve(u); }; });
const realFetch = window.fetch.bind(window);
window.fetch = (req, init) => {
  const url = typeof req === 'string' ? req : req?.url ?? String(req);
  return url.startsWith('imgps:') ? picture.then((u) => realFetch(u)) : realFetch(req, init);
};

let renderer = null, last = null;                         // kept: making a new one each time holds everything up
function ready(w, h) {
  if (!renderer) { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.toneMapping = THREE.ACESFilmicToneMapping; }
  if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h, false);
}
const ARMS = /clav|shoulder|arm|elbow|wrist|hand/i;
export async function takePortrait(avatar) {
  try {
    const waits = [];
    avatar.root.traverse((o) => { for (const k of ['map', 'aoMap', 'emissiveMap']) if (o.material?.[k]?.ready) waits.push(o.material[k].ready); });
    await Promise.all(waits);
    ready(256, 256);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(17, 1, 0.05, 10);
    scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8a7460, 2.6));
    const key = new THREE.DirectionalLight(0xfff0d8, 3); key.position.set(-1.2, 2.6, -2); scene.add(key);

    // borrow the character for one frame; he faces -Z
    const { root } = avatar, home = root.parent, at = root.position.clone(), turn = root.rotation.y;
    root.position.set(0, 0, 0); root.rotation.y = 0; scene.add(root);
    // standing at ease he looks to the side: for the picture his body and head take the pose he was made in, which looks straight ahead; his arms keep hanging
    const skeletons = new Set(), pose = new Map(); root.traverse((o) => { if (o.skeleton) skeletons.add(o.skeleton); });
    for (const s of skeletons) for (const b of s.bones) if (!pose.has(b)) pose.set(b, [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    const fresh = () => { root.updateMatrixWorld(true); skeletons.forEach((s) => { s.frame = -1; }); };
    skeletons.forEach((s) => s.pose());
    pose.forEach(([, q], b) => { if (ARMS.test(b.name)) b.quaternion.copy(q); }); fresh();
    const head = new THREE.Vector3(); root.getObjectByName('head').getWorldPosition(head);
    camera.position.set(head.x - 0.28, head.y + 0.1, head.z - 1.6);   // a little from the side
    camera.lookAt(head.x, head.y + 0.03, head.z);
    const held = ['R_wield', 'L_wield'].map((n) => root.getObjectByName(n)).filter((o) => o?.visible);   // no blades across the picture
    held.forEach((o) => { o.visible = false; });
    renderer.render(scene, camera);
    held.forEach((o) => { o.visible = true; });
    const made = new Promise((r) => renderer.domElement.toBlob(r, 'image/png'));
    pose.forEach(([p, q, s], b) => { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); });
    root.position.copy(at); root.rotation.y = turn; home ? home.add(root) : root.removeFromParent(); fresh();
    const url = URL.createObjectURL(await made), old = last; last = url; if (old) setTimeout(() => URL.revokeObjectURL(old), 10000);
    deliver(url);
    return url;
  } catch (e) { console.warn('portrait failed', e); }
}

// The figure in the profile: the whole character, turning. In the recording half a turn takes about 9 seconds, from facing right to facing front; it is 229 px high and stands with its feet 429 px below the top of the window.
const TURN = -Math.PI / 9, HIGH = 229, FEET = 429, CENTRE = 84, WIDE = 116, ABOVE = 24, TALL = 1.9;
const holder = (k) => { if (k?.kids?.some((c) => c.name === 'tfCharacterName1')) return k.kids.find((c) => c.kind === 'shape' && c.depth < 2); for (const c of k?.kids ?? []) { const x = holder(c); if (x) return x; } return null; };
// make: gives him as he looks now, his weapons put away (looks.js mannequin). Gives { renew, close }.
export function figure(m, make) {
  let who = null, turn = 0, then = performance.now();
  const out = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 2), scene = new THREE.Scene(), perPixel = TALL / HIGH, tall = HIGH + ABOVE + 16, start = performance.now(); let on = true;
  out.className = 'figure'; out.width = Math.round(WIDE * dpr); out.height = Math.round(tall * dpr); m.player.parentNode.append(out);
  const camera = new THREE.PerspectiveCamera(12, WIDE / tall, 0.5, 40), away = tall * perPixel / 2 / Math.tan(camera.fov * Math.PI / 360), middle = (tall / 2 - 16) * perPixel;
  camera.position.set(0, middle, -away); camera.lookAt(0, middle, 0);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8a7460, 1.5)); const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-1, 2.2, -3); scene.add(key);
  const pen = out.getContext('2d'), shade = holder(m.part('_root'));                 // the blue shape that stood there until the figure had loaded
  const step = (now) => {
    if (!on || m.closed) return; requestAnimationFrame(step);
    const at = m.place('_root.instance1.mcBackground'); if (!at) return;
    Object.assign(out.style, { left: Math.round(at.left + CENTRE - WIDE / 2) + 'px', top: Math.round(at.top + FEET + 16 - tall) + 'px', width: WIDE + 'px', height: tall + 'px' });
    const dt = Math.min((now - then) / 1000, 0.1); then = now; if (!who) return;
    ready(out.width, out.height); who.move(dt); who.root.rotation.y = (now - start) / 1000 * TURN; who.root.updateMatrixWorld(true);
    renderer.render(scene, camera); pen.clearRect(0, 0, out.width, out.height); pen.drawImage(renderer.domElement, 0, 0);
    if (shade?.visible) { shade.visible = false; m.redraw(); }
  };
  async function renew() {
    const mine = ++turn, next = await make().catch((e) => { console.warn('figure failed', e); return null; }); if (!next) return;
    if (!on || mine !== turn) return next.close();
    if (who) { who.root.removeFromParent(); who.close(); } who = next; scene.add(who.root);
  }
  renew(); requestAnimationFrame(step);
  return { renew, close() { on = false; out.remove(); who?.close(); } };
}

// A set in the shop, where the game drew it in 3D (InventoryScreen.ShowItemGroup): `who` from looks.js mannequin(), turning like the figure above; or, for furniture, the set's picture.
// path: the part of the window it stands in. Gives { hide, close }.
// see: { from, at, angle } another place for the camera than in front of a figure's whole height.
export function showcase(m, path, { who = null, image = null, see = null }) {
  const out = document.createElement('canvas'), pen = out.getContext('2d'), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(12, 1, 0.5, 60), start = performance.now(), dpr = Math.min(devicePixelRatio || 1, 2);
  let on = true, hidden = false, then = start; out.className = 'figure'; m.player.parentNode.append(out);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8a7460, 1.5)); const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-1, 2.2, -3); scene.add(key);
  if (who) scene.add(who.root);
  const step = (now) => {
    if (!on || m.closed) return; requestAnimationFrame(step);
    const at = m.place(path); out.style.display = !at || hidden ? 'none' : ''; if (!at || hidden) return;
    const w = at.right - at.left, h = (at.bottom - at.top) * (see ? 1 : 0.84), wide = Math.round(w * dpr), high = Math.round(h * dpr); if (wide < 2 || high < 2) return;      // the price stands below
    if (out.width !== wide || out.height !== high) { out.width = wide; out.height = high; }
    const o = see ? out.parentNode.getBoundingClientRect() : { left: 0, top: 0 }; Object.assign(out.style, { left: at.left - o.left + 'px', top: at.top - o.top + 'px', width: w + 'px', height: h + 'px' });
    pen.clearRect(0, 0, wide, high);
    if (who) {
      const tall = 2.15; ready(wide, high); who.move(Math.min((now - then) / 1000, 0.1)); then = now; who.root.rotation.y = (now - start) / 1000 * TURN; who.root.updateMatrixWorld(true);
      camera.aspect = wide / high; camera.position.set(0, tall / 2 - 0.08, -tall / 2 / Math.tan(camera.fov * Math.PI / 360)); camera.lookAt(0, tall / 2 - 0.08, 0); if (see) { camera.fov = see.angle; camera.position.set(...see.from); camera.lookAt(...see.at); } camera.updateProjectionMatrix();
      renderer.render(scene, camera); pen.drawImage(renderer.domElement, 0, 0);
    } else if (image?.complete && image.naturalWidth) { const n = Math.min(wide, high) * 0.55; pen.drawImage(image, (wide - n) / 2, (high - n) / 2, n, n); }
  };
  requestAnimationFrame(step);
  return { hide(yes) { hidden = yes; }, close() { on = false; out.remove(); who?.close(); } };
}
