// The clothes, species, features and lightsaber pages of the My Character window: what they list, and what their buttons do.
// The pages are the window's own; prices are ours. What is chosen is kept by looks.js.
import { SLOT, counterpart, custom, hold, itemOf, keep, loadChoices, putBack, setClothes, setSaber, showBare, showSabers, species, tryOn, trySpecies, wearing } from './looks.js';
import { credits, earn, isOwned, pay } from './store.js';
import { label } from './text.js';
import { windowSound } from './audio.js';

const PAGE = { saber: 7, features: 8, species: 9 };
export const NAV = [[12, 'Lightsabers'], [13, 'Features'], [19, 'Species']];
const SPECIES_GROUP = 4999;
const num = (x) => Number(x) || 0;
const list = (ids) => '##' + [...ids].reverse().join('##') + '##';      // the window reads it back to front

export async function wardrobe(view) {
  await loadChoices();
  let page = 0, filter = 0, settling = 0, m = null;
  const later = (f) => { setTimeout(() => { if (!m?.closed) f(); }); return null; };
  const has = (x) => x.free || x.slot === SLOT.gem || x.slot === SLOT.shape || isOwned(x.id);
  const equipped = () => { const l = wearing(), saber = page === PAGE.saber || l.held === 'saber'; return { ...(saber ? l.saber : l.held && { [SLOT.hilt]: l.held }), ...l.features, ...Object.fromEntries(Object.entries(l.wear).filter(([, id]) => id)) }; };
  const isOn = (x) => +(x.species ? wearing().race === x.race && (x.gender ?? 'male') === wearing().gender : Object.values(equipped()).includes(x.id));
  // a head of the other gender; and where the species and gender an item belongs to are described
  const TAILS = 'Twilek', strange = (x) => x.slot === SLOT.style && x.race === wearing().race && (x.gender ?? 'male') !== wearing().gender;
  const kinds = (x) => (x.gender === 'female' ? custom.women : custom.races)[x.race];
  const row = (x) => ({ 'Item Definition Id': x.id, get 'Icon ID'() { return x.race === TAILS && strange(x) ? itemOf(kinds(x).item).icon : x.icon; }, Name: x.name, Description: '', Slot: x.slot, 'Equippable State': 1, ItemClass: x.class ?? 0, 'Members Only': 0, 'Tint Value': -1, 'Tint Id': 0, 'Data Is Ready': 1,
    InGamePurchaseType: 'CoinStore', PurchasePrice: x.price ?? 0, MemberPurchasePrice: x.price ?? 0, CanBuy: x.price ? 1 : 0, NoSale: 0, CanPreview: 1, WishListState: -1, MarketStoreId: 0, MaxStackSize: 1, 'Is Tintable': 0, PurchaseQuantity: 1, ConsumedCount: 0,
    get IsEquipped() { return isOn(x); }, get QuantityInInventory() { return x.price ? 0 : +!!has(x); }, get StackCount() { return x.price ? 0 : +!!has(x); } });
  const rows = custom.items.map(row), ids = new Set(rows.map((r) => r['Item Definition Id']));

  // The row of heads has those of the other gender too, after the player's own: choosing one changes the gender. The pictures of a Twi'lek's
  // show only the tails, the same for both: there one entry stands for the other gender, with its portrait from the Species page.
  function heads(g) {
    if (g.slot !== SLOT.style) return g.items;
    const others = custom.groups.filter((o) => o !== g && o.race === g.race && o.slot === g.slot).flatMap((o) => o.items), mine = itemOf(wearing().features[g.slot]);
    return [...g.items, ...(g.race === TAILS ? [others.find((id) => itemOf(id).name === mine?.name) ?? others[0]] : others)];
  }
  const groups = () => {
    const { race, gender } = wearing(), out = [];
    const add = (id, name, items, pageId, cat, icon) => out.push({ Id: id, Name: name, Description: '', SortOrder: out.length, Items: list(items), IconId: icon ?? 0, CategoryId: cat, PageId: pageId, NumberOfItemsPlayerHas: 0, IsNew: 0 });
    if (filter !== PAGE.features) add(SPECIES_GROUP, 'Species', species().map((r) => r.item).filter((id) => !isOn(itemOf(id))), PAGE.species, 19);
    if (filter !== PAGE.species) for (const g of custom.groups) if (g.race === race && (g.gender ?? 'male') === gender) add(g.id, g.name, heads(g), PAGE.features, 13);
    return out;
  };
  const owned = (all) => all.filter((id) => has(itemOf(id))).map((ItemId) => ({ ItemId }));
  const saberTables = () => { const h = owned(custom.hilts), g = owned(custom.gems), s = owned(custom.shapes);
    return { 'ItemGroup.LightsaberHilts': h, 'ItemGroup.LightsaberColorGems': g, 'ItemGroup.LightsaberShapes': s,
      'ItemGroup.LightsaberHiltsOffhand': h.filter((x) => itemOf(x.ItemId).kind !== 'double'), 'ItemGroup.LightsaberColorGemsOffhand': g, 'ItemGroup.LightsaberShapesOffhand': s }; };
  const tables = () => { const on = equipped();
    return { 'BaseClient.ItemGroups': groups(), ...saberTables(), 'BaseClient.Inventory.CurrentlyEquipped': Array.from({ length: 23 }, (_, slot) => ({ 'Item ID': on[slot] ?? 0, ID: on[slot] ?? 0, Name: itemOf(on[slot])?.name ?? '' })) }; };

  const news = (...t) => t.forEach((x) => m?.news(x));
  const chosen = () => { const l = Object.values(wearing().features); m?.call('setDataSourceData', 'BaseClient.CustomizationItemDataSource', 'ItemId#endheader#' + l.join('~~'), l.length); };
  // The rows start on their first entry and count that as a change. Once they are filled, the page's own Reset puts them on what he has.
  function settle() {
    const mine = ++settling, view = '_root.mcItemsWindow.mcPageView';
    chosen();
    for (const t of [250, 700]) setTimeout(() => { if (mine === settling && page === PAGE.features && !m?.closed) { m.callOn(view, 'reset'); putBack(); } }, t);
  }
  // The Lightsabers page does the same: while its lists fill, it "equips" the first entry of each. Those are ignored, then it is told what he has.
  let quiet = 0;
  const filling = () => { const t = performance.now(); if (t >= quiet) return false; quiet = Math.max(quiet, t + 300); return true; };
  function arrive(n) {
    if (n === PAGE.saber && page !== n) {
      quiet = performance.now() + 1000;
      for (const t of [350, 750]) setTimeout(() => { if (page === n && !m?.closed) news('BaseClient.Inventory.CurrentlyEquipped'); }, t);
    } else if (n !== PAGE.saber) quiet = 0;
    return later(() => turnTo(n));
  }
  function turnTo(n) {
    if (n === page) return;
    putBack(); page = n;
    showBare(n === PAGE.features || n === PAGE.species);  // the face shows while it is being changed
    showSabers(n === PAGE.saber); news('BaseClient.Inventory.CurrentlyEquipped', 'BaseClient.AllItemDefinitions');
    settling++; if (n === PAGE.features) setTimeout(settle, 60);
    view.look({ [PAGE.features]: 'face', [PAGE.saber]: 'saber' }[n] ?? 'body');
  }
  async function buy(text) {
    let want = [...new Set(String(text).split(/\D+/).filter(Boolean).map(Number))].filter((id) => itemOf(id)?.price);
    const head = want.map(itemOf).find(strange); if (head) want = want.filter((id) => itemOf(id).slot in kinds(head).start && counterpart(id, head.race, head.gender ?? 'male'));      // nothing to pay for what the other gender does not have, like a beard
    const cost = want.reduce((n, id) => n + itemOf(id).price, 0);
    const say = (ok) => want.forEach((id) => m?.call(ok ? 'onCoinItemPurchaseSuccess' : 'onCoinItemPurchaseFail', id));
    if (!want.length) return;
    if (credits() < cost) { windowSound('REFUSED'); say(false); view.say(label(16821), true); return; }
    const before = wearing().gender; try { await keep(want); } catch (e) { windowSound('REFUSED'); say(false); putBack(); news('BaseClient.PlayerInfo', 'BaseClient.AllItemDefinitions', 'BaseClient.ItemGroups'); view.say(e.message, true); return; }      // a new gender is kept by the server
    pay(cost); windowSound('UI_MENU_PURCHASE'); say(true); chosen(); news('BaseClient.PlayerInfo', 'BaseClient.AllItemDefinitions', 'BaseClient.ItemGroups');
    if (before !== wearing().gender && page === PAGE.features) { m?.call('gotoCategory', 19); setTimeout(() => m?.closed || m?.call('gotoCategory', 13), 250); }      // the rows are others now: the page only reads them when it opens
  }
  const LUA = {
    'CommerceHandler:showCoinPurchase': () => later(() => { earn(10000); news('BaseClient.PlayerInfo'); }),   // as in the shops
    'PlayerCustomizationHandler:PreviewCustomization': (id, slot) => later(() => { const x = itemOf(id); if (x) tryOn(num(slot) || x.slot, x.id); }),
    'PlayerCustomizationHandler:ClearPreviewPlayerCustomization': (slot) => later(() => putBack(num(slot) || undefined)),
    'PlayerCustomizationHandler:BuyCustomizations': (text) => later(() => buy(text)),
  };
  const equip = (id, slot) => later(async () => {
    if (itemOf(id)?.wear) await setClothes(itemOf(id).slot, id); else if (slot === SLOT.hilt && page !== PAGE.saber) await hold(id); else if (slot >= SLOT.hilt && slot <= SLOT.gem2) await setSaber(slot, id); else return;
    news('BaseClient.Inventory.CurrentlyEquipped', 'BaseClient.AllItemDefinitions');
  });
  const EVENT = {
    setCurrentPage: (n) => arrive(num(n)), OnPageChanged: (n) => arrive(num(n)),
    FilterItemGroupByPage: (n) => { filter = num(n); return later(() => news('BaseClient.ItemGroups')); },   // it reads the groups right after this
    PreviewItem: (a, b) => later(() => { const x = itemOf(b) ?? itemOf(a); if (x?.species) trySpecies(x.id); }),
    requestDataSourceUpdate: (name) => (/CustomizationItem/.test(name) ? later(chosen) : null),
    equipItem: (id, slot) => (filling() ? null : equip(num(id), num(slot))),
    unequipItem: (slot) => (num(slot) >= SLOT.head && num(slot) <= SLOT.feet ? later(async () => { await setClothes(num(slot), 0); news('BaseClient.Inventory.CurrentlyEquipped', 'BaseClient.AllItemDefinitions'); }) : equip(0, num(slot))),
  };
  return {
    rows, ids, tables,
    // the help page for what is open (CharacterWindowHandler:GetHelpScreenSwf); the species had none
    get help() { return page === PAGE.species ? null : page === PAGE.features ? 'HowtoMarketplace2' : page === PAGE.saber ? 'HowtoMarketplace3' : 'HowtoMarketplace1'; },
    use(movie) { m = movie; },
    on(kind, a, b, c) { if (kind === 'lua') return LUA[a]?.(b, c); if (kind === 'event') return EVENT[a]?.(b, c); },
    end() { putBack(); showBare(false); showSabers(false); },
  };
}
