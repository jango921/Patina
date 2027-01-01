// What lies over a speeder bike race: the original speeders_hud_bbe.swf (time, lap, place, map, speed, boosts, wrong way, countdown, results), which reads one table, and the client's own messages.
// Before it, the original VehicleSelect.swf.
import { runMovie } from '../windows.js';
import { hide, show } from '../messages.js';
import { label } from '../text.js';

const TABLE = 'BaseClient.SpeederRaceProcessor.RaceStats', ORANGE = '0xFFB400';
// What a film tells the client comes as name("a","b")
const told = (f) => ({ command(kind, text) { const m = /^(\w+)\((.*)\)$/s.exec(String(text)); if (m) f(m[1], [...m[2].matchAll(/"((?:[^"]|"")*)"/g)].map((x) => x[1].replaceAll('""', '"'))); else f(kind, []); }, on(kind, a, ...more) { if (kind === 'event') f(a, more); return null; } });
const rows = (list) => { const keys = Object.keys(list[0] ?? {}); return list.length ? keys.join('|') + '#endheader#' + list.map((r) => keys.map((k) => String(r[k]).replaceAll('|', ' ')).join('|')).join('~~') : ''; };

// track: 1 to 6, the number of its map. full: the speed (m/s) at which the gauge is full
export async function createHud({ track, laps, full, onClose }) {
  const box = document.createElement('div'); box.className = 'tdhud'; document.body.append(box); let on = false, done = false, movie = null, last = [];
  const news = () => { if (movie && !movie.closed) movie.call('setDataSourceData', TABLE, rows(last), last.length); };
  movie = await runMovie(box, 'speeders_hud_bbe.swf', { scaled: false, ...told((name, [a]) => { if (name === 'onCloseResultsScreen') onClose(); else if (name === 'requestDataSourceUpdate' && a === TABLE) setTimeout(news); }) });
  await movie.until('_root.showHud'); movie.call('hideHud'); movie.call('hideCountdown'); const sent = {}, tell = (name, v) => { if (sent[name] !== v) { sent[name] = v; movie.call(name, v); } }; let age = 0;
  const lap = (n) => show('Text', { text: `${label('ui_sbr_Lap')} ${n}`, x: 0.5, y: 0.5, relativepos: 1, fontSize: 65, fontColor: ORANGE, textWidth: 500, duration: 3 }, 'SpeederLap');
  return {
    movie, lap,
    countdown(yes) { movie.call(yes ? 'showCountdown' : 'hideCountdown'); }, hold(yes) { movie.call(yes ? 'pauseCountdown' : 'unPauseCountdown'); },
    begin(me) { on = true; done = false; box.style.pointerEvents = ''; for (const k of Object.keys(sent)) delete sent[k]; movie.call('showHud', me); movie.call('setMap', track); movie.call('setTotalLaps', laps); tell('setSuperBoosting', 0); tell('setBoosts', 0); tell('setWrongWay', 0); },
    hit() { movie.call('onCollision'); }, wrong(yes) { tell('setWrongWay', yes ? 1 : 0); },
    update(dt, me, racers, time) {
      if (!on || done) return; tell('setSpeed', +(Math.abs(me.v) / full).toFixed(2)); tell('setCurrentLap', me.lap); tell('setBoosts', me.step === 0 && me.chain === 4 ? 0 : me.chain); tell('setSuperBoosting', me.super ? 1 : 0);
      if ((age += dt) < 0.1) return; age = 0; this.table(racers, time); },
    table(racers, time) { last = racers.map((r) => ({ Guid: r.id, Name: r.name, Position: r.place - 1, RaceTime: +(r.end ?? time).toFixed(2), MiniMapX: +r.x.toFixed(1), MiniMapZ: +r.z.toFixed(1), Finished: r.end !== null ? 1 : 0 })); news(); },
    off() { on = false; box.style.pointerEvents = ''; movie.call('hideHud'); hide('SpeederLap'); },
    results(list) { done = true; hide('SpeederLap'); last = list.map(({ r, time }, i) => ({ Guid: r.id, Name: r.name, Position: i, RaceTime: +time.toFixed(2), MiniMapX: 0, MiniMapZ: 0, Finished: 1 })); news(); movie.call('showResultsScreen'); box.style.pointerEvents = 'auto'; },
    remove() { on = false; hide('SpeederLap'); movie.remove(); box.remove(); },
  };
}

// Which of the twelve? pick(i) is called once; look(i, film) shows one in the window.
export async function chooseBike(bikes, { look, pick }) {
  const box = document.createElement('div'); box.className = 'tdhud srpick'; Object.assign(box.style, { inset: 'auto', left: 'calc(50% - 400px)', top: 'calc(50% - 300px)', width: '800px', height: '600px', pointerEvents: 'auto' }); document.body.append(box); let done = false;
  const movie = await runMovie(box, 'VehicleSelect.swf', { scaled: false, words: true, ...told((name, a) => { if (name === 'set3dModel') setTimeout(() => look(Number(a[1]), movie)); else if (name === 'selectVehicle' && !done) { done = true; setTimeout(() => pick(Number(a[0]))); } }) });
  await movie.until('_root.setData'); movie.set('_root.instance1.mc3dCanvas', '_alpha', 0); movie.call('setData', rows(bikes.map((b, i) => ({ 'Item Guid': i, Name: b.name, 'Config ID': i + 1, 'Model ID': i, 'Texture Alias': '' }))));
  return { movie, remove() { movie.remove(); box.remove(); } };
}
