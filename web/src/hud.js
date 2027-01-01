// The original HUD and the windows behind its buttons. Every window is the game's own file, run by windows.js;
// what the game client did with the answers is done here.
import { maxima, onVitals, vitals } from './combat/vitals.js';
import { hasAreaMap, openAreaMap, openGalaxyMap } from './worlds.js';
import { onTrouble, saves } from './saves.js';
import { NAME } from './me.js';
import { anyOpen, closeWindow, isOpen, movieOf, openWindow, runMovie, whenTip } from './windows.js';
import { cardButton, CARDS, launchGroup, gameHelp, gameHooks, gameTitle, currentGame, openGames, pauseGame, quitGame, topScores } from './games.js';
import { credits, openStore, itemRows, ownedShelves, readStock, storeHooks, toggleWish } from './store.js';
import { change, settings } from './settings.js';
import { windowSound } from './audio.js';
import { label } from './text.js';
import { typing } from './chat.js';
import { tip, tipItems } from './tips.js';
import { openProfile as showProfile } from './profile.js';
import { custom, hold, inHand, onLook, onRest, resting, setSaber, wearing } from './looks.js';
import { NAV, wardrobe } from './wardrobe.js';
import { houseOption, houseState, openHouseList } from './house.js';
import { say, sayCredits, sayError } from './messages.js';
import { chooseTitle, tournamentHooks, titleRows } from './tournament.js';
import { activeClass, classHooks, nextClass, onClass, openClasses, panel, rankOf, welcome } from './classes.js';

const toggle = (id, f) => { if (!closeWindow(id)) { windowSound('UI_LARGE_WINDOW_OPEN'); f(); } };

// ---- messages and questions: Confirmation.swf ----
export function ask(text, { yes = null, no = null } = {}) {
  const done = (f) => setTimeout(() => { closeWindow('dialog'); f?.(); });
  openWindow('dialog', { file: 'Confirmation.swf', w: 550, h: 400, size: 'own', kind: 'dialog', modal: true, until: '_root.setPanelData',
    on(kind, a) { if (kind === 'event') { if (a === 'accept') done(yes); if (a === 'deny' || a === 'close') done(no); } },
    ready(m) {
      m.call('setPanelData', text);
      if (!yes && !no) { m.set('_root.mcPanel.btnDeny', '_visible', false); m.set('_root.mcPanel.btnAccept', '_x', m.get('_root.mcPanel.btnDeny', '_x')); }       // only something to read: no Cancel
    } });
}

// ---- options: GameOptionsWindow.swf ----
const bool = (x) => x === true || x === 'true' || Number(x) === 1;
const REFUSE = ['Friends', 'Duels', 'Guilds', 'Houses', 'Games'];
const VIDEO = ['advancedVideo', 'auto', 'graphics', 'shadows', 'texture', 'distance', 'gamma'];
const RECOMMENDED = { graphics: 3, shadows: 3, texture: 0, distance: 100 };
const sizes = () => [1, 0.75, 0.5].map((k) => [k, `${Math.round(innerWidth * devicePixelRatio * k)} x ${Math.round(innerHeight * devicePixelRatio * k)}`]);

function showAudio(m) {
  m.call('setAudioMuted', +settings.muted); m.call('setAdvancedEnabled', +settings.advancedAudio);
  m.call('setMasterVolume', settings.master); m.call('setMusicVolume', settings.music); m.call('setGameVolume', settings.effects); m.call('setUiVolume', settings.ui);
  m.call('setSoundChannels', settings.channels); m.call('setSoundQuality', settings.soundQuality);
}
function showVideo(m) {
  m.call('setWindowed', document.fullscreenElement ? 1 : 0); m.call('setAdvancedEnabled', +settings.advancedVideo); m.call('setAutoSettingsEnabled', +settings.auto);
  m.call('setGraphicsQuality', settings.graphics); m.call('setShadowQuality', settings.shadows); m.call('setTextureQuality', settings.texture);
  m.call('setRenderDistancePercent', settings.distance); m.call('setFullscreenGamma', settings.gamma); m.call('setFullscreenGammaDisabled', document.fullscreenElement ? 0 : 1);
  m.call('clearResolutions'); for (const [k, name] of sizes()) m.call('addResolution', name, k === settings.resolution ? 1 : 0);
}
function showGameplay(m) {
  m.call('setMouseInverted', +settings.invert); m.call('setClickToMove', +settings.clickToMove); m.call('setShowMyName', +settings.myName); m.call('setShowOthersName', +settings.otherNames);
  m.call('setAutoSwitchSelectedQuest', +settings.quests); m.call('setF10HidesUI', settings.f10 ? 0 : 1);
  for (const r of REFUSE) m.call('setAutoRefuse' + r, +!!settings.refuse[r]);
}
function fullscreen(on = !document.fullscreenElement) {
  (on ? document.documentElement.requestFullscreen() : document.fullscreenElement ? document.exitFullscreen() : Promise.resolve()).catch(() => {});
}
const unit = (v) => { const x = Number(v); return Math.min(1, Math.max(0, x > 1 ? x / 100 : x)); };
// Both options windows report changes, under slightly different names.
function setting(name, value, m) {
  const n = name.replace(/^set/i, '').toLowerCase(), set = (key, v) => change({ [key]: v });
  switch (n) {
    case 'audiomuted': set('muted', bool(value)); break;
    case 'mastervolume': set('master', unit(value)); break;
    case 'musicvolume': set('music', unit(value)); break;
    case 'gamevolume': case 'effectsvolume': set('effects', unit(value)); break;
    case 'uivolume': set('ui', unit(value)); break;
    case 'soundchannels': set('channels', Number(value)); break;
    case 'soundquality': set('soundQuality', Number(value)); break;
    case 'advancedaudioenabled': set('advancedAudio', bool(value)); m.call('setAdvancedEnabled', +settings.advancedAudio); break;
    case 'windowed': case 'windowedmode': fullscreen(bool(value)); break;
    case 'advancedvideoenabled': set('advancedVideo', bool(value)); m.call('setAdvancedEnabled', +settings.advancedVideo); break;
    case 'autosettings': change({ auto: bool(value), ...(bool(value) ? RECOMMENDED : {}) }); if (isOpen('options')) showVideo(m); break;
    case 'graphicsquality': set('graphics', Number(value)); break;
    case 'shadowquality': set('shadows', Number(value)); break;
    case 'texturequality': set('texture', Math.abs(Number(value))); break;
    case 'renderdistanceinpercent': case 'renderdistance': set('distance', Number(value)); break;
    case 'gamma': set('gamma', Number(value)); break;
    case 'resolution': case 'screenresolution': { const s = sizes().find((x) => x[1] === value); if (s) set('resolution', s[0]); break; }
    case 'mouseinverted': set('invert', bool(value)); break;
    case 'clicktomove': set('clickToMove', bool(value)); break;
    case 'f10hidesui': set('f10', !bool(value)); break;
    case 'isplayercharacternamevisible': set('myName', bool(value)); break;
    case 'isotherplayercharacternamesvisible': set('otherNames', bool(value)); break;
    case 'snaptogrid': set('snap', bool(value)); if (isOpen('options')) showHouse(m); break;
    case 'gridspacing': set('grid', Math.min(50, Math.max(1, Number(value) || 1))); break;
    case 'housepetshidden': set('petsHidden', bool(value)); break;
    case 'freeflyhousingedit': set('freeCamera', bool(value)); break;
    case 'autoswitchselectedquest': set('quests', bool(value)); break;
    default: { const r = /^autorefuse(\w+?)s?requests$/.exec(n)?.[1], key = REFUSE.find((x) => x.toLowerCase().startsWith(r)); if (r && key) set('refuse', { ...settings.refuse, [key]: bool(value) }); else return false; }
  }
  return true;
}
// The original's fifth page, Video Capture, belonged to its recorder, which is not here.
const PAGES = [['ui_gameplay_categoryLabel', 'GameplaySettingsView'], ['ui_audio_categoryLabel', 'AudioSettingsView'], ['ui_video_categoryLabel', 'VideoSettingsView'], ['ui_house_categoryLabel', 'HouseSettingsView']];
export const HOUSE_PAGE = 3;
function showHouse(m) {
  const h = houseState();
  m.call('setSnapToGrid', +settings.snap); m.call('setHousePetsHidden', +settings.petsHidden); m.call('setFreeCamera', +settings.freeCamera);
  m.call('setIsMyHouse', +!!h); m.call('setIsHouseLocked', +!!h?.locked); m.call('setIsHousePublished', 0); m.call('setGridSpacing', settings.grid); m.call('setGridSpacingEnabled', +settings.snap); m.call('setIsInHouse', h ? '1' : '0');
}
export function openOptions(page = 0) {
  openWindow('options', { file: 'GameOptionsWindow.swf', w: 756, h: 566, kind: currentGame() ? 'dialog' : 'window', modal: true, until: '_root.setWindowTitle', on(kind, a, b, c, m) {
    if (kind !== 'event') return null;
    setTimeout(() => {
      if (m.closed) return;
      if (a === 'onCloseButtonClick') closeWindow('options');
      else if (a === 'onSelectCategory') { if (PAGES[b]) m.call('setViewStackLinkageId', PAGES[b][1]); }
      else if (a === 'PopulateVideoSettings') showVideo(m);
      else if (a === 'PopulateAudioSettings') showAudio(m);
      else if (a === 'PopulateGameplaySettings') showGameplay(m);
      else if (a === 'PopulateHouseSettings') showHouse(m);
      else if (houseOption(a, b)) showHouse(m);
      else setting(a, b, m);
    });
    return null;
  }, ready(m) {
    m.call('setWindowTitle', label('ui_settings').toUpperCase());
    for (const [name] of PAGES) m.call('addCategory', label(name).toUpperCase());
    m.call('setSelectedCategory', page); m.call('setViewStackLinkageId', PAGES[page][1]);
  } });
}

// ---- the menu inside a minigame: Options.swf ----
function gameMenu() {
  if (closeWindow('gameoptions')) return;
  const game = currentGame(); if (!game || isOpen('gameend')) return;
  pauseGame(true);
  const row = (s, n, v) => ({ Id: 0, Section: s, OptionName: n, Value: v });
  const list = [row('audiosettings', 'setAudioMuted', +settings.muted), row('audiosettings', 'setAdvancedEnabled', +settings.advancedAudio), ...[['Master', 'master'], ['Music', 'music'], ['Effects', 'effects'], ['Ui', 'ui']].map(([n, k]) => row('audiosettings', `set${n}Volume`, settings[k] * 100)),
    row('videosettings', 'setWindowedMode', document.fullscreenElement ? 1 : 0), row('videosettings', 'setAdvancedEnabled', +settings.advancedVideo), row('videosettings', 'setGraphicsQuality', settings.graphics), row('videosettings', 'setShadowQuality', settings.shadows)];
  const rows = table({ 'BaseClient.Options': list, 'BaseClient.GameTopScores': topScores(game[0]) });
  openWindow('gameoptions', { file: 'Options.swf', w: 800, h: 600, size: 'own', dim: true, kind: 'dialog', modal: true, until: '_root.show', closed: () => pauseGame(false),
    on(kind, a, b, c, m) {
      if (kind !== 'event') return rows(kind, a, b, c);
      setTimeout(() => {
        if (m.closed) return;
        if (a === 'QuitMinigame' || a === 'ExitGame') quitGame();
        else if (['close', 'closeWindow', 'ResumeGame', 'onPanelHide', 'hideComplete'].includes(a)) closeWindow('gameoptions');
        else if (a === 'showHowToPlay' || a === 'askForHelp') { const page = gameHelp(); page ? howTo(page) : sayError('There is no guide for this game.'); }
        else if (a === 'OnSettingsButtonClick') openOptions();
        else if (a === 'setActiveScoreChart') m.news(Number(b) === 1 && c ? 'BaseClient.FriendsGameTopScores' : 'BaseClient.GameTopScores');
        else if (a === 'getScreenResolutions') for (const [k, name] of sizes()) m.call('addResolution', name, k === settings.resolution ? 1 : 0);
        else setting(a, b, m);
      });
      return null;
    },
    ready(m) { m.call('setMinigameData', game[1], game[3]); m.call('show', 1); m.call('maximize'); m.news('BaseClient.GameTopScores'); } });
}

// ---- help: MinigameHowto.swf around the original guide pages ----
export function howTo(page, inHud = false) {
  const LUA = { getContentSwfName: () => page + '.swf', getIsLoaded: () => 1, getIsShowFromInGame: () => 1, getIsHowtoDisableable: () => 0, getIsHudHowto: () => (inHud ? 1 : 0),
    GetHelpAutoShowDisabled: () => +!!settings.noHelp[page], SetHelpAutoShowDisabled: (_, v) => change({ noHelp: { ...settings.noHelp, [page]: bool(v) } }) };
  const over = isOpen('store') || isOpen('character');       // it stands over these two
  openWindow('howto', { file: 'MinigameHowto.swf', w: 800, h: 600, size: 'own', dim: true, kind: inHud && !over ? 'window' : 'dialog', modal: !inHud || over, on(kind, a, b, c) {
    if (kind === 'event' && (a === 'hide' || a === 'playGame')) setTimeout(() => closeWindow('howto'));
    if (kind !== 'lua') return null;
    const f = LUA[a.split(':')[1]]; return f ? f(b, c) : null;
  } });
}

// ---- the other buttons ----
const table = (data) => (kind, a, b, c) => (kind === 'rows' ? data[a]?.length ?? 0 : kind === 'data' ? (data[a]?.[b]?.[c] === undefined ? null : String(data[a][b][c]))
  : kind === 'find' ? data[a]?.findIndex((r) => String(r[b]) === String(c)) ?? -1 : null);
const ME = { Guid: '1', 'Player Guid': '1', Name: NAME, 'Player Name': NAME, Online: 1, IsMember: 1, NumCoins: 0, Wallet: 0 };

const openProfile = async (page = 1) => { await readStock(); return showProfile(ME, page, { ask, press, table }); };
// What you bought in the shops, under the game's own "my things" sections.
const SECTIONS = [[60, 'Headgear', /Headgear/], [61, 'Outfits', /Outfits/], [62, 'Gloves', /Gloves/], [63, 'Boots', /Boots/], [64, 'Weapons', /Weapons|Hilts/], [65, 'Furniture', /Furniture|Temple|Decorations|Building|Defenses|Outdoors/],
  [67, 'Droids and pets', /Pets|Astromechs|Droid/], [68, 'Vehicles', /Ships|Starships|Speeders/], [70, 'Appearance', /./]];
// The original menu icon of each section (image set numbers of the ui_icon_mkpl_* pictures).
const TAB_ICONS = { 1: 675, 60: 677, 61: 673, 62: 676, 63: 680, 64: 681, 65: 674, 67: 678, 68: 679, 70: 1151, 12: 425, 13: 668, 19: 431 };
// Where the camera looks while the window is open: whole figure, face, or room for the blades.
const VIEWS = { body: { zoom: 3.6, height: 0.95, aside: 0.32 }, face: { zoom: 1.5, height: 1.55, aside: 0.32 }, saber: { zoom: 4.2, height: 1.1, aside: 0.32 } };
let present = () => {};
async function openCharacter(first) {
  const dress = await wardrobe({ say: (t, wrong) => (wrong ? sayError : say)(t), look: (n) => present(VIEWS[n]) });
  const shelves = await ownedShelves(), sections = [[1, 'My things', shelves.flatMap(([, l]) => l)]];
  const taken = new Set();
  for (const [id, name, match] of SECTIONS) { const mine = shelves.filter(([n]) => !taken.has(n) && match.test(n)); mine.forEach(([n]) => taken.add(n)); if (mine.length) sections.push([id, name, mine.flatMap(([, l]) => l)]); }
  const mine = sections[0][2];
  // one row for each item, always in the same order: the window remembers where each one is
  const all = [...dress.rows, ...mine.filter((x) => !dress.ids.has(x['Item Definition Id']))]; let shown = mine;
  const places = new Map(all.map((x, i) => [String(x['Item Definition Id']), i]).reverse());
  for (const [id, name] of NAV) sections.push([id, name, []]);
  // The window reads these cell by cell, thousands of times while it opens: only make the table it asks for, and the fixed ones once.
  // a tree: the first row is its root (the window loops forever without one)
  const tree = [[-1, '', []], ...sections].map(([id, name, l], i) => ({ ID: id, 'Parent Row': Math.min(i, 2) - 1, 'Node Type': 1, Name: name, Description: '', 'Icon ID': TAB_ICONS[id] ?? 0, 'Total Count': l.length, 'Owned Count': l.length, 'Members Only': 0, 'On Sale': 0, New: 0 }));
  let listed = null, listOf = null, asked = null;
  const TABLES = { 'BaseClient.PlayerInfo': () => [{ ...ME, NumCoins: credits(), Race: custom.races[wearing().race].name }], 'BaseClient.AllItemDefinitions': () => all, 'Inventory.Navigation': () => tree, 'BaseClient.PlayerTitles': titleRows,
    'BaseClient.InventoryItemsData': () => { if (listOf !== shown) { listOf = shown; listed = shown.map((x) => ({ 'Item ID': x['Item Definition Id'] })); } return listed; } };
  const from = (kind, a, b, c) => (['rows', 'data', 'find'].includes(kind) ? table(TABLES[a] ? { [a]: TABLES[a]() } : dress.tables())(kind, a, b, c) : null);
  present(VIEWS.body);
  openWindow('character', { file: 'CharacterWindow.swf', w: 1024, h: 600, size: 'own', alone: true, closed() { dress.end(); present(null); }, on(kind, a, b, c, m) {
    if (kind === 'event' && a === 'setCurrentPage') asked = null;      // a new page reads the list anew
    dress.use(m); const done = dress.on(kind, a, b, c); if (done !== undefined) return done;
    if (kind === 'event' && a === 'hide') setTimeout(() => closeWindow('character'));
    if (kind === 'event' && a === 'ShowHelpScreen' && dress.help) setTimeout(() => howTo(dress.help, true));
    // Its first page asks for this each time it draws, and draws again when told of news: only a real change is news, or it never comes to rest.
    if (kind === 'event' && a === 'SelectInventoryCategory' && asked !== String(b)) { asked = String(b); shown = (sections.find((s) => s[0] === Number(b)) ?? sections[0])[2]; setTimeout(() => m.news('BaseClient.InventoryItemsData')); }
    if (kind === 'lua' && a === 'InventoryScreen.GetItemDefinitionIndex') return places.get(String(b)) ?? -1;
    if (kind === 'lua' && /^ItemUtils:(Add|Remove)Item(To|From)Wishlist$/.test(a)) setTimeout(() => { toggleWish(Number(b), a.includes('Add')); const x = all[places.get(String(b))]; if (x) x.WishListState = +a.includes('Add'); m.news('BaseClient.AllItemDefinitions'); });
    if (kind === 'lua' && a === 'CommerceHandler:showWishlist') setTimeout(() => openProfile(5));
    if (kind === 'lua' && a === 'CharacterWindowHandler:selectPlayerTitle') { setTimeout(() => { chooseTitle(Number(b)); m.news('BaseClient.PlayerTitles'); }); return null; }
    if (kind === 'lua' && a === 'CharacterWindowHandler:showMyProfile') setTimeout(() => openProfile());
    if (kind === 'lua' && a === 'CharacterWindowHandler:gotoStoreCategory') setTimeout(() => openStore());
    return from(kind, a, b, c);
  }, async ready(m) { await m.tell('Inventory.Navigation'); if (first) setTimeout(() => m.call('gotoCategory', { saber: 12, features: 13, species: 19 }[first]), 300); } });
}
function openMail() {
  openWindow('mail', { file: 'MailAndCommWindow.swf', w: 756, h: 566, modal: true, on(kind, a) {
    if (kind === 'event' && a === 'OnCloseButtonClick') setTimeout(() => closeWindow('mail'));
    if (kind === 'event' && /^On(Compose|Reply)/.test(a)) setTimeout(() => sayError('Mail went through the game servers, which have closed.'));
    return null;
  }, until: '_root.clearMessageList', ready: (m) => m.call('clearMessageList') });       // told that it is empty, it hides the fields of a letter
}
function openFriends() {
  const from = table({ 'BaseClient.PlayerInfo': [ME] });
  openWindow('friends', { file: 'BuddyList.swf', w: 800, h: 600, size: 'own', on(kind, a, b, c) {
    if (kind === 'lua' && a === 'BuddyListHandler:OnBuddyListCloseButtonClicked') setTimeout(() => closeWindow('friends'));
    if (kind === 'lua' && a === 'Ui.GetPlayerGuid') return '1';
    if (kind === 'lua' && a === 'SocialHandler:isGuildActive') return '1';
    return from(kind, a, b, c);
  } });
}
function openBugForm() {
  const on = (kind, a, b) => {
    if (kind !== 'event') return null;
    if (a === 'hide' || a === 'exitScreen') setTimeout(() => closeWindow('bug'));
    if (a === 'OnSubmitBug') setTimeout(() => {
      let old; try { old = JSON.parse(localStorage.cwaBugs || '[]'); } catch { old = []; }
      localStorage.cwaBugs = JSON.stringify([...old, { date: new Date().toISOString(), text: String(b).slice(0, 1000) }].slice(-50));
      closeWindow('bug'); say('Saved in this browser. Nothing is sent anywhere.');
    });
    return null;
  };
  openWindow('bug', { file: 'bugsubmission.swf', w: 800, h: 600, size: 'own', dim: true, on, command(name, text) { const m = /^(\w+)\(\s*"?([\s\S]*?)"?\s*\)$/.exec(text); if (m) on('event', m[1], m[2]); },
    until: '_root.bugSubmit.bugText', ready(m) {          // it writes its texts before it has read them
      const me = '_root.bugSubmit';
      m.set('_global.bugsubmission', 'DEFAULT_TEXT', label('ui_bugSubmit_DefaultString')); m.set(me + '.bugText', 'text', label('ui_bugSubmit_DefaultString'));
      m.set(me + '.labelText', 'text', label('ui_hud_ReportBug')); m.set(me + '.btnDone', 'label', label('ui_commerce_btn_Submit'));
    } });
}

const leave = () => ask(label('ui_QuitConfirm'), { yes: () => { window.close(); setTimeout(() => { location.href = '/'; }, 200); } });
const BUTTONS = {
  OnMapButtonClicked: () => toggle('portal', openGames), OnStoreButtonClicked: () => toggle('store', () => openStore()),
  OnOptionsButtonClicked: () => (currentGame() ? gameMenu() : toggle('options', () => openOptions())),
  OnHudHowToButtonClicked: () => (currentGame() ? gameHelp() && howTo(gameHelp()) : toggle('howto', () => howTo('HowtoHud', true))), OnCurrencyHowToButtonClicked: () => toggle('howto', () => howTo('HowtoCreditsVsStationCash', true)),
  OnSubmitBugButtonClicked: () => toggle('bug', openBugForm), OnExitClientButtonClicked: () => (currentGame() ? gameMenu() : leave()),
  OnMaximizeButtonClicked: () => fullscreen(true), OnMinimizeButtonClicked: () => fullscreen(),
  OnVideoCaptureButtonClicked: () => sayError('Video recording was part of the original game program and is not available here.'),
  OnCharacterButtonClicked: () => toggle('character', () => openCharacter()), OnPortraitClicked: () => toggle('profile', () => openProfile()),
  OnCommunicatorButtonClicked: () => toggle('mail', openMail), OnSocialButtonClicked: () => toggle('friends', openFriends),
  OnHouseButtonClicked: () => toggle('houses', openHouseList),
  OnCardGameButtonClicked: () => { if (!currentGame() && !cardButton()) sayError('Card Assault is not installed here.'); },        // as in the original: the map of Card Assault
};

// ---- "click to ..." : InteractionPromptWindow.swf ----
let prompt = null, shown = '';
export function showPrompt(name) {
  if (!prompt || name === shown) return;
  shown = name;
  prompt.callOn('_root.instance1', ...(name ? ['handleContextUpdate', name] : ['hidePrompt']));
}

// ---- the menus over the bar at the bottom: HudMenuBar.swf, and the panels beside them ----
// Entries, order, pictures and places are those of the original's own script (HudMenuBar in client_original/decoded/ScriptsBase.lua).
// [picture number, words, what it does: a function, the name of the next menu, or nothing: grey]
const gone = (what) => () => sayError(`${what} kept on the game servers, which have closed.`);
const MENUS = {
  MainMenu: () => [[6204, 'ui_combat_Map', hasAreaMap() ? openAreaMap : openGalaxyMap], [6209, 'ui_Character', 'Character'], [6202, 'ui_houses', () => press('OnHouseButtonClicked')], [6215, 'ui_combat_Weapons', 'WeaponsList'], [842, 'ui_companions', 'PetList'], [6207, 'ui_combat_Mounts', 'MountsList']],
  Character: () => [[6232, 'ui_inventory', 'Inventory'], [6222, 'ui_customizations', 'Customization'], [6230, 'ui_profile', 'Profile'], [6231, 'ui_datapad', 'Datapad']],
  Inventory: () => [[5460, 'ui_crates_and_codes', gone('Crates and codes were')], [6218, 'ui_inst_MyGear', () => press('OnCharacterButtonClicked')]],
  Customization: () => [[6223, 'ui_appearance', () => openCharacter('features')], [6224, 'ui_inst_LightCust', () => openCharacter('saber')], [6199, 'ui_classes', () => toggle('classes', openClasses)]],
  Profile: () => [[6209, 'ui_about_me'], [6216, 'ui_feeds'], [6220, 'ui_scores'], [6217, 'ui_guilds_Friends'], [6218, 'ui_gear'], [6221, 'ui_trophies']].map(([icon, words], i) => [icon, words, () => openProfile(i + 1)]),
  Datapad: () => [[5489, 'ui_Collections', gone('Collections were')], [6233, 'ui_quests_Title', gone('Missions were')]],
  // the arrow of the emotes at the left edge; a kind of which the player has none is grey
  ActionList: () => [[5489, 'ui_hud_RecentlyUsed', 'EmoteList_Recent'], [6233, 'ui_hud_QuickChat', 'QuickChat'], [6233, 'ui_mind_tricks', 'EmoteList_MindTricks'], [6233, 'ui_holoprojecters', 'EmoteList_Holoprojectors'], [6233, 'ui_actions', 'EmoteList_Actions']]
    .map(([icon, words, what]) => { const n = emoteRows(what).length; return [icon, words, n ? what : null, n]; }),
};
const press = (name) => BUTTONS[name]();
// Emotes: [name of the animation, number of its name, picture number, the image set of that picture, which the widget asks for]. The first four are the favourites to begin with.
const EMOTES = [['Wave', 3982, 1989, 1195], ['Bow', 3985, 1972, 1185], ['Laugh', 3989, 1978, 1189], ['DanceBasic1', 10578, 1708, 1050], ['NodYes', 3990, 1981, 1192], ['Point', 3983, 1982, 1193], ['FistPump', 3984, 1977, 1188], ['Cry', 3986, 1973, 1186]];
let emote = () => {}, emotesChanged = () => {};
const kept = { favorite: [1, 2, 3, 4], recent: [] };
try { Object.assign(kept, JSON.parse(saves.cwaEmotes || '{}')); } catch { /* nothing kept */ }
const keep = () => { saves.cwaEmotes = JSON.stringify(kept); emotesChanged(); };
const quickChat = () => EMOTES.map(([, words, , icon], i) => ({ Id: i + 1, ParentId: 0, MenuText: label(words), ChatText: 'String#0 not found', AnimationId: i + 1, MenuIconId: icon, ItemId: -1, ItemCategory: 1, ItemCount: 1,
  IsFavorite: +kept.favorite.includes(i + 1), IsRecentlyUsed: +kept.recent.includes(i + 1), RecentIndex: Math.max(0, kept.recent.indexOf(i + 1)) }));
const emoteRows = (list) => (list === 'EmoteList_Actions' ? quickChat() : list === 'EmoteList_Recent' ? quickChat().filter((x) => x.IsRecentlyUsed) : []);
function doEmoteNumber(id) {
  if (!EMOTES[id - 1]) return;
  emote(EMOTES[id - 1][0]); kept.recent = [id, ...kept.recent.filter((x) => x !== id)]; keep();
}

// What opens beside the menu instead of another menu: the player's own things of one kind, and a button to the shop.
const owned = async (match) => (await ownedShelves()).filter(([n]) => match.test(n)).flatMap(([, l]) => l);
// GenericItemSelection.swf: a title, the things, and "get more". list(): [{ id, name, picture, tip, favorite }]; pick(id)
const things = (title, list, pick, more, favorites = false) => ({ file: favorites ? 'GenericItemSelectionWithFavs.swf' : 'GenericItemSelection.swf', w: 335, h: 255, first: '_root.addDataToArray', async rows() { return { list: await list() }; },
  start(m, { list: l }) {
    m.call('clearArray'); m.call('updateWindowData', 1, label('ui_hud_GetMore').toUpperCase(), label(title).toUpperCase());
    for (const x of l) m.call('addDataToArray', x.id, x.name, x.set ?? -1, -1, x.tip ?? x.name, favorites ? -3 : -5, x.icon ?? -5, 0, x.tip ? 0 : undefined, x.favorite);
  },
  events: { onBuyMoreClicked: more, onListItemClicked: (i, _, { list: l }) => pick(l[Number(i)]?.id) },
  stay: favorites && { onEmoteFavoriteClicked: (id, on) => { kept.favorite = [...kept.favorite.filter((x) => x !== Number(id)), ...(Number(on) ? [Number(id)] : [])]; keep(); windowSound('UI_ADD_FAVORITE'); } } });
const goods = async (match, tip) => (await owned(match)).map((x) => ({ id: x['Item Definition Id'], name: x.Name, set: x['Icon ID'], tip }));
const emotes = (title, id) => things(title, () => emoteRows(id).map((x) => ({ id: x.Id, name: x.MenuText, set: x.MenuIconId, icon: x.MenuIconId, favorite: x.IsFavorite })), doEmoteNumber, () => openStore(), true);
const PANELS = {
  PetList: things('ui_companions', () => goods(/^(Pets|Astromechs|Droids)$/), () => sayError('Companions cannot follow you here yet.'), () => openStore('Droid Shop')),
  MountsList: things('ui_combat_Mounts', () => goods(/^Speeders$/, label('ui_mount_MountSummon').toUpperCase()), () => sayError('Mounts cannot be ridden here yet.'), () => openStore('Speeder Bike Shop', 'Speeders')),
  EmoteList_Recent: emotes('ui_hud_RecentlyUsed', 'EmoteList_Recent'), EmoteList_Actions: emotes('ui_actions', 'EmoteList_Actions'),
  WeaponsList: { file: 'WeaponWindow.swf', w: 328, h: 280, async rows() {
    const list = await owned(/Weapons|Hilts/), on = () => [7, 8].map((slot) => (wearing().held === 'saber' ? wearing().saber[slot] : slot === 7 && wearing().held) || 0);
    return { 'BaseClient.PlayerInfo': [{ ...ME, NumCoins: credits() }], 'BaseClient.InventoryItemsData': list.map((x) => ({ 'Item ID': x['Item Definition Id'] })),
      get 'BaseClient.AllItemDefinitions'() { return list.map((x) => ({ ...x, IsEquipped: +on().includes(x['Item Definition Id']) })); },
      get 'BaseClient.Inventory.CurrentlyEquipped'() { return Array.from({ length: 23 }, (_, slot) => ({ 'Item ID': on()[slot - 7] ?? 0, ID: on()[slot - 7] ?? 0 })); } };
  }, events: { gotoStoreCategory: () => openStore('Wearables Shop', 'Weapons'), hideWeaponsWindow() {} },
    stay: { equipItem: (id, slot) => (Number(slot) === 8 ? setSaber(8, Number(id)) : hold(Number(id))), unequipItem: (slot) => (Number(slot) === 8 ? setSaber(8, 0) : hold(0)) }, news: ['BaseClient.Inventory.CurrentlyEquipped', 'BaseClient.AllItemDefinitions'],
    index: (rows, id) => rows['BaseClient.AllItemDefinitions'].findIndex((x) => String(x['Item Definition Id']) === String(id)) },
};

const open = [];                                          // the menus on the screen, each beside the one before: { id, box, movie }
export function closeMenu(from = 0) { for (const x of open.splice(from)) { x.gone = true; x.box.remove(); x.movie?.remove(); } }
function menuBox(id, style) {
  const box = document.createElement('div'), it = { id, box, movie: null, gone: false };
  box.className = 'win hudMenu'; box.dataset.id = id; box.style.visibility = 'hidden';
  Object.assign(box.style, Object.fromEntries(Object.entries(style).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v) + 'px' : v])));
  document.getElementById('hud').append(box); open.push(it); return it;
}
// Runs one in its box. False if it was closed meanwhile.
async function fill(it, file, on, first, things = false) {
  const m = await runMovie(it.box, file, { scaled: false, on, things });
  if (it.gone) { m.remove(); return false; }
  it.movie = m;
  if (await m.until(first)) return !it.gone;
  closeMenu(open.indexOf(it)); return false;
}
// x, y: where it hangs. The main menu stands on that point; another has its middle there, a panel ends 32 below it.
async function openMenu(id, x, y, depth = 0) {
  closeMenu(depth);
  const it = menuBox(id, { left: x, top: y }), list = MENUS[id](), plain = id === 'ActionList';
  const ok = await fill(it, plain ? 'HudMenuBarNoIcon.swf' : 'HudMenuBar.swf', (kind, a, b, c, m, more) => {
    if (a === 'HudMenuBar:setWindowHeightVar' && b) { const h = Math.ceil(Number(c)); it.box.style.height = h + 'px'; it.box.style.top = Math.round(id === 'MainMenu' ? y - h : y - h / 2) + 'px'; it.box.style.visibility = ''; }
    if (a === 'HudMenuBar:buttonClicked') setTimeout(() => choose(it, list[Number(b)]?.[2], ...more.map(Number)));
    return null;
  }, '_root.addButton');
  if (!ok) return;
  const m = it.movie; m.call('clearButtonData', 0);
  list.forEach(([icon, words, what, n], i) => m.call('addButton', icon, label(words) + (n ? ` (${n})` : ''), id, i, typeof what === 'string', !what));
  if (id === 'MainMenu') m.call('setIsMainMenu', 1);          // with the pointer down to the button
  m.call('setWindowVisible', 1);
}
function choose(it, what, buttonY, width, height) {
  const depth = open.indexOf(it); if (depth < 0 || !what) return;
  if (typeof what === 'function') { closeMenu(); what(); return; }
  if (open[depth + 1]?.id === what) return;
  const r = it.box.getBoundingClientRect();
  (MENUS[what] ? openMenu : openPanel)(what, r.left + width + 2, r.top + buttonY + height / 2, depth + 1);
}
async function openPanel(id, x, y, depth) {
  closeMenu(depth);
  const p = PANELS[id], it = menuBox(id, { left: x, top: y - p.h + 32, width: p.w, height: p.h }), rows = await p.rows();
  if (it.gone) return;
  const ok = await fill(it, p.file, (kind, a, b, c, m) => {
    if (kind === 'event' && p.events[a]) setTimeout(() => { closeMenu(); p.events[a](b, c, rows); });
    if (kind === 'event' && p.stay?.[a]) setTimeout(async () => { await p.stay[a](b, c); if (!m.closed) p.news?.forEach((t) => m.news(t)); });
    if (kind === 'lua' && a === 'InventoryScreen.GetItemDefinitionIndex' && p.index) return p.index(rows, b);
    return table(rows)(kind, a, b, c);
  }, p.first ?? '_root', true);
  if (ok) { p.start?.(it.movie, rows); it.box.style.visibility = ''; }
}
// The two buttons of the communicator button: HudButtonBarSocial.swf. Left the mail, right the friends, each with the number of new messages.
async function openSocial(x, y) {
  const it = menuBox('social', { left: x, top: y - 63 + 30, width: 120, height: 63 });
  if (!(await fill(it, 'HudButtonBarSocial.swf', (kind, a) => { if (kind === 'event' && BUTTONS[a]) setTimeout(() => { closeMenu(); press(a); }); return null; }, '_root.updateUnreadMessages_'))) return;
  it.movie.call('updateUnreadMessages_', 0); it.movie.call('updateGaqMessageCount_', 0); it.box.style.visibility = '';
}
addEventListener('pointerdown', (e) => { if (open.length && !e.composedPath().some((n) => n.id === 'gameDock' || n.id === 'socialWidget' || n.classList?.contains('hudMenu'))) closeMenu(); }, { capture: true });

// The original's compass showed in battles only: src/combat/battle.js.
// What the client told the windows about the player. The number of his battle class gives them their colour.
// Health and power: src/combat/vitals.js.
// The action bar: the first of its four slots is the weapon in hand, "Attack" (text 60026) with the weapon's own icon. The other three were for
// abilities still to come, and the four after them for consumables.
const EMPTY = { 'Is Empty': 1, 'Icon ID': 0, Name: '', 'Is Enabled': 0, 'Refresh Time Left': 0, 'Total Refresh Time': 0, Quantity: 0, 'Is Targeting': 0, 'Icon Tint Value': 0 };
const actionBar = () => { const x = inHand(), { left, total } = resting(); return [x ? { ...EMPTY, 'Is Empty': 0, 'Icon ID': x.icon, Name: label(60026), 'Is Enabled': 1, 'Refresh Time Left': Math.round(left * 1000), 'Total Refresh Time': left > 0 ? total * 1000 : 0 } : EMPTY, EMPTY, EMPTY, EMPTY]; };
const mine = table({ get 'BaseClient.AplActionBar'() { return actionBar(); }, 'BaseClient.GroupMemberData': [{ PlayerName: NAME, PlayerGuid: '1', get PlayerJobId() { return activeClass().id; }, get PlayerJobIconId() { return activeClass().icon; }, get PlayerJobRank() { return rankOf(activeClass()); }, get CurrentHitPoints() { return Math.round(vitals().health); }, MaxHitPoints: maxima.health, get CurrentMana() { return Math.round(vitals().power); }, MaxMana: maxima.power }],
  get 'BaseClient.QuickChatData'() { return quickChat(); } });
const facts = (kind, a, b, c) => (kind === 'lua' ? (/getCurBattleClassId|GetActiveProfileId/.test(a) ? String(activeClass().id) : null) : mine(kind, a, b, c));

const WINDOWS = {
  playerPanel: ['PlayerPanelWindowBattleClass.swf', 'updatePlayerName', () => ({ updatePlayerName: NAME, updatePlayerGuid: '1', ...Object.fromEntries(panel()), updateCoinsBalance: credits(), updateSCBalance: 0 })],
  topRightDock: ['TopRightDockWindow.swf', 'setIsClientMinimized', () => ({})],
  socialWidget: ['SocialWidgetWindow.swf', 'updateData', () => ({ updateData: 0 })],
  gameDock: ['GameDockWindow.swf', 'updateUnreadMessages', () => ({ updateUnreadMessages: 0, updateGaqMessageCount: 0 })],
};
// pick: runs what the prompt is about, when it is clicked
// act: uses the action slot of this number, the first being 0
export async function createHud(pick, show, doEmote, act = () => {}) {
  if (show) present = show;
  if (doEmote) emote = doEmote;
  emotesChanged = () => send('socialWidget', 'updateData', 0);
  const hud = document.getElementById('hud'), movies = {};
  let had = credits();
  whenTip((m, text) => { if (m.file !== 'ToolTipSystem.swf') tip(m, text); }); tipItems((id) => itemRows([id])[0]);
  storeHooks({ notice: (t, wrong) => (wrong ? sayError : say)(t), changed: (n) => { sayCredits(n - had); had = n; send('playerPanel', 'updateCoinsBalance', n); }, wishList: () => openProfile(5), help: (page) => howTo(page, true) });
  onTrouble((t) => ask(t));
  gameHooks({ say: sayError, howTo, optionsMenu: gameMenu }); tournamentHooks({ say: (t) => ask(t), profile: () => openProfile() });
  classHooks({ ask, act: (name) => emote(name), cards: () => launchGroup(CARDS) });
  onClass(() => { for (const [name, value] of panel()) send('playerPanel', name, value); send('playerPanel', 'setTheme', activeClass().id); movies.gameDock?.news('BaseClient.GroupMemberData'); });
  const on = (kind, a, b, c) => {
    if (a === 'SocialWidgetWindow:handleToggleSubMenu') setTimeout(() => { const r = document.getElementById('socialWidget').getBoundingClientRect(); if (open[0]?.id === 'ActionList') closeMenu(); else openMenu('ActionList', r.left + 90, r.top + 87); });
    if (kind === 'lua' && a === 'Ui.ClickedAbility') { if (Number(c) === 1) setTimeout(() => act(Number(b))); return null; }
    if (kind !== 'event') return facts(kind, a, b, c);
    if (a === 'OnInvokeEmoke') { setTimeout(() => doEmoteNumber(Number(b))); return null; }                    // spelled like that in the file
    const at = b != null && b !== '' && { OnCharacterButtonClicked: 'MainMenu', OnSocialButtonClicked: 'social' }[a];
    if (a === 'handleNextBattleClassClick') { setTimeout(nextClass); return null; }
    if (a === 'handleBattleClassWindowOpenClick') { setTimeout(() => { closeMenu(); toggle('classes', openClasses); }); return null; }
    setTimeout(() => {
      const again = open[0]?.id === at; closeMenu();
      if (!at) BUTTONS[a]?.(); else if (!again) { const r = document.getElementById('gameDock').getBoundingClientRect(); if (at === 'MainMenu') openMenu(at, r.left + Number(b) - 35, r.top + (Number(c) || 0)); else openSocial(r.left + Number(b), r.top - (Number(c) || 0)); }
    });
    return null;
  };
  function send(id, name, value) { movies[id]?.call(name, value); }
  await Promise.all([...Object.entries(WINDOWS).map(async ([id, [file, first, values]]) => {
    try {
      const m = movies[id] = await runMovie(document.getElementById(id), file, { on, scaled: false, things: id === 'gameDock' });   // the dock shows the weapon in hand
      m.pictured(); await m.until('_root.' + first);
      for (const [k, x] of Object.entries(values())) m.call(k, x);
      if (id === 'gameDock') { await m.tell('BaseClient.GroupMemberData'); await m.tell('BaseClient.AplActionBar'); for (const on of [onLook, onRest]) on(() => m.news('BaseClient.AplActionBar')); }
    } catch (e) { console.warn('HUD window failed', file, e); }
  }), runMovie(document.getElementById('prompt'), 'InteractionPromptWindow.swf', { scaled: false, on: (kind, a) => { if (kind === 'lua' && a === 'InteractionPromptWindow:startClosestInteraction') setTimeout(pick); return null; } })
    .then(async (m) => { await m.until('_root.instance1.handleContextUpdate'); prompt = m; shown = null; showPrompt(''); }).catch((e) => console.warn('prompt failed', e))]);

  onVitals(() => movies.gameDock?.news('BaseClient.GroupMemberData'));
  welcome();
  const full = () => { send('topRightDock', 'setIsClientMinimized', document.fullscreenElement ? 0 : 1); if (movieOf('options')) movieOf('options').call('setWindowed', document.fullscreenElement ? 1 : 0); };
  document.addEventListener('fullscreenchange', full); full();
  addEventListener('keydown', (e) => {
    if (typing() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'F10' && settings.f10) { e.preventDefault(); hud.classList.toggle('off'); }
    if ((e.code === 'Digit1' || e.code === 'Numpad1') && !anyOpen()) act(0);   // ActionBarSlot1: the keys of the original
    if (e.code === 'KeyM' && !anyOpen()) change({ muted: !settings.muted });
  });
  return { players: movies, send, ask, openOptions, press: (name) => BUTTONS[name]?.() };
}
