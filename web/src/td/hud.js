// The original in-game HUD of Republic Defender: TowerDefense.swf, the menu on a building place (ContextMenu.swf) and the speech box (NotificationSystem.swf).
// They ask for tables the server used to fill; they are made here from the running battle.
import { runMovie } from '../windows.js';
import { byId, DROIDS, iconOf, kindsOf, POWERUPS, RANK_COUNT, rankOf, SPEAKERS, SPECIALS, STAGES, topRank, TOWERS } from './stage.js';

const TD = 'BaseClient.InWorldTowerDefense', BAR = 'BaseClient.MiniGame.ActionBar', TARGET = 'BaseClient.Target', SLOTS = 6;
// the bars of the info panels show shares of the best there is
const power = (key, rank) => { const t = TOWERS[key], s = rankOf(key, rank); return s.damage * s.rate * (s.splash ? 1.8 : 1) || (t.energy ? s.energy * 12 : (s.share + s.slow + s.boost + s.stun / 4) * 150); };
const top = { power: 0, range: 0, rate: 0 };
for (const key of Object.keys(TOWERS)) { top.power = Math.max(top.power, power(key, RANK_COUNT)); top.range = Math.max(top.range, rankOf(key, RANK_COUNT).range); top.rate = Math.max(top.rate, rankOf(key, RANK_COUNT).rate); }
// what a turret can hit stands in its text, in the colours of the original
const reach = (t) => { const ink = (c, x) => `<font color="${c}">${x}</font>`, both = [t.ground && ink('#ff8a2a', '[GROUND]'), t.air && ink('#ffe840', '[AIR]')].filter(Boolean); return ['income', 'boost', 'salvage'].includes(t.kind) ? '' : ' ' + ink('#4fd0ff', 'Can hit ') + both.join(ink('#4fd0ff', ' and ')) + ink('#4fd0ff', ' Droids.'); };
const bars = (key, rank, pre = '') => { const s = rankOf(key, rank), first = rankOf(key, 1), known = TOWERS[key].bars;       // two turrets' bars are known from the recording
  if (known) return { [pre + 'Strength']: Math.min(1, known[0] * Math.sqrt(s.damage / first.damage)).toFixed(3), [pre + 'Range']: Math.min(1, known[1] * s.range / first.range).toFixed(3), [pre + 'FireRate']: known[2].toFixed(3) };
  return { [pre + 'Strength']: Math.sqrt(power(key, rank) / top.power).toFixed(3), [pre + 'Range']: (s.range / top.range).toFixed(3), [pre + 'FireRate']: Math.sqrt(s.rate / top.rate).toFixed(3) }; };
const yes = (v) => (v ? 1 : 0), idOf = (key, rank) => TOWERS[key].id * 10 + rank;

// state(): { battle, deck, special, pocket, card, aiming, target, paused, stage, score }; card: [mode, turret, rank] of the panel at the right; act: what the buttons do
export async function createHud({ state, act }) {
  const box = document.createElement('div'); box.className = 'tdhud'; document.body.append(box);
  const n = state().stage, ranks = topRank(n), stage = STAGES[n], open = Object.values(TOWERS).filter((t) => t.from <= n), specials = SPECIALS.filter((s) => s.from <= n);
  const make = {
    [TD]() { const { battle: b, score } = state(); return [{ Lives: b.lives, EnergyRemaining: Math.floor(b.energy), Score: score, WaveCount: b.waves.length, WaveNumber: b.wave }]; },
    [TD + '.Towers']() {
      const { deck, picked, battle: b } = state();
      return open.flatMap((t) => Array.from({ length: ranks }, (_, i) => { const next = i + 1 < ranks ? i + 2 : i + 1; return { Id: idOf(t.key, i + 1), Title: t.title, Rank: i + 1, Type: t.kind, ...bars(t.key, i + 1), ...bars(t.key, next, 'Upgraded '),
        InDeck: yes(deck.includes(t.key)), Cost: rankOf(t.key, i + 1).cost, IconId: t.icon, SellPrice: picked?.key === t.key ? b.worth(picked) : 0, 'Upgrade Price': i + 1 < ranks ? rankOf(t.key, next).cost : 0,
        Air: yes(t.air), Ground: yes(t.ground), Shields: yes(t.shields > 1), Description: t.text + reach(t), Required: 0 }; }));
    },
    [TD + '.Specials']: () => specials.map((s) => ({ Id: s.id, Title: s.title, Strength: (s.damage / 2600).toFixed(3), InDeck: yes(state().special === s), IconId: s.icon, Description: s.text, Required: 0 })),
    [TD + '.Waves']() {
      const { battle: b } = state(); if (blank || b.over || !b.running) return [];
      return b.groups.slice(b.next).filter((g) => g.at - b.clock < 60).map((g) => ({ Id: 1000 + b.groups.indexOf(g), SpawnNumber: 1, SpawnDelay: 0, IconId: iconOf(g), WaveId: g.wave, SpawnTime: Math.round((g.at - 3 - b.clock) * 1000) }));   // a group shows up three seconds after its picture has crossed the line
    },
    [TD + '.Enemies']: () => kindsOf(n).map((k, i) => { const d = DROIDS[k]; return { TimesUsed: 1, ProfileIconId: d.icon, ProfileBackgroundIconId: 0, ProfileRank: 1, NameId: d.title, DescriptionId: '', Health: d.hp, Mana: 0, Shields: d.shield, Icon: d.icon, Id: i + 1 }; }),
    [BAR]() {
      const { battle: b, special, pocket, aiming } = state();
      const slot = (icon, name, on, more = {}) => ({ 'Is Empty': 0, 'Icon ID': icon, Name: name, 'Is Enabled': yes(on), 'Refresh Time Left': 0, 'Total Refresh Time': 0, Quantity: 1, 'Is Targeting': 0, 'Icon Tint Value': 0, ...more });
      const list = pocket.map((k, i) => slot(POWERUPS[k].id, POWERUPS[k].title, true, { 'Is Targeting': yes(aiming?.pocket === i) }));      // collected power-ups
      const empty = () => ({ 'Is Empty': 1, 'Icon ID': 0, Name: '', 'Is Enabled': 0, 'Refresh Time Left': 0, 'Total Refresh Time': 0, Quantity: 0, 'Is Targeting': 0, 'Icon Tint Value': 0 });
      while (list.length < SLOTS) list.push(empty());
      if (special) list[SLOTS - 1] = slot(special.icon, special.title, b.specialWait <= 0, { 'Refresh Time Left': Math.ceil(b.specialWait), 'Total Refresh Time': special.wait, 'Is Targeting': yes(aiming === special) });   // the green place at the end
      return list;
    },
    [TARGET]() {
      const { target: d } = state(); if (!d) return [{ Guid: '', Name: '', Description: '', ProfileIconId: 0, CurHealth: 0, MaxHealth: 0, CurMana: 0, MaxMana: 0, CurShields: 0, MaxShields: 0, IsBoss: 0 }];
      const def = DROIDS[d.kind]; return [{ Guid: d.id, Name: def.title, Description: '', ProfileIconId: def.icon, CurHealth: Math.max(0, Math.ceil(d.hp)), MaxHealth: d.max, CurMana: 0, MaxMana: 0, CurShields: Math.ceil(d.shield), MaxShields: d.maxShield, IsBoss: yes(def.boss) }];
    },
  };
  let blank = false, held = new Map(), told = new Map(), age = 0, ageWaves = 0, selecting = false, info = '';
  const table = (name) => { if (!make[name]) return []; if (!held.has(name)) held.set(name, make[name]()); return held.get(name); };
  const refresh = (name) => { held.delete(name); movie.news(name); };

  function lua(what, a) {
    const [, name] = what.split(':'); if (!what.startsWith('TowerDefenseHandler')) return null;
    const later = (f) => { setTimeout(f); return null; };            // never call back into the movie while it is asking
    switch (name) {
      case 'hideTowerSelectionPanel': return later(() => { selecting = false; act.start(); movie.call('initiateWavePanel'); });
      case 'addTowerToDeck': case 'removeTowerFromDeck': return later(() => { act.deck(byId(Number(a)), name.startsWith('add')); refresh(TD + '.Towers'); });
      case 'addSpecialToDeck': case 'removeSpecialFromDeck': return later(() => { act.special(SPECIALS.find((s) => s.id === Number(a)), name.startsWith('add')); refresh(TD + '.Specials'); refresh(TD + '.Towers'); });
      case 'clickAbilitySlot': return later(() => act.slot(Number(a)));
      case 'skipToNextSpawn': return later(() => act.skip());
      case 'zoomIn': return later(() => act.zoom(-1)); case 'zoomOut': return later(() => act.zoom(1));
      default: return null;
    }
  }
  const movie = await runMovie(box, 'TowerDefense.swf', { scaled: false, on(kind, a, b, c) {
    if (kind === 'rows') return table(a).length;
    if (kind === 'data') { const v = table(a)[b]?.[c]; return v === undefined ? null : String(v); }
    if (kind === 'find') return table(a).findIndex((r) => String(r[b]) === String(c));
    if (kind === 'lua') { if (a === 'TowerDefenseHandler:panCamera') { setTimeout(() => act.pan(Number(b), Number(c))); return null; } return lua(a, b); }
    if (kind === 'event' && a === 'toggleNPCHealthBars') setTimeout(act.bars);
    return null;
  } });
  // ---- the menu on a place ---- in a box of this size its red cross sits at (290, 168); the six buttons go around it
  const part = (w, h) => { const d = document.createElement('div'); d.style.cssText = `position:absolute;width:${w}px;height:${h}px;opacity:0;pointer-events:none`; box.append(d); return d; };
  const menuBox = part(591, 340), talkBox = part(560, 130); let items = null, menuAt = null, more = 0, talkUntil = 0; Object.assign(talkBox.style, { left: 'calc(50% - 280px)', top: '0' });
  const [menu, talk] = await Promise.all([
    runMovie(menuBox, 'ContextMenu.swf', { scaled: false, on(kind, a, b) { if (kind === 'event') setTimeout(() => {
      if (a === 'OnMenuButtonClicked') { const it = items?.[Number(b)]; if (it) it.act(); } else if (a === 'OnRollOver') items?.[Number(b)]?.over?.(true); else if (a === 'OnRollOut') items?.[Number(b)]?.over?.(false); else if (a === 'OnCloseMenuButtonClicked') act.close(); }); return null; } }),
    runMovie(talkBox, 'NotificationSystem.swf', { scaled: false }),
    movie.until('_root.initiateWavePanel')]);
  await Promise.all([menu.until('_root.addItemToDataProvider'), talk.until('_root.showNotification')]);
  const talkKind = talk.get('_global.soe.notification.NotificationTypes', 'MINIGAME_MESSAGE') ?? 'MinigamePopupMessage';

  // Only what is drawn takes the mouse; everywhere else it belongs to the battlefield. The menu is drawn on a plain canvas, so one dot tells.
  const quit = new AbortController();
  function solid(x, y, m = movie) { const c = m.player, r = c?.getBoundingClientRect(); if (!r?.width) return false; try { return c.getContext('2d').getImageData((x - r.left) * c.width / r.width, (y - r.top) * c.height / r.height, 1, 1).data[3] > 8; } catch { return false; } }
  let down = false;
  const route = (e) => { if (down) return;
    const on = !!items && solid(e.clientX, e.clientY, menu); menuBox.style.pointerEvents = on ? 'auto' : 'none'; if (movie.player) movie.player.style.pointerEvents = on || !(selecting || solid(e.clientX, e.clientY)) ? 'none' : 'auto'; };
  for (const t of ['pointermove', 'pointerdown']) addEventListener(t, route, { capture: true, signal: quit.signal });
  addEventListener('pointerdown', () => { down = true; }, { capture: true, signal: quit.signal }); addEventListener('pointerup', () => { down = false; }, { capture: true, signal: quit.signal });

  return {
    movie, menuMovie: menu, table, get selecting() { return selecting; },
    choose() { selecting = true; held.clear(); movie.call('showTowerSelectionPanel'); refresh(TD + '.Enemies'); },
    waves(jump) { if (jump) { blank = true; refresh(TD + '.Waves'); blank = false; } refresh(TD + '.Waves'); },             // after a jump the old pictures have to go first
    // list: [{ icon, label, act(), over(on) }]; null takes the menu away
    menu(list) { menu.call('clearDataProvider'); items = list; menuBox.style.opacity = list ? 1 : 0; menuBox.style.pointerEvents = 'none'; list?.forEach((x, i) => menu.call('addItemToDataProvider', i, x.icon, x.label)); },
    menuAt(x, y) { const l = Math.round(x) - 290, t = Math.round(y) - 168, now = l + ' ' + t; if (menuAt === now) return; menuAt = now; menuBox.style.left = l + 'px'; menuBox.style.top = t + 'px'; },
    talk(who, text, seconds) {
      const [name, icon] = SPEAKERS[who] ?? [who, 0], id = 'said' + ++more; talk.call('hideAllNotifications'); talkBox.style.opacity = 1; talkUntil = performance.now() + seconds * 1000 + 1500;
      talk.call('showNotification', talkKind, `x^0|y^0|duration^${seconds}|iconId^${icon}|name^${name}|text^${text}`, id, '1');
    },
    hush() { talk.call('hideAllNotifications'); talkUntil = 0; },
    pause(on) { movie.call('gamePaused', on ? 1 : 0); },
    begin() { selecting = false; movie.call('initiateWavePanel'); },
    update(dt) {
      if ((age += dt) < 0.15) return; age = 0; held.clear();
      if (talkUntil && performance.now() > talkUntil) { talkUntil = 0; talkBox.style.opacity = 0; }
      const { battle: b, card } = state();
      for (const name of [TD, BAR, TARGET, TD + '.Towers']) { const now = JSON.stringify(table(name)); if (told.get(name) !== now) { told.set(name, now); movie.news(name); } }
      if ((ageWaves += 0.15) > 1.5 && !selecting) { ageWaves = 0; movie.news(TD + '.Waves'); }
      const skip = b.next < b.groups.length && !b.over && !selecting; if (told.get('skip') !== skip) { told.set('skip', skip); movie.call('setFastForwardButtonEnabled', skip ? 1 : 0); }
      const show = card ? `${card[0]}|${idOf(card[1], card[2])}` : '';
      if (show !== info) { info = show; show ? movie.call('showTowerInfo', ...show.split('|')) : movie.call('hideTowerInfo'); }
    },
    remove() { quit.abort(); for (const m of [movie, menu, talk]) m.remove(); box.remove(); },
  };
}
