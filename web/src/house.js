// Player houses. The lots, their light and the furniture come from the original's files (tools/build-housing.mjs); the windows are the game's own: HouseSelect, HouseOwnerWindow,
// HouseEditWindow, HousePlacementContextWindow and HouseNameEditWindow. What the server kept is kept in saves.js, each lot by itself (cwaHouse:<lot>), and from there in the database.
// As in recordings (youtube ZRyoJp7qJtY, KjX8zTlD1dw): the owner's panel at the bottom right; in edit mode it and the bar make way for the edit panel, which hides while a piece is placed.
// The build area of Mustafar is that of the open server project Oxide. Ours: that every lot and all furniture is free, as much of it as one likes, and the words of house names.
import { saves } from './saves.js';
import { NAME } from './me.js';
import * as THREE from 'three';
import { TGALoader } from 'three/addons/loaders/TGALoader.js';
import { applyTextures, loadDDS } from './textures.js';
import { buildOctree } from './slowly.js';
import { furnish } from './effects.js';
import { anyOpen, closeWindow, openWindow, runMovie } from './windows.js';
import { credits, isOwned, itemRows, readStock } from './store.js';
import { ABOVE, LARGEST, MOST_PIECES, SMALLEST, STEP } from './houserules.js';
import { windowSound } from './audio.js';
import { label } from './text.js';
import { settings } from './settings.js';
import { typing } from './chat.js';

export const PREFIX = 'House:';
export const lotOf = (room) => (room?.startsWith(PREFIX) ? room.slice(PREFIX.length) : null);
let list = null;                                          // housing/items.json: lots, categories, sets, items
export const readHousing = async () => (list ??= await (await fetch('./assets/housing/items.json')).json());

// ---- what is kept ---- its form: houserules.js
const KEY = 'cwaHouse:', kept = new Map(), parse = (s, or) => { try { return JSON.parse(s) ?? or; } catch { return or; } };
// Without an account all houses once lay in one entry of this browser; the server does the same for accounts.
if (saves.cwaHouses) { for (const [id, h] of Object.entries(parse(saves.cwaHouses, {}))) saves[KEY + id] ??= JSON.stringify(h); delete saves.cwaHouses; }
const houseOf = (id) => { if (!kept.has(id)) { const h = parse(saves[KEY + id] || '{}', {}); h.things ??= []; kept.set(id, h); } return kept.get(id); };
const save = () => { saves[KEY + here.id] = JSON.stringify(here.house); };
addEventListener('storage', (e) => { if (e.key?.startsWith(KEY)) kept.delete(e.key.slice(KEY.length)); });

// ---- names ---- A house was named with three words from fixed lists (HouseNames.txt, 363 of them). Those words are lost, so these are ours; "Amazing Frontline Citadel" is on a recording.
const WORDS = [['Amazing', 'Ancient', 'Brave', 'Crimson', 'Distant', 'Fearless', 'Golden', 'Grand', 'Hidden', 'Legendary', 'Mighty', 'Mysterious', 'Noble', 'Peaceful', 'Royal', 'Secret', 'Silent', 'Stellar'],
  ['Battle', 'Bounty', 'Clone', 'Crystal', 'Desert', 'Droid', 'Forest', 'Frontline', 'Galactic', 'Ice', 'Jedi', 'Lightsaber', 'Mandalorian', 'Outer Rim', 'Republic', 'Shadow', 'Starfighter', 'Volcano'],
  ['Academy', 'Base', 'Bunker', 'Camp', 'Citadel', 'Compound', 'Den', 'Fortress', 'Garden', 'Hall', 'Hideout', 'Manor', 'Outpost', 'Palace', 'Retreat', 'Sanctuary', 'Station', 'Temple']];
const words = WORDS.flatMap((l, part) => l.map((w, i) => ({ Id: part * 100 + i + 1, Part: part + 1, String: w })));
const nameOf = (id) => { const own = houseOf(id).name; return own ? own.map((n) => words.find((w) => w.Id === Number(n))?.String ?? '').join(' ') : list.lots.find((l) => l.id === id).name; };

const table = (data) => (kind, a, b, c) => { const rows = data[a]?.(); return kind === 'rows' ? rows?.length ?? 0 : kind === 'data' ? (rows?.[b]?.[c] === undefined ? null : String(rows[b][c])) : kind === 'find' ? rows?.findIndex((r) => String(r[b]) === String(c)) ?? -1 : null; };

// ---- the list of houses: HouseSelect.swf, in the frame it names itself, Communicator.swf ----
let here = null, go = () => {}, say = () => {};           // the lot one is on; goes to a room; shows a message
export async function openHouseList() {
  await readHousing();
  const TABS = ['My Houses', 'Search']; let tab = 1, looked = '', picked = null, asked = false;
  const rows = () => list.lots.filter((l) => tab === 1 || nameOf(l.id).toLowerCase().includes(looked.toLowerCase())).map((l) => {
    const h = houseOf(l.id), { things } = h, name = nameOf(l.id), d = new Date(h.visited ?? 0);
    return { 'House Name': name, Name: name, HouseName: name, 'Owner Name': NAME, OwnerName: NAME, 'Instance Guid': l.id, HouseGuid: l.id, Guid: l.id, 'Icon Id': l.icon, IsLocked: +!!h.locked, HasRating: 0, Votes: 0, NumVotes: 0,
      FixtureCount: things.length, FurnitureScore: things.length, LastVisited: `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}` }; });
  const from = table({ 'BaseClient.Housing.MyHouseList': rows });
  openWindow('houses', { file: 'Communicator.swf', w: 800, h: 600, size: 'own', dim: true, until: '_root.loadSwf', on(kind, a, b, c, m) {
    if (kind === 'event' && /^(hide|OnCloseButtonClick(ed)?)$/.test(a)) setTimeout(() => closeWindow('houses'));
    if (kind !== 'lua') return from(kind, a, b, c);
    const update = () => setTimeout(() => { if (!m.closed) m.call('houseListUpdated'); });
    switch (a.split(':')[1]) {
      case 'GetTabCount': return TABS.length;
      case 'GetTabName': return TABS[Number(b) - 1] ?? '';
      case 'GetTabDataSourceName': return 'BaseClient.Housing.MyHouseList';
      case 'GetIsShowingPlayerHouseList': return 0;
      case 'SelectTab': tab = Number(b) || 1; asked = true; update(); return null;
      case 'Search': looked = String(b ?? ''); return null;
      case 'SetSelectedHouseGuid': picked = b; return null;
      case 'UpdateCurrentHouseInstanceGuid': setTimeout(() => { if (!m.closed) m.call('setCurrentHouseInstanceGuid', here?.id ?? ''); }); return null;
      case 'EnterSelectedHouse': if (list.lots.some((l) => l.id === picked) && picked !== here?.id) setTimeout(() => { closeWindow('houses'); go(PREFIX + picked); }); return null;
      case 'hide': setTimeout(() => closeWindow('houses')); return null;
      default: return null;
    }
  }, async ready(m) { m.call('setTitle', label('32455').toUpperCase()); m.call('loadSwf', 'HouseSelect.swf'); if (await m.until('_root.houseListUpdated') && !asked) m.call('houseListUpdated'); } });
}

// ---- the sky of a lot ---- as in Starfighter (src/sf/game.js): dome, picture around the horizon, clouds; always around the eye, and not marked as see-through, which would draw them over the scenery
const sheet = (f) => { const t = /tga$/i.test(f) ? new TGALoader().load('/packs/tga/' + f) : loadDDS(f); t.colorSpace = THREE.SRGBColorSpace; return t; };
export function lotSky(light, clouds) {
  const group = new THREE.Group(); group.name = 'LotSky';
  const add = (geometry, opt, order) => { const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, depthWrite: false, depthTest: false, side: THREE.BackSide, ...opt })); m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  const ball = new THREE.SphereGeometry(40, 32, 16), haze = new THREE.Color().setRGB(...light.fog.color.map((v) => v / 255), THREE.SRGBColorSpace);
  if (light.dome && !/tga$/i.test(light.dome)) { const uv = ball.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
  add(ball, light.dome && !/^Default_Dome/i.test(light.dome) ? { map: sheet(light.dome) } : { color: haze }, -30);        // the default dome is only shades of grey, which the haze colours
  if (light.horizon.file && light.horizon.file !== 'Ring_Black.dds') {        // that one is wholly see-through
    const { top, bottom } = light.horizon, tall = Math.max(top - bottom, 1), ring = new THREE.CylinderGeometry(50, 50, tall, 48, 1, true), uv = ring.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    add(ring, { map: sheet(light.horizon.file), blending: THREE.CustomBlending }, -25).position.y = (top + bottom) / 2;
  }
  // some have their whole sky as a mesh: a ball behind everything, then rings that are partly see-through, then suns
  clouds?.traverse((o) => { if (!o.isMesh) return; const { dds, def } = o.material.userData, sun = /sun/i.test(dds ?? ''), ball = def === '36e03078' && !sun;
    o.material = new THREE.MeshBasicMaterial({ map: dds && loadDDS(dds), toneMapped: false, fog: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: sun ? THREE.AdditiveBlending : ball ? THREE.NormalBlending : THREE.CustomBlending });
    o.renderOrder = ball ? -22 : sun ? -21 : -20; o.frustumCulled = false; });
  if (clouds) group.add(clouds);
  return group;
}

// ---- pieces of scenery that stand there many times ---- one draw for each kind, in squares so that what is behind is not drawn
const SQUARE = 96;
export function crowd(model, places, holder, indoor = true) {
  model.updateMatrixWorld(true); const squares = new Map(), pose = new THREE.Matrix4(), m4 = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler();
  for (const p of places) { const k = `${Math.floor(p.position[0] / SQUARE)} ${Math.floor(p.position[2] / SQUARE)}`; (squares.get(k) ?? squares.set(k, []).get(k)).push(p); }
  const look = model.clone(); look.name = places[0].name; look.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); applyTextures(look, { indoor });
  look.updateMatrixWorld(true);
  look.traverse((o) => { if (!o.isMesh) return; for (const some of squares.values()) {
    const inst = new THREE.InstancedMesh(o.geometry, o.material, some.length); inst.name = look.name; inst.castShadow = o.castShadow; inst.receiveShadow = o.receiveShadow;
    some.forEach((p, i) => inst.setMatrixAt(i, m4.multiplyMatrices(pose.compose(new THREE.Vector3(...p.position), turn.setFromEuler(e.set(...p.rotation, 'YXZ')), new THREE.Vector3().setScalar(p.scale)), o.matrixWorld)));
    inst.computeBoundingSphere(); holder.add(inst);
  } });
}

// ---- on a lot ----
const REACH = 80, ROOM = 24;
export const boundsOf = ({ area }, spawn) => [Math.min(area[0], spawn[0]) - ROOM, Math.min(area[1], spawn[2]) - ROOM, Math.max(area[2], spawn[0]) + ROOM, Math.max(area[3], spawn[2]) + ROOM];
const hooks = { load: null, ask: null, howTo: null, settings: null, camera: null, player: null, dom: null, menus: () => {} };
export function houseHooks(h) { Object.assign(hooks, h); go = h.go; say = h.ask; }

const shapes = new Map();                                 // models of furniture, kept from house to house
const modelOf = (file) => { if (!shapes.has(file)) shapes.set(file, hooks.load('./assets/glb/housing/' + encodeURIComponent(file)).catch((e) => { console.warn('no furniture', file, e); shapes.delete(file); return null; })); return shapes.get(file); };

// Called when a lot has been built. Its furniture stands in `group`.
export async function enterHouse(id, manifest, octree, world) {
  await Promise.all([readHousing(), readStock()]);
  const house = houseOf(id), group = new THREE.Group(); group.name = 'Furniture'; world.add(group); octree.extra = new Set();
  here = { id, house, octree, group, lot: manifest.lot, bounds: boundsOf(manifest.lot, manifest.spawn.position), pieces: [], edit: false, chosen: null, held: null, gone: false, owner: null, panel: null, menu: null, note: null };
  const mine = here; house.visited = Date.now(); save();
  await Promise.all([...new Set(house.things.map((t) => list.items[t.item]?.glb).filter(Boolean))].map(modelOf));
  for (const t of house.things) { const x = await stand(t); if (x) await solid(x); }
  return mine;
}
export function leaveHouse() {
  const h = here; if (!h) return; here = null; h.gone = true; h.held?.stop();
  for (const x of [h.owner, h.panel, h.menu]) { x?.movie?.remove(); x?.box.remove(); } h.note?.remove(); document.getElementById('hud').classList.remove('editing');
  for (const p of h.pieces) p.root.traverse((o) => { if (o.isMesh) o.material.dispose(); });
  h.group.removeFromParent();                             // the models themselves are kept
}

async function stand(t) {
  const h = here, def = list.items[t.item]; if (!def) return null;
  const model = await modelOf(def.glb); if (!model || h.gone) return null;
  const root = model.clone(); root.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); }); root.name = 'Fixture'; applyTextures(root, { indoor: true });
  root.position.fromArray(t.p); root.quaternion.fromArray(t.q); root.scale.setScalar(t.s); h.group.add(root); root.updateMatrixWorld(true);
  for (const e of def.effects ?? []) if (e.file !== 'xyz_tester.xml') furnish(h.group.parent, root, e).catch((err) => console.warn('effect', e.file, err));          // xyz_tester: the makers' red, green and blue axes for trying things out, left on two pieces
  const piece = { t, def, root, tree: null, turn: 0 }; h.pieces.push(piece); return piece;
}
// What one walks against and what the pointer meets. Made anew whenever a piece has been moved.
async function solid(piece) {
  const h = here, turn = ++piece.turn, g = new THREE.Group(); h.octree.extra.delete(piece.tree); piece.tree = null; piece.root.updateMatrixWorld(true);
  piece.root.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry); m.applyMatrix4(o.matrixWorld); g.add(m); } });
  const tree = await buildOctree(g); if (turn !== piece.turn || h.gone || !h.pieces.includes(piece)) return;
  tree.piece = piece; piece.tree = tree; h.octree.extra.add(tree);
}
function drop(piece) { here.octree.extra.delete(piece.tree); piece.turn++; piece.tree = null; piece.root.removeFromParent(); piece.root.traverse((o) => { if (o.isMesh) o.material.dispose(); }); here.pieces.splice(here.pieces.indexOf(piece), 1); }

// Nobody walks out of the lot.
export function keepIn(player) {
  if (!here) return; const [x0, z0, x1, z1] = here.bounds, c = player.capsule, dx = Math.min(Math.max(c.start.x, x0), x1) - c.start.x, dz = Math.min(Math.max(c.start.z, z0), z1) - c.start.z;
  if (dx || dz) { c.translate(new THREE.Vector3(dx, 0, dz)); if (dx) player.vel.x = 0; if (dz) player.vel.z = 0; }
}

// ---- its panels ----
async function panel(id, file, on, first, things) {
  const box = document.createElement('div'); box.className = 'win'; box.id = id; box.style.visibility = 'hidden'; document.getElementById('hud').append(box);
  const p = { box, movie: null }, h = here; p.movie = await runMovie(box, file, { scaled: false, on, things });
  if (h.gone) { p.movie.remove(); box.remove(); return p; }
  await p.movie.until(first); box.style.visibility = ''; return p;
}
const instance = { 'BaseClient.Housing.Instance': () => [{ 'Is Locked': +!!here?.house.locked }],
  'BaseClient.Housing.InstanceInfo': () => (here ? [{ 'House Name': nameOf(here.id), HasRating: 0, 'Instance Guid': here.id, 'Icon Id': here.lot.icon }] : []) };
export async function ownerPanel() {
  if (!here || here.owner) return; const h = here, from = table(instance);
  h.owner = await panel('houseOwner', 'HouseOwnerWindow.swf', (kind, a, b, c, m) => {
    if (kind === 'event' && a === 'OnHouseSettingsButtonClicked') setTimeout(() => hooks.settings());
    if (kind !== 'lua') return from(kind, a, b, c);
    const later = (f) => { setTimeout(() => { if (!h.gone && !anyOpen()) f(); }); return null; };
    switch (a.split(':')[1]) {
      case 'isHouseEditable': return 1;
      case 'handleEditModeClicked': return later(startEdit);
      case 'handleHouseNameButton': return later(renameHouse);
      case 'exitHousing': return later(() => go('Veranda'));
      case 'showHouseInstructions': return later(() => hooks.howTo('HowtoHousing', true));
      case 'lockHouse': case 'unlockHouse': h.house.locked = a.endsWith(':lockHouse'); save(); setTimeout(() => m.news('BaseClient.Housing.Instance')); return null;
      case 'publishHouse': return later(() => say(NO_VISITORS));
      default: return null;                               // the button for companions only turns itself: none are here
    }
  }, '_root', false);
  if (!h.gone) { await h.owner.movie.tell('BaseClient.Housing.InstanceInfo'); h.owner.box.classList.toggle('away', h.edit); }
}
const pickUpAll = () => { const h = here; if (h?.pieces.length) hooks.askFirst(label('ui_pickup_all_furniture_confirmation'), () => { if (here !== h) return; h.held?.stop(); choose(null); for (const p of [...h.pieces]) drop(p); h.house.things = []; save(); h.refresh?.(); }); };
const NO_VISITORS = 'Published houses were shown to other players by the game servers, which have closed.';
// The House page of the options window.
export const houseState = () => here && here.house;
export function houseOption(what, value) {
  const h = here; if (!h) return false;
  if (what === 'SetHouseLocked') { h.house.locked = Number(value) === 1; save(); h.owner?.movie?.news('BaseClient.Housing.Instance'); }
  else if (what === 'SetHousePublished') say(NO_VISITORS);
  else if (what === 'PickupAllFixtures') pickUpAll();
  else if (what === 'RenameHouse') renameHouse();
  else return false;
  return true;
}
function renameHouse() {
  if (!here) return; const h = here, from = table({ ...instance, 'BaseClient.HouseCustomNameList': () => words });
  openWindow('housename', { file: 'HouseNameEditWindow.swf', w: 501, h: 300, at: 'high', kind: 'dialog', modal: true, on(kind, a, b, c, m, more) {
    if (kind === 'event' && a === 'hide') setTimeout(() => closeWindow('housename'));
    if (kind !== 'lua') return from(kind, a, b, c);
    if (a === 'HouseNameEditWindow:hide') setTimeout(() => closeWindow('housename'));
    if (a === 'HouseNameEditWindow:setHouseName') { h.house.name = [b, c, more?.[0]].map(Number); save(); setTimeout(() => h.owner?.movie?.news('BaseClient.Housing.InstanceInfo')); }
    return null;
  } });
}

// ---- edit mode: HouseEditWindow.swf ----
const ENDLESS = 9999;                                     // what the window is told he has of each piece; placing one takes nothing away
const ROOT = { categories: 65, sets: 30 }, MODES = { item_categories: 'categories', item_groups: 'sets' };        // the window looks for these two numbers
async function startEdit() {
  const h = here; if (!h || h.edit) return; h.edit = true;
  document.getElementById('hud').classList.add('editing'); h.owner?.box.classList.add('away'); hooks.menus(); note(label('ui_house_enter_edit_mode_message'), 4000);
  const ids = Object.keys(list.items).map(Number), index = new Map(ids.map((id, i) => [id, i]));
  let mode = 'item_categories', mineOnly = true, many = false, chosen = new Set([1000]), shown = [], base = null;
  const group = (id) => (id >= 2000 ? list.sets[id - 2000][1] : ids.filter((i) => list.items[i].at === id - 1000));
  const pick = () => { shown = [...new Set([...chosen].flatMap(group))].filter((id) => !mineOnly || isOwned(id)); };
  const update = () => setTimeout(() => { if (h.panel?.movie && !h.panel.movie.closed) { pick(); h.panel.movie.call('handleEditModeItemsUpdate'); } });
  h.refresh = () => { base = null; pick(); const m = h.panel?.movie; if (!m || m.closed) return; m.news('BaseClient.AllItemDefinitions'); m.news('BaseClient.PlayerInfo'); m.call('handleEditModeItemsUpdate'); };
  const node = (ID, parent, type, Name, icon) => ({ ID, 'Parent Row': parent, 'Node Type': type, Name, Description: '', 'Icon ID': icon, 'Total Count': 1, 'Owned Count': 1, 'Members Only': 0, 'On Sale': 0, New: 0 });
  const tree = [node(ROOT.categories, -1, 1, 'Furniture', 674), node(ROOT.sets, -1, 1, 'Furniture', 674), ...list.categories.map(([n, icon], i) => node(1000 + i, 0, 1, n, icon)), ...list.sets.map(([n, l], i) => node(2000 + i, 1, 2, n, l[0]))];
  const row = (id) => { const n = isOwned(id) ? ENDLESS : 0; return { StackCount: n, ConsumedCount: 0, QuantityInInventory: n, CanBuy: 0, MaxStackSize: ENDLESS }; };
  const definitions = () => (base ??= itemRows(ids).map((r, i) => ({ ...r, ...row(ids[i]), Description: '' })));
  const from = table({ ...instance, 'Inventory.Navigation': () => tree, 'BaseClient.AllItemDefinitions': definitions, 'BaseClient.InventoryItemsData': () => things, 'BaseClient.PlayerInfo': () => [{ Name: NAME, Guid: '1', NumCoins: credits(), Wallet: 0, IsMember: 1 }],
    'BaseClient.Housing.Instance.SelectedFixture': fixtureRow }), things = ids.map((id) => ({ 'Item ID': id, 'Item Guid': id }));
  pick();
  h.panel = await panel('houseEdit', 'HouseEditWindow.swf', (kind, a, b, c) => {
    if (a === (kind === 'event' ? 'BuyItem' : 'CommerceHandler:BuyItem')) setTimeout(() => { windowSound('REFUSED'); say(itemRows([Number(b)])[0].Description); });       // only trophies are not his from the start
    if (kind !== 'lua') return from(kind, a, b, c);
    switch (a) {
      case 'HouseEditMode:GetMode': return mode;
      case 'HouseEditMode:SetMode': if (MODES[b]) { mode = b; many = false; chosen = new Set([b === 'item_groups' ? 2000 : 1000]); update(); } return null;
      case 'HouseEditMode:GetSelectedFilterOption': return mineOnly ? 'ShowMyItems' : 'ShowAllItems';
      case 'HouseEditMode:SetSelectedFilterOption': mineOnly = b === 'ShowMyItems'; update(); return null;
      case 'HouseEditMode:GetItemCount': return shown.length;
      case 'HouseEditMode:GetItemData': return shown[Number(b) - 1] ?? null;
      case 'HouseEditMode:SetIsMultipleSelection': many = b === true || b === 'true' || Number(b) === 1; if (many) chosen = new Set(); return null;
      case 'HouseEditMode:SelectItemGroups': chosen = new Set(String(b).split(',').map(Number).filter((n) => n >= 1000)); return null;
      case 'HouseEditMode:handleItemGroupItemsUpdate': case 'HouseEditMode:handleFilterItemDefinitionsUpdate': update(); return null;
      case 'InventoryScreen.FilterCategory': case 'InventoryScreen.SelectItemGroup': if (Number(b) >= 1000) { if (!many) chosen = new Set(); chosen.add(Number(b)); pick(); } return null;
      case 'InventoryScreen.GetItemDefinitionIndex': return index.get(Number(b)) ?? -1;
      case 'HouseEditWindow:placeFixture': setTimeout(() => { if (here === h && isOwned(Number(b))) placeNew(Number(b)); }); return null;
      case 'HouseEditWindow:setEditMode': if (Number(b) === 0) setTimeout(stopEdit); return null;
      case 'HouseHandler:PickupAllFixtures': setTimeout(pickUpAll); return null;
      default: return null;
    }
  }, '_root.handleEditModeItemsUpdate', true);
  if (h.gone || !h.edit) { h.panel?.movie?.remove(); h.panel?.box.remove(); h.panel = null; return; }
  await h.panel.movie.tell('Inventory.Navigation'); h.refresh?.();
}
function stopEdit() {
  const h = here; if (!h?.edit) return; h.held?.stop(); choose(null); h.edit = false; h.refresh = null; h.panel?.movie?.remove(); h.panel?.box.remove(); h.panel = null; h.menu?.movie?.remove(); h.menu?.box.remove(); h.menu = null; h.note?.remove();
  document.getElementById('hud').classList.remove('editing'); h.owner?.box.classList.remove('away');
}
export const editing = () => !!here?.edit;
// Free camera, a choice on the House page: while furnishing, the keys move the view instead of the player. [least, most]: how far it may go
export const flying = () => (editing() && settings.freeCamera ? [new THREE.Vector3(here.bounds[0], here.lot.level - 5, here.bounds[1]), new THREE.Vector3(here.bounds[2], here.lot.level + ABOVE, here.bounds[3])] : null);
function note(text, ms) {                                 // yellow, in the middle over the panel, as filmed
  const h = here; h.note?.remove(); if (!text) return; const n = h.note = document.createElement('div'); n.id = 'houseNote'; n.textContent = text; document.getElementById('hud').append(n); if (ms) setTimeout(() => n.remove(), ms);
}

// ---- the menu of one piece: HousePlacementContextWindow.swf ----
const fixtureRow = () => [{ 'Fixture Guid': here?.chosen ? String(here.pieces.indexOf(here.chosen) + 1) : '-1', 'Fixture is Scalable': 1 }];
const MENU = [434, 380];
async function choose(piece, x = innerWidth / 2, y = innerHeight / 2) {
  const h = here; if (!h) return; mark(h.chosen, false); h.chosen = piece; mark(piece, true);
  if (!piece) { h.menu?.box.classList.add('away'); return; }
  h.menu ??= { box: null, movie: null, ready: panel('houseMenu', 'HousePlacementContextWindow.swf', (kind, a, b, c) => {
    if (kind !== 'lua') return table({ 'BaseClient.Housing.Instance.SelectedFixture': fixtureRow })(kind, a, b, c);
    const f = ACTIONS[a.split(':')[1]]; if (f && here?.chosen) setTimeout(() => { if (here?.chosen) f(here.chosen); });
    return null;
  }, '_root.setMousePosition') };
  if (h.menu.ready) { const p = await h.menu.ready; if (h.gone || !h.edit) { p.movie.remove(); p.box.remove(); return; } h.menu = p; }
  if (h.chosen !== piece) return;
  Object.assign(h.menu.box.style, { left: Math.round(Math.max(0, Math.min(innerWidth - MENU[0], x - MENU[0] / 2))) + 'px', top: Math.round(Math.max(0, Math.min(innerHeight - MENU[1], y - MENU[1] / 2))) + 'px' });
  h.menu.box.classList.remove('away'); h.menu.movie.news('BaseClient.Housing.Instance.SelectedFixture');
}
const GLOW = new THREE.Color(0x3aa0ff);
function mark(piece, on) { if (!piece) return; piece.box?.removeFromParent(); piece.box = null; if (on) { const b = piece.box = new THREE.BoxHelper(piece.root, GLOW); b.material.toneMapped = false; b.material.fog = false; b.frustumCulled = false; here.group.add(b); } }
const settle = (piece) => { const { root, t } = piece; t.p = root.position.toArray().map((v) => +v.toFixed(3)); t.q = root.quaternion.toArray().map((v) => +v.toFixed(5)); t.s = +root.scale.x.toFixed(3); save(); solid(piece); piece.box?.setFromObject(root); };
const spin = (axis, by, own) => (piece) => { const q = new THREE.Quaternion().setFromAxisAngle(axis, by); if (own) piece.root.quaternion.multiply(q); else piece.root.quaternion.premultiply(q); piece.root.quaternion.normalize(); settle(piece); };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const ACTIONS = {
  MoveFixture: (p) => hold(p, 'move'), MoveFixtureVertically: (p) => hold(p, 'lift'), ScaleFixture: (p) => hold(p, 'scale'),
  PickupFixture: (p) => { choose(null); drop(p); here.house.things.splice(here.house.things.indexOf(p.t), 1); save(); here.refresh?.(); },
  RotateFixtureClockwise: spin(Y, -STEP), RotateFixtureCounterClockwise: spin(Y, STEP), RotateFixturePositiveRoll: spin(Z, STEP, true), RotateFixtureNegativeRoll: spin(Z, -STEP, true),
  RotateFixtureNegativePitch: spin(X, -STEP, true), RotateFixturePositivePitch: spin(X, STEP, true), HouseEditContextMenuClosed: () => {},
};

// ---- placing and moving ---- the piece follows the pointer over ground, floors and other pieces; a click leaves it there, Escape takes it back
const at = { x: innerWidth / 2, y: innerHeight / 2, ctrl: false }, ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), corner = new THREE.Vector3();
addEventListener('pointermove', (e) => { at.x = e.clientX; at.y = e.clientY; at.ctrl = e.ctrlKey; }, { capture: true });
const aim = () => { ray.setFromCamera(v2.set(at.x / innerWidth * 2 - 1, 1 - at.y / innerHeight * 2), hooks.camera); return ray.ray; };
// how far its lowest corner lies under its own middle, as it is turned
function under({ def: { box }, root }) { let low = Infinity; for (let i = 0; i < 8; i++) low = Math.min(low, corner.set(box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]).applyQuaternion(root.quaternion).y); return low * root.scale.x; }
const inside = ({ x, y, z }) => { const [x0, z0, x1, z1] = here.lot.area; return x >= x0 && x <= x1 && z >= z0 && z <= z1 && y >= here.lot.level - 5 && y <= here.lot.level + ABOVE; };
async function placeNew(item) {
  const h = here; if (h.held) return; choose(null); if (h.house.things.length >= MOST_PIECES) return say(`There are ${MOST_PIECES} pieces in this house: it is full.`);
  const { yaw } = hooks.player, piece = await stand({ item, p: [0, -1e4, 0], q: new THREE.Quaternion().setFromAxisAngle(Y, Math.round(yaw / STEP) * STEP).toArray(), s: 1 });
  if (piece && here === h && h.edit && !h.held) hold(piece, 'move', true); else if (piece && here === h) drop(piece);
}
function hold(piece, how, fresh = false) {
  const h = here, { root } = piece; choose(null); h.held?.stop();
  const was = { p: root.position.clone(), s: root.scale.x, y: at.y }; h.octree.extra.delete(piece.tree); piece.turn++; piece.tree = null;
  h.panel?.movie?.call(fresh ? 'handlePlacingFixture' : 'handleMovingFixture', 1); h.panel?.box.classList.add('away'); note('');
  const end = () => { h.held = null; root.visible = true; h.panel?.box.classList.remove('away'); h.panel?.movie?.call(fresh ? 'handlePlacingFixture' : 'handleMovingFixture', 0); h.refresh?.(); };
  h.held = { piece, how, ok: false,
    update() {
      if (how === 'move') {
        const r = aim(), hit = h.octree.rayIntersect(r); this.ok = !!hit && hit.distance < REACH; root.visible = this.ok;
        if (this.ok) { root.position.copy(hit.position); if (settings.snap) { const g = settings.grid / 100; root.position.x = Math.round(root.position.x / g) * g; root.position.z = Math.round(root.position.z / g) * g; } root.position.y -= under(piece); this.ok = inside(root.position); }
      } else if (how === 'lift') {
        const r = aim(), far = Math.hypot(was.p.x - r.origin.x, was.p.z - r.origin.z), flat = Math.hypot(r.direction.x, r.direction.z) || 1e-3, from = this.from ??= r.origin.y + r.direction.y / flat * far;
        root.position.y = Math.min(h.lot.level + ABOVE, Math.max(h.lot.level - 5, was.p.y + r.origin.y + r.direction.y / flat * far - from)); this.ok = inside(root.position);
      } else { root.scale.setScalar(Math.min(LARGEST, Math.max(SMALLEST, was.s * 2 ** ((was.y - at.y) / 200)))); this.ok = true; }
      root.updateMatrixWorld(true);
    },
    put(again) {
      this.update(); if (!this.ok) { windowSound('REFUSED'); note(label('CantPlaceFixtureHere'), 2000); return; }
      if (fresh) h.house.things.push(piece.t);
      settle(piece); end();
      if (fresh && again) placeNew(piece.t.item);         // the game's help page: hold Ctrl while clicking to place more
    },
    stop() { if (fresh) drop(piece); else { root.position.copy(was.p); root.scale.setScalar(was.s); root.updateMatrixWorld(true); solid(piece); } end(); } };
}
export function updateHouse() { here?.held?.update(); }
// A click into the world. True if it was for the furniture.
export function clickHouse(e) {
  const h = here; if (!h?.edit) return false; at.x = e.clientX; at.y = e.clientY;
  if (h.held) { h.held.put(e.ctrlKey); return true; }
  const hit = h.octree.rayIntersect(aim()); let piece = null;
  if (hit) for (const t of h.octree.extra) { const d = t.rayIntersect(ray.ray); if (d && d.distance <= hit.distance + 1e-3) { piece = t.piece; break; } }
  if (piece) { choose(piece, e.clientX, e.clientY); return true; }
  const open = !!h.chosen; choose(null); return open;
}
addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || e.defaultPrevented || !here?.edit || anyOpen() || typing()) return;
  if (here.held) here.held.stop(); else if (here.chosen) choose(null); else stopEdit();
});
