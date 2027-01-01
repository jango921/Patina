// The Veranda's shops: the game's own store window (CWAStore.swf), told what is on its shelves.
// Its stock list came from the server. Icons are the originals; names and prices are the original ones where the open server project Oxide
// has them (tools/build-oxide.mjs), else a name comes from the icon's file and the price is ours, like the daily deals. What you buy is remembered in this browser.
import { saves } from './saves.js';
import { NAME } from './me.js';
import { closeWindow, isOpen, openWindow } from './windows.js';
import { label, setText } from './text.js';
import { windowSound } from './audio.js';
import { canEquip, equip, isEquipped, itemOf, loadChoices, mannequin, setSaber, SLOT } from './looks.js';
import { showcase } from './portrait.js';
import { CLASSES, rankOfGear } from './ranks.js';

const COINS = 1, SETS = 0, SINGLE_ITEMS = 1, START = 10000;
let movie = null, opening = 0, stock = null, stockSets = {}, setPictures = {}, view = null, tell = () => {};

const saved = () => { try { return { credits: START, owned: [], ...JSON.parse(saves.cwaStore || '{}') }; } catch { return { credits: START, owned: [] }; } };
let mine = saved();
export const credits = () => mine.credits;

// The deal board: twelve items at 40% off, different every day.
function deals(all) {
  let n = Math.floor(Date.now() / 864e5) * 2654435761 >>> 0;
  const out = [], from = Object.values(all).flatMap((c) => Object.values(c).flat()).filter((x) => !isPrize(x[0]));
  while (out.length < 12) { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; const x = from[n % from.length]; if (!out.includes(x)) out.push(x); }
  return { "Today's Deals": out.map(([id, name, price]) => [id, name, Math.round(price * 0.6 / 5) * 5, price]) };
}

const item = (id) => view?.items.get(Number(id));
// The two views of the window, "Item Sets" and single items, each with its own shelves and place. A set: [number, name, the things in it] (tools/build-sets.mjs).
const shelves = () => (view.mode === SETS ? view.sets : view.categories);
const list = () => shelves()[view.nav]?.[1] ?? [];
const chosenSet = () => view.allSets.find((x) => x[0] === view.set);
const isOffhand = (id, set) => { const hilts = set.filter((x) => itemOf(x)?.slot === SLOT.hilt && !itemOf(x).weapon); return hilts.indexOf(id) === 1; };      // the second of two lightsabers
const inSet = (id) => (view.allSets.find((x) => x[0] === Number(id))?.[2] ?? []);
// Won, not sold: the trophy boxes of the tournaments (names and words: cwa.fandom.com). The shop shows them all the same.
const PRIZES = Object.fromEntries([[2354, 'Attack Cruiser'], [2355, 'Republic Defender'], [2356, 'Starfighter']].map(([id, game]) => [id, { name: `${game} Trophy Box`, text: `Win a${/^A/.test(game) ? 'n' : ''} ${game} Trophy Box from a${/^A/.test(game) ? 'n' : ''} ${game} tournament!` }]));
// The gear of the battle classes comes with their ranks (classes.js).
for (const c of CLASSES) c.gear.forEach((id, i) => { PRIZES[id] = { get text() { return `Reach the rank ${label(c.ranks[rankOfGear(i) - 1])} in the ${label(c.name)} battle class to receive this.`; } }; });
export const isPrize = (id) => id in PRIZES;
// Hands over something won. once: only if the player has none.
export function give(id, once = false) { mine = saved(); if (once && owns(id)) return; mine.owned.push(id); save(); }
// Furniture can be bought as often as you like: every piece you place is one of them.
let furniture = new Set();
export const ownedCount = (id) => { let n = 0; for (const x of mine.owned) if (x === id) n++; return n; };
export function buyFurniture(id) {
  const x = everything().get(id)?.x; mine = saved(); if (!x || isPrize(id) || x[2] > mine.credits) return false;
  mine.credits -= x[2]; mine.owned.push(id); save(); onCredits(mine.credits); return true;
}
const owns = (id) => mine.owned.includes(id) || !!itemOf(id)?.free;   // some things everybody has
function row(x, shelf = view?.categories[view.at[SINGLE_ITEMS]]?.[0] ?? '') {
  if (!x) return {};
  const [id, , price] = x, prize = PRIZES[id], name = prize?.name ?? x[1];
  return { 'Item Definition Id': id, 'Icon ID': id, Name: name, Description: prize && !owns(id) ? prize.text : furniture.has(id) && owns(id) ? `You own ${ownedCount(id)}.` : owns(id) ? 'You own this.' : '', 'Category Name': shelf, 'Members Only': 0, 'Tint Value': -1, 'Tint Id': 0,
    'Data Is Ready': 1, InGamePurchaseType: 'CoinStore', PurchasePrice: price, MemberPurchasePrice: price, QuantityInInventory: furniture.has(id) ? ownedCount(id) : owns(id) ? 1 : 0, NoSale: 0, CanPreview: 0, WishListState: +wishes().includes(id),
    MarketStoreId: 0, IsEquipped: +isEquipped(id), Slot: itemOf(id)?.slot ?? 0, 'Equippable State': +canEquip(id), MaxStackSize: 1, StackCount: owns(id) ? 1 : 0, ConsumedCount: 0, CanBuy: prize || (owns(id) && !furniture.has(id)) ? 0 : 1, PurchaseQuantity: 1, 'Is Tintable': 0 };
}
// The wish list, which the profile shows. Items are added and taken off with the star beside them, here and there.
let wished = null;
export const wishes = () => { if (!wished) { try { wished = JSON.parse(saves.cwaWishList || '[]').map(Number); } catch { wished = []; } } return wished; };
export function toggleWish(id, on) { wished = null; const rest = wishes().filter((x) => x !== id); wished = on ? [...rest, id] : rest; saves.cwaWishList = JSON.stringify(wished); }
addEventListener('storage', () => { wished = null; });
const everything = () => { stockAll ??= new Map(Object.entries(stock ?? {}).flatMap(([shop, shelves]) => Object.entries(shelves).flatMap(([shelf, l]) => l.map((x) => [x[0], { x, shop, shelf }])))); return stockAll; };
let stockAll = null;
export const itemRows = (ids) => ids.map((id) => { const at = everything().get(id), x = itemOf(id); return at ? row(at.x, at.shelf) : { ...row([id, x?.name ?? '', x?.price ?? 0], ''), 'Icon ID': x?.icon ?? id }; });
export async function shelfOf(id) { await readStock(); const at = everything().get(id); return at && [at.shop, at.shelf]; }
export const readStock = async () => {
  stock ??= await (await fetch('./assets/ui/store.json')).json();
  if (!Object.keys(stockSets).length) ({ shops: stockSets, pictures: setPictures } = await (await fetch('./assets/ui/sets.json')).json());
  if (!furniture.size) furniture = new Set(Object.keys((await (await fetch('./assets/housing/items.json')).json()).items).map(Number));
};
const has = (set) => set[2].filter(owns).length;
// How the window wants its sets: a line in the list on the right, and the set itself. Their things it finds by number among all items.
const setLine = (s) => ({ ID: s[0], 'Parent Row': -1, 'Node Type': 2, Name: s[1], Description: '', 'Icon ID': s[0], 'Total Count': s[2].length, 'Owned Count': has(s), 'Members Only': 0, 'Currency Type': COINS, 'On Sale': 0, New: 0 });
const setRow = (s, i) => ({ Id: s[0], Name: s[1], Description: '', SortOrder: i, Items: s[2].map((id) => `##${id}`).join(''), IconId: s[0], CategoryId: 0, PageId: 0, NumberOfItemsPlayerHas: has(s), IsNew: 0 });
const SET_TABLES = { 'Inventory.Navigation': [() => view.allSets, setLine], 'BaseClient.ItemGroups': [() => view.allSets, setRow], 'BaseClient.ItemGroup.Items': [() => chosenSet()?.[2] ?? [], (id) => ({ ItemId: id })] };
const TABLES = {
  'BaseClient.AllItemDefinitions': () => view.rows, 'BaseClient.ItemDefinitionSelect': () => [item(view.selected)],
};
const storeRows = (name) => (!view ? 0 : name === 'BaseClient.PlayerInfo' ? 1 : SET_TABLES[name] ? SET_TABLES[name][0]().length : TABLES[name]?.().length ?? 0);
const line = (rows, make, at) => { const x = rows()[at]; return x === undefined ? {} : make(x, Number(at)); };
const shelfNow = (x) => (x && view.mode === SETS ? everything().get(x[0])?.shelf : view.categories[view.at[SINGLE_ITEMS]]?.[0]) ?? '';
function storeData(name, at, column) {
  if (!view) return null;
  const x = name === 'BaseClient.PlayerInfo' ? { Name: NAME, NumCoins: mine.credits, Wallet: 0, IsMember: 1 } : SET_TABLES[name] ? line(...SET_TABLES[name], at) : TABLES[name] ? row(TABLES[name]()[at], shelfNow(TABLES[name]()[at])) : {};
  return x[column] === undefined ? null : String(x[column]);
}

// What the window asks its Lua side. Its numbers count from 1.
const LUA = {
  'CWAStore:GetCurrentStore': () => COINS, 'CWAStore:GetMode': () => view.mode, 'CWAStore:GetIsPreviewingSelectedItem': () => false,
  'CWAStore:GetNavigationCount': () => shelves().length, 'CWAStore:GetSelectedNavigationDataIndex': () => view.nav + 1,
  'CWAStore:GetResultsCount': () => list().length, 'CWAStore:GetResultsData': (i) => { const x = list()[i - 1]; return !x ? null : view.mode === SETS ? view.allSets.indexOf(x) : x[0]; },      // of a set, its line in Inventory.Navigation
  'CWAStore:GetSelectedResult': () => list().findIndex((x) => x[0] === (view.mode === SETS ? view.set : view.selected)) + 1, 'CWAStore:GetSelectedItemId': () => view.selected, 'CWAStore:GetSelectedItemGroupId': () => (view.mode === SETS ? view.set : 0),
  'CWAStore:SetSelectedNavigationDataIndex': (i) => later(() => { if (i - 1 !== view.nav && shelves()[i - 1]) choose(i - 1); }),
  'CWAStore:SetSelectedResult': (i) => later(() => { const x = list()[i - 1]; if (x && view.mode === SETS) { if (x[0] !== view.set) { view.set = x[0]; showSet(); } } else if (x && x[0] !== view.selected) { view.selected = x[0]; showItem(); } }),
  'CWAStore:SetCurrencyFilter': (s) => later(() => { if (Number(s) !== COINS) { call('handleStoreChange', COINS); } }),
  'CWAStore:SetMode': (m) => later(() => setMode(Number(m))),
  'CWAStore:SetSelectedItemGroupId': (id) => later(() => { const x = view.allSets.find((y) => y[0] === Number(id)); if (x && x[0] !== view.set) { view.set = x[0]; showSet(); } }),
  'CWAStore:SetSelectedItemId': (id) => { if (item(id)) view.selected = Number(id); return null; },
  'CWAStore:BuySelectedItemGroup': () => later(buySet), 'CWAStore:EquipSelectedItemGroup': () => later(() => wearSet(true)), 'CWAStore:UnequipSelectedItemGroup': () => later(() => wearSet(false)),
  'CWAStore:CanEquipSelectedItemGroup': () => { const l = inSet(view.set); return l.length > 0 && l.every((id) => owns(id) && canEquip(id)) && new Set(l.map((id) => (isOffhand(id, l) ? SLOT.hilt2 : itemOf(id).slot))).size === l.length; },
  'StoreWindow:PushItemGroupItemInfoPopUpContext': () => { stand?.hide(true); return null; }, 'StoreWindow:PopItemGroupItemInfoPopUpContext': () => { stand?.hide(false); return null; },      // a closer look at one thing covers it
  'CWAStore:IsSelectedItemGroupEquipped': () => { const l = inSet(view.set); return l.length > 0 && l.every(isEquipped); },
  'CWAStore:BuySelectedItem': () => later(buy), 'CWAStore:hide': () => later(() => closeWindow('store')),
  'InventoryScreen.GetItemDefinitionIndex': (id) => view.rows.indexOf(item(id)),
  'ItemUtils:GetItemPriceById': (id) => item(id)?.[2] ?? 0, 'ItemUtils:GetMemberItemPriceById': (id) => item(id)?.[3] ?? item(id)?.[2] ?? 0, 'ItemUtils:GetBaseItemPriceById': (id) => item(id)?.[3] ?? item(id)?.[2] ?? 0,
  'ItemUtils:CanEquipItem': (id) => owns(Number(id)) && canEquip(id), 'StoreWindow:GetEquipEnabled': () => true,
  'ItemUtils:EquipItemById': (id) => later(() => wear(id, true)), 'ItemUtils:UnEquipItemById': (id) => later(() => wear(id, false)), 'StoreWindow:GetIsSCGiftingEnabled': () => false,
  'ItemUtils:AddItemToWishlist': (id) => later(() => wish(id, true)), 'ItemUtils:RemoveItemFromWishlist': (id) => later(() => wish(id, false)), 'CommerceHandler:showWishlist': () => later(() => showWishes()),
  'MinigameHowtoHandler:showFromHud': (file) => later(() => showHelp(String(file).replace(/\.swf$/i, ''))),
  'CommerceHandler:showCoinPurchase': () => later(() => { mine.credits += 10000; save(); refresh(); }),
};
const later = (f, ms = 0) => { const turn = opening; setTimeout(() => { if (view && turn === opening) f(); }, ms); return null; };
const WINDOW = '_root.mcStoreWindow';
const setIn = (path, name, value) => movie?.set(WINDOW + path, name, value);
const callOn = (path, name, ...args) => movie?.callOn(path, name, ...args);
const call = (name, ...args) => callOn(WINDOW, name, ...args);
const save = () => { saves.cwaStore = JSON.stringify(mine); };
function showItem() { call('handleSelectedItemChange'); callOn(WINDOW + '.mcSelectedItemPanel', 'invalidate'); }
// The pictures before the shelves: the marketplace's own (ui_icon_mkpl_*, housing_category_*). Which belonged to which was told by the server; for gear and furniture their names say it.
const SHELF_ICONS = { Boots: 680, Headgear: 677, Outfits: 673, Gloves: 676, Weapons: 681, Pets: 1855, Astromechs: 678, Droids: 421, 'Droid Parts': 667, 'Double Hilts': 425, 'Single Hilts': 425, 'Other Hilts': 425,
  Furniture: 423, Temple: 1229, Decorations: 2176, 'Building Sets': 2174, 'Building Materials': 2174, Defenses: 2180, Turrets: 2180, Outdoors: 2179, 'Model Ships': 428, Starships: 428, Speeders: 683, "Today's Deals": 2371,
  'Clone Trooper Gear': 1155, 'Jedi Gear': 1156, 'Bounty Hunter Gear': 1157, 'Republic Gear': 1158, 'Planetary Forces Gear': 1159, 'Separatist Gear': 1160, 'Retired Gear': 1161, 'Costume Gear': 1162 }, SPECIES = 420;
function navigation() {
  call('clearNavigation');
  shelves().forEach(([label], i) => call('addNavigationItem', i, -1, label, SHELF_ICONS[label] ?? SPECIES, i === view.nav ? 1 : 0, 0, 0));
  call('handleNavigationUpdate');
  later(() => { setIn('.mcNavigation', '_scrollPosition', 0); callOn(WINDOW + '.mcNavigation', 'invalidateData'); callOn(WINDOW + '.mcNavigation', 'updateScrollBar'); }, 150);
}
// The set in 3D, worn by someone like the player; furniture as the set's picture.
const STAND = WINDOW + '.mcSelectedItemGroupPanel.mc3dRenderPlaceholder';
let stand = null, standing = 0;
function clearStand() { stand?.close(); stand = null; standing = 0; }
async function showStand() {
  const id = view.mode === SETS ? view.set : 0, mineToo = view, m = movie; if (id === standing) return;
  clearStand(); standing = id; if (!id) return;
  const who = await mannequin(chosenSet()[2], chosenSet()[3]).catch((e) => { console.warn('set not shown', e); return null; });
  if (view !== mineToo || standing !== id || m.closed) return who?.close();
  let image = null; if (!who) { image = new Image(); image.src = `./art/ui/sourceart/${setPictures[id]}`; }
  setIn('.mcSelectedItemGroupPanel.mc3dRenderPlaceholder', '_visible', false); stand = showcase(m, STAND, { who, image });
}
function showSet() { call('handleItemGroupsUpdate'); call('handleResultChanged'); showStand(); }
function setMode(m) {
  if (m !== SINGLE_ITEMS && !(m === SETS && view.sets.length)) m = view.mode;      // a shop without sets stays as it is
  if (m !== view.mode) { view.mode = m; view.nav = view.at[m]; if (m === SINGLE_ITEMS) view.selected = list()[0]?.[0] ?? 0; else view.set = list()[0][0]; }
  call('handleModeChange', m); navigation(); call('handleNavigationChange', view.nav + 1); call('handleResultsUpdate'); if (m === SETS) showSet(); else { clearStand(); showItem(); }
}
function choose(i) {
  view.nav = view.at[view.mode] = i;
  if (view.mode === SETS) { view.set = list()[0]?.[0] ?? 0; call('handleNavigationChange', i + 1); call('handleResultsUpdate'); return showSet(); }
  view.selected = list()[0]?.[0] ?? 0;
  call('handleNavigationChange', i + 1); call('handleResultsUpdate'); showItem();
}
function refresh() {
  call('handleModeChange', view.mode); call('handleResultsUpdate');
  if (view.mode === SETS) { for (const t of ['BaseClient.AllItemDefinitions', 'Inventory.Navigation', 'BaseClient.ItemGroups']) movie?.news(t); showSet(); } else showItem();
  call('handlePlayerInfoUpdate'); onCredits(mine.credits);
}
function buy() {
  const x = item(view.selected); if (!x) return;
  const once = owns(x[0]) && !furniture.has(x[0]);
  if (isPrize(x[0])) { windowSound('REFUSED'); return tell(PRIZES[x[0]].text, true); }
  if (once || x[2] > mine.credits) { windowSound('REFUSED'); return tell(once ? label(60273) : label(16821), true); }
  mine = saved(); mine.credits -= x[2]; mine.owned.push(x[0]); save(); refresh(); windowSound('UI_MENU_PURCHASE');
  tell(`Bought: ${x[1]}`);
}
// Everything in the set he does not have yet; of furniture always the whole set.
function buySet() {
  const set = chosenSet(); if (!set) return;
  const want = set[2].filter((id) => !isPrize(id) && (furniture.has(id) || !owns(id))), cost = want.reduce((n, id) => n + item(id)[2], 0);
  if (!want.length && set[2].some((id) => isPrize(id) && !owns(id))) { windowSound('REFUSED'); return tell(PRIZES[set[2].find((id) => isPrize(id) && !owns(id))].text, true); }
  if (!want.length || cost > mine.credits) { windowSound('REFUSED'); return tell(want.length ? label(16821) : label(60273), true); }
  mine = saved(); mine.credits -= cost; mine.owned.push(...want); save(); refresh(); windowSound('UI_MENU_PURCHASE');
  tell(`Bought: ${set[1]}`);
}
async function wearSet(on) {
  const mineToo = view, [, , ids, blades = {}] = chosenSet();      // its lightsabers with the blades they came with, and no other one left in his hand
  for (const id of ids) if (owns(id) && (isEquipped(id) !== on || (on && blades[id]))) await (on && isOffhand(id, ids) ? setSaber(SLOT.hilt2, id, true, blades[id]) : equip(id, on, blades[id]));
  if (view === mineToo) refresh();
}
function wish(id, on) { toggleWish(Number(id), on); movie?.news('BaseClient.AllItemDefinitions'); showItem(); }
async function wear(id, on) {
  if (!owns(Number(id))) return;
  const mineToo = view; await equip(id, on); if (view === mineToo) refresh();
}
let onCredits = () => {}, showWishes = () => {}, showHelp = () => {};
export function storeHooks({ notice, changed, wishList, help }) { showHelp = help; tell = notice; onCredits = changed; showWishes = wishList; }

function answer(kind, a, b, c) {
  if (!view) return null;
  if (kind === 'rows') return storeRows(a);
  if (kind === 'data') return storeData(a, b, c);
  if (kind === 'find') { if (SET_TABLES[a]) return SET_TABLES[a][0]().findIndex((x, i) => String(SET_TABLES[a][1](x, i)[b]) === String(c)); return a === 'BaseClient.AllItemDefinitions' && b === 'Item Definition Id' ? view.rows.indexOf(item(c)) : -1; }
  if (kind !== 'lua' || !(a in LUA)) return null;
  if (a === 'CWAStore:GetMode') view.asked = true;       // asked once the window has set itself up
  return LUA[a](b, c);
}

// shop: a name from store.json, 'Deals', or nothing for everything
export async function openStore(shop, first, picked) {
  if (isOpen('store')) return;
  await readStock(); await loadChoices();
  const goods = shop === 'Deals' ? deals(stock) : shop ? stock[shop] : Object.assign({}, ...Object.values(stock));
  const categories = Object.entries(goods), rows = categories.flatMap(([, l]) => l), sets = shop === 'Deals' ? [] : shop ? stockSets[shop] ?? [] : Object.values(stockSets).flat(), allSets = sets.flatMap(([, l]) => l);
  for (const id of new Set(allSets.flatMap((s) => s[2]))) if (!rows.some((x) => x[0] === id)) rows.push(everything().get(id).x);       // some of a set stand in another shop: the model ships
  opening++; mine = saved();
  view = { categories, rows, items: new Map(rows.map((x) => [x[0], x])), nav: Math.max(0, categories.findIndex(([n]) => n === first)), mode: SINGLE_ITEMS, sets, allSets, set: 0 };
  view.at = [0, view.nav];
  view.selected = view.items.has(picked) ? picked : list()[0][0];
  if (sets.length && !first && !picked) { view.mode = SETS; view.nav = 0; view.set = list()[0][0]; }      // opens on the sets, unless a certain shelf or thing was asked for
  setText(8555, shop === 'Deals' ? 'Daily Deals' : shop || label(51787));
  const mineToo = view;
  openWindow('store', { file: 'CWAStore.swf', w: 1024, h: 768, size: 'own', alone: true, on: answer, until: WINDOW, closed: () => { if (view === mineToo) { clearStand(); opening++; view = movie = null; } },
    async ready(m) {
      for (let i = 0; i < 100 && !mineToo.asked && !m.closed; i++) await new Promise((r) => setTimeout(r, 50));
      if (view !== mineToo) return;
      movie = m;
      call('handleStoreChange', COINS); call('handleModeChange', view.mode); navigation(); call('handleNavigationChange', view.nav + 1); call('handleResultsUpdate'); call('handlePlayerInfoUpdate'); if (view.mode === SETS) showSet(); else showItem();
      if (await m.until(WINDOW + '.mcSelectedItemPanel.initialized')) for (const wait of [150, 600]) setTimeout(() => { if (view === mineToo && movie === m && view.mode === SINGLE_ITEMS) showItem(); }, wait);      // its picture holder comes later than the panel
    } });
}
// What the player owns, as [shelf, rows], for the character window.
export async function ownedShelves() {
  await readStock(); await loadChoices(); mine = saved();
  return Object.values(stock).flatMap((shop) => Object.entries(shop)).map(([name, l]) => [name, l.filter((x) => owns(x[0])).map((x) => ({ ...row(x, name), CanBuy: 0 }))]).filter(([, l]) => l.length);
}
// Pays for a change of looks. False if there are not enough credits.
export function pay(n) { mine = saved(); if (n > mine.credits) return false; mine.credits -= n; save(); onCredits(mine.credits); return true; }
let read = -1e9;                                        // asked for every single item: look for changes from other tabs only now and then
export const isOwned = (id) => { const now = performance.now(); if (now - read > 100) { mine = saved(); read = now; } return owns(id); };
export function earn(n) { mine = saved(); mine.credits += n; save(); onCredits(mine.credits); }
