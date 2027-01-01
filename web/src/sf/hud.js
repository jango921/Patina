// The original in-game HUD of Starfighter (Starfighter.swf). It asks for tables the client used to fill; they are made here from the running battle.
import { runMovie } from '../windows.js';

const MODEL = '_global.models.StarfighterModel.m_instance';                  // the film's own store of values; it tells the gauges
export async function createHud({ state, faces = {} }) {
  const box = document.createElement('div'); box.className = 'tdhud'; document.body.append(box);
  const movie = await runMovie(box, 'Starfighter.swf', { scaled: false, command() {} });
  await movie.until('_root.clickToStartEnd'); movie.call('clickToStartEnd');      // it begins in cinematic mode, with everything hidden
  await movie.until(MODEL);
  const corners = () => { for (const part of ['mcPrimaryPanel', 'mcStatsView', 'mcMessageView', 'mcBossPanel']) movie.callOn('_root.' + part, 'swfResize'); };          // each gauge finds its corner
  const later = () => setTimeout(() => { if (!movie.closed) corners(); }, 250); addEventListener('resize', later); corners(); later();
  const told = {}, tell = (name, v) => { if (told[name] !== v) { told[name] = v; movie.callOn(MODEL, name, v); } };
  let age = 0, marked = 0;
  return {
    movie,
    talk(who, text) { movie.call('setMessageData', who, text, faces[who] ?? 0); },
    streak(ms) { movie.call('setKillStreakTimer', ms); }, double(ms) { movie.call('setMultiplierTimer', ms); },
    call: (...a) => movie.call(...a), film(on) { movie.call(on ? '__onCinematicModeOn' : '__onCinematicModeOff'); },
    update(dt) {
      if ((age += dt) < 0.06) return; age = 0; const { battle: b, score, boss, marks } = state();
      tell('setShield', +Math.max(0, b.shield).toFixed(3)); tell('setBoost', +b.reserve.toFixed(2)); tell('setScore', Math.round(score)); tell('setLives', b.lives); tell('setSecondaryFire', b.rocket <= 0); tell('setKillStreak', b.streak); tell('addMultiplier', b.worth);
      const bar = boss ? boss.name + boss.health.toFixed(3) : ''; if (told.boss !== bar) { told.boss = bar; movie.callOn(MODEL, '_handleSetBossData', { data: boss ? [{ Name: boss.name, Health: +boss.health.toFixed(3) }] : [] }); }
      if (!marks.length && marked) movie.call('removeAllEntities'); marks.forEach((m, i) => movie.call('setEntitiesDataItem', String(m.id), m.friend ? 2 : 1, m.x.toFixed(4) + ' ' + m.y.toFixed(4), Math.round(m.far), i, marks.length)); marked = marks.length;
    },
    remove() { removeEventListener('resize', later); movie.remove(); box.remove(); },
  };
}

// GOOD, GREAT, IMPRESSIVE and AMAZING! are the game's own notice, with its burst and streamers (EpicExclamation.swf). It takes itself away after its 84 frames.
export async function createCheer() {
  // the file also plays a sample of itself ("default") once when it is loaded; unseen, as the box starts clear. The player shows itself in a box that is only `hidden`.
  const W = 800, H = 600, box = document.createElement('div'); box.className = 'sfcheer'; box.style.cssText = `position:fixed;left:0;top:0;z-index:24;pointer-events:none;opacity:0;width:${W}px;height:${H}px;transform-origin:0 0`; document.body.append(box);
  const movie = await runMovie(box, 'EpicExclamation.swf', { scaled: false }); if (movie.player) movie.player.style.cssText = 'width:100%;height:100%;display:block'; let left = 0, nth = 0;
  return {
    get on() { return left > 0; },
    // each under a name of its own: the one before may still be there
    show(text) { const name = 'cheer' + ++nth, it = '_root.' + name; movie.attach('EpicExclamation', name); movie.set(it + '.m_Data', 'text', text); movie.set(it, '_x', W / 2); movie.set(it, '_y', H / 2); left = 3; },
    // x, y: where on the screen, in pixels; as large beside the picture as in the recordings
    update(dt, x, y) { if (left <= 0) return; left -= dt; const k = innerHeight / 870; box.style.opacity = left > 0 && x !== null ? 1 : 0; if (x !== null) box.style.transform = `translate(${x - W / 2 * k}px,${y - H / 2 * k}px) scale(${k})`; },
    clear() { left = 0; box.style.opacity = 0; }, remove() { movie.remove(); box.remove(); },
  };
}
