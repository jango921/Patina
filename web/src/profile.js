// The character profile: the game's own ProfileWindow.swf, with what its server used to send.
// Looks and wording follow a recording of the original (youtube FpRlB54Jmr4 at 4:40 to 5:00). Heroes, quotes, gear and wishes are kept in this browser.
// Not known, and therefore empty as for a new player: the trophies (the game's table of them is empty), the questions of the quizzes, and the words of all quotes but one.
import { saves } from './saves.js';
import { closeWindow, isOpen, openWindow } from './windows.js';
import { gameScores, launchGroup, played, topScores, feed, dropFeed, GAME_DATA } from './games.js';
import { credits, itemRows, openStore, shelfOf, toggleWish, wishes } from './store.js';
import { custom, mannequin, onLook, wearing } from './looks.js';
import { figure } from './portrait.js';

// Ids and pictures: SocialProfileLikesDefinitions.txt. The names are written as in the recording ("Grievous").
const HEROES = ['Rex', 'Aayla', 'Ahsoka', 'Amidala', 'Anakin', 'Cody', 'Grievous', 'Jar Jar', 'Kit Fisto', 'Mace Windu', 'Obi-Wan', 'Palpatine', 'Plo Koon', 'Yoda'].map((name, i) => [20 + i, 'Hero', name, 1905 + i]);
const QUOTES = [[16, 'Quote', 'General Grievous: "I wield great power, Jedi fool!"', 1693]];     // the other six had pictures 1691 to 1697
const LIKES = [...HEROES, ...QUOTES];
// SocialProfileReputationDefinitions.txt; how many people thought so came from other players
const REPUTATION = [[1, 'Cool', 1193], [2, 'Smart', 1196], [3, 'Happy', 1195], [4, 'Good', 1194]];

const PAGES = ['', 'mcInfoPage', 'mcWallPage', 'mcScoresPage', 'mcFriendsPage', 'mcGearPage', 'mcTrophyPage'];
const SOCIAL = 'BaseClient.SelectedSocialProfile';
const likes = () => { try { return { Hero: 0, Quote: 0, ...JSON.parse(saves.cwaLikes || '{}') }; } catch { return { Hero: 0, Quote: 0 }; } };

export function openProfile(me, first, { ask, press, table }) {
  let page = first, filter = 'All', scoresOf = 0, doll = null, movie = null;
  const guid = me.Guid;
  const gear = () => { const w = wearing(), on = { ...w.wear, ...(w.held === 'saber' ? { 7: w.saber[7], 8: w.saber[8] } : { 7: w.held }) }; return [1, 2, 3, 4, 7, 8].filter((s) => Number(on[s]) > 0).map((s) => ({ Slot: s, ItemId: Number(on[s]) })); };
  let known = null;                                       // the items that are shown, each always in the same row: the window remembers where each one is
  const items = () => { known ??= []; for (const id of [...gear().map((x) => x.ItemId), ...wishes()]) if (!known.includes(id)) known.push(id); return itemRows(known); };
  const TABLES = {
    'BaseClient.PlayerInfo': () => [{ ...me, NumCoins: credits(), Race: custom?.races[wearing().race].name }],
    [SOCIAL]: () => { const top = played()[0]; return [{ ...me, MostPlayedMiniGameId: top?.id ?? 0, MostPlayedMiniGameName: top?.name ?? 'N/A' }]; },
    [SOCIAL + '.Likes']: () => { const mine = likes(); return LIKES.map(([Id, TypeKey, Description, Icon]) => ({ Id, TypeKey, Description, Icon, Selected: +(mine[TypeKey] === Id) })); },
    [SOCIAL + '.Reputation']: () => REPUTATION.map(([Id, Name, Icon]) => ({ Id, Name, Icon, Value: 0, Selected: 0 })),
    [SOCIAL + '.Statistics']: () => [{ Type: 'AchievementScoreTotal', Value: 0 }],
    [SOCIAL + '.Gear']: gear,
    [SOCIAL + '.WishList']: () => wishes().map((ItemId) => ({ ItemId })), 'BaseClient.MySocialProfile.WishList': () => wishes().map((ItemId) => ({ ItemId })),
    [SOCIAL + '.TopGameGroupScores']: gameScores,
    [SOCIAL + '.Wall']: () => feed().filter((x) => filter === 'All' || x.EventType === filter),
    'BaseClient.GameTopScores': () => topScores(scoresOf), 'BaseClient.MiniGameData': GAME_DATA, 'BaseClient.AllItemDefinitions': items,
  };
  const later = (f) => { setTimeout(() => { if (movie && !movie.closed) f(movie); }); return null; };
  const wishChanged = () => { for (const t of ['BaseClient.AllItemDefinitions', SOCIAL + '.WishList', 'BaseClient.MySocialProfile.WishList']) movie.news(t); };
  const LUA = {
    'Ui.GetPlayerGuid': () => guid, 'ProfileWindow:convertLastOnline': () => '', 'Ui.IsRunningOnMac': () => null,
    'InventoryScreen.GetItemDefinitionIndex': (id) => items().findIndex((x) => String(x['Item Definition Id']) === String(id)),
    'ProfileWindow:setProfilePageNumber': (n) => later(() => show(Number(n))),
    'ProfileWindow:hide': () => later(() => closeWindow('profile')), 'SocialHandler:hideProfile': () => later(() => closeWindow('profile')),
    'SocialWrapper:UpdateLike': (id, on) => later((m) => {
      const like = LIKES.find((l) => l[0] === Number(id)), chosen = on === true || on === 'true' || on === 1 || on === '1';
      if (like && chosen) saves.cwaLikes = JSON.stringify({ ...likes(), [like[1]]: like[0] });
      if (chosen) m.news(SOCIAL + '.Likes');              // also when there was no other to choose: puts the old one back
    }),
    'SocialHandler:addToWishlist': (id) => later(() => { toggleWish(Number(id), true); wishChanged(); }), 'SocialHandler:removeFromWishlist': (id) => later(() => { toggleWish(Number(id), false); wishChanged(); }),
    'SocialHandler:gotoItemId': (id) => { setTimeout(async () => { closeWindow('profile'); const at = await shelfOf(Number(id)); openStore(...(at ?? ['Wearables Shop']), Number(id)); }); return null; },
    'SocialHandler:gotoCategoryId': () => { setTimeout(() => { closeWindow('profile'); openStore(); }); return null; },
    'SocialHandler:createMiniGameGroup': (id) => { setTimeout(() => { closeWindow('profile'); launchGroup(Number(id)); }); return null; },
    'SocialHandler:visitHouse': () => { setTimeout(() => { closeWindow('profile'); press('OnHouseButtonClicked'); }); return null; },
    'SocialHandler:openQuizSelectMenu': () => later(() => ask('The quizzes were kept on the game servers, which have closed.')),
    'SocialWrapper:TagWall': () => later(() => ask('The messages for the wall were kept on the game servers, which have closed.')),
    'SocialWrapper:SetWallFilterType': (type) => { filter = !type || /all/i.test(type) ? 'All' : type; return later((m) => m.news(SOCIAL + '.Wall')); },
    'SocialWrapper:DeleteWallEvent': (id) => { dropFeed(id); return later((m) => m.news(SOCIAL + '.Wall')); },
    'SocialWrapper:RequestGameTopScores': (id) => { scoresOf = Number(id); return later((m) => m.news('BaseClient.GameTopScores')); },
  };
  const show = (n) => { page = n; movie.callOn('_root.instance1.mcProfilePageManager', 'handleSetCurrentPage', PAGES[n]); };
  let look = () => {};
  watching.add(look = () => { if (movie && !movie.closed) { doll?.renew(); for (const t of [SOCIAL + '.Gear', 'BaseClient.AllItemDefinitions']) movie.news(t); } });
  return openWindow('profile', { file: 'ProfileWindow.swf', w: 800, h: 600, size: 'own', until: '_root.instance1.mcProfilePageManager',
    closed() { doll?.close(); watching.delete(look); },
    on(kind, a, b, c) {
      if (kind === 'lua') return LUA[a]?.(b, c) ?? null;
      return ['rows', 'data', 'find'].includes(kind) && TABLES[a] ? table({ [a]: TABLES[a]() })(kind, a, b, c) : table({})(kind, a, b, c);
    },
    async ready(m) {
      movie = m; await m.tell('BaseClient.PlayerInfo'); await m.tell(SOCIAL); m.callOn('_root.instance1', 'onResize'); show(page);
      if (!m.closed && isOpen('profile')) doll = figure(m, () => mannequin());
    } });
}
const watching = new Set(); onLook(() => watching.forEach((f) => f()));
