// What lies over a Lightsaber Duel: the original LightsaberDuel.swf, which reads its tables by the names of their columns, and the client's own messages (NotificationSystem.swf).
import { runMovie } from '../windows.js';
import { hide, show } from '../messages.js';
import { label } from '../text.js';

const SPLIT = '|', NOW = { waiting: 1, current: 2, right: 3 };
export async function createHud({ me, names, memory }) {
  const box = document.createElement('div'); box.className = 'tdhud'; document.body.append(box);
  const players = names.map((name) => ({ name, points: 0, sets: 0, at: 0 })); let keys = [], set = 1, special = false, hidden = false, learn = null;
  const T = 'LightsaberDuel.', moves = (i) => keys.map((k, n) => ({ Code: k, State: n < players[i].at ? NOW.right : n === players[i].at ? NOW.current : NOW.waiting }));
  const TABLES = {
    Game: () => [{ 'Current Set': set, 'Current Round': set, 'Round Count': 2, 'Round is Special': special ? 1 : 0, 'Round Time': 0, 'Game Time Left': 0, 'Memory Challenge Active': memory ? 1 : 0, 'Max Force Points': 0, 'Win Score': 2 }],
    Players: () => players.map((p) => ({ Name: p.name, Score: p.points, 'Sets Won': p.sets, 'Combo Bar': 0, 'Force Points': 0, 'Score Multiplier': 1 })),
    PlayerOneMoves: () => moves(0), PlayerTwoMoves: () => moves(1), PlayerOneForcePowers: () => [], PlayerTwoForcePowers: () => [], ForcePowers: () => [],
  };
  // this film is handed whole tables: the names of the columns, then the rows
  const news = (...t) => { for (const x of t) { const name = x.replace(T, ''), rows = TABLES[name]?.(); if (!rows || !movie || movie.closed) continue; const keys = Object.keys(rows[0] ?? {}); movie.call('setDataSourceData', T + name, rows.length ? keys.join(SPLIT) + '#endheader#' + rows.map((r) => keys.map((k) => String(r[k]).replaceAll(SPLIT, ' ')).join(SPLIT)).join('~~') : '', rows.length); } };
  let movie = null; movie = await runMovie(box, 'LightsaberDuel.swf', { scaled: false, command() {}, on(kind, a, b) { if (kind === 'event' && a === 'requestDataSourceUpdate') setTimeout(() => news(b)); return null; } });
  await movie.until('_root.onGameStart');
  const board = (i) => (i ? 'PlayerTwoMoves' : 'PlayerOneMoves');
  const middle = (text, id = 'MinigameIntroduction') => show('MinigameIntroduction', { relativepos: 1, x: 0.5, y: 0.5, text }, id), loud = (text) => show('Exclamation', { relativepos: 1, x: 0.5, y: 0.5, duration: 2.5, isQueued: 1, text }, 'Exclamation');
  const note = (key, type = 'MinigameIntroduction') => show(type, { x: 0.5, y: 0.5, relativepos: 1, offsetSideY: 'bottom', offsetY: -150, duration: 1, xScale: 70, yScale: 70, text: label(key).toUpperCase() }, 'MemoryModeMsg');
  const cover = () => { hidden = true; movie.call('OnHidePlayerKeys'); };
  box.style.visibility = 'hidden';                        // the entrances are seen without it
  return {
    movie,
    pressKey: (on) => (on ? middle(label('ui_mgLd_PressKey'), 'LightsaberDuelClickToStart') : hide('LightsaberDuelClickToStart')),
    waiting: (on) => (on ? middle(label('ui_mgLd_Waiting'), 'LightsaberDuelWaitingOnPlayers') : hide('LightsaberDuelWaitingOnPlayers')),
    enter: (name) => show('MinigameBoss', { text: name, x: 0.5, y: 0.75, relativepos: 1, duration: 2 }, 'MinigameBoss'),
    begin() { box.style.visibility = ''; Object.assign(players[0], { points: 0, sets: 0, at: 0 }); Object.assign(players[1], { points: 0, sets: 0, at: 0 }); keys = []; set = 1; news('Game', 'Players', 'PlayerOneMoves', 'PlayerTwoMoves'); movie.call('onGameStart', me); },
    set(n) { set = n; players.forEach((p) => { p.points = 0; }); keys = []; news('Game', 'Players', 'PlayerOneMoves', 'PlayerTwoMoves'); movie.call('onRoundReady', n, 2); },
    bout(list, combo) {
      keys = list; special = combo; players.forEach((p) => { p.at = 0; }); movie.call('onRoundStart', combo ? 1 : 0); news('Game', 'PlayerOneMoves', 'PlayerTwoMoves'); clearTimeout(learn); hidden = false;
      if (memory) { movie.call('OnShowPlayerKeys'); note('ui_lsd_memorize_your_keys'); learn = setTimeout(() => { note('ui_lsd_go'); cover(); }, 2000); }
    },
    key(i, ok, at) {
      players[i].at = at; news(board(i)); movie.call(i === me ? 'onPlayerInput' : 'onEnemyInput', String(ok)); if (i !== me || !memory) return;
      if (!ok) { clearTimeout(learn); hidden = false; movie.call('OnShowPlayerKeys'); note('ui_lsd_wrong_key', 'MinigameBoss'); } else if (!hidden) { clearTimeout(learn); cover(); }
    },
    over(winner, points) { clearTimeout(learn); if (memory) { hide('MemoryModeMsg'); movie.call('OnShowPlayerKeys'); } points?.forEach((n, i) => { players[i].points = n; }); news('Players'); movie.call('onRoundOver', winner === null ? -1 : winner + 1, winner === null ? 0 : 1); },
    setOver(winner, sets) { sets.forEach((n, i) => { players[i].sets = n; }); news('Players'); loud(`${names[winner]} ${label('ui_mgLd_WinRd')}`); },
    gameOver(winner, failed) { loud(failed ? label('ui_mgLd_ChallengeFailed') : `${names[winner]} ${label('ui_mgLd_WinGame')}`); },
    quiet() { for (const id of ['LightsaberDuelClickToStart', 'LightsaberDuelWaitingOnPlayers', 'MinigameBoss', 'MemoryModeMsg', 'Exclamation']) hide(id); },
    remove() { clearTimeout(learn); this.quiet(); movie.remove(); box.remove(); },
  };
}
