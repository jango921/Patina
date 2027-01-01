// What a gun does when it is fired: effect, sounds, moment and muzzle, all from the weapon's own .adr.
//   section 3   effects of its own (number -> particle file)      section 10  sounds per animation, with [start, end]
//   section 11  effects per animation, with [start, end]          section 12  "action points": the moment of the shot in the attack
// Z6 and Mandalorian Repeater carry effect and sound in the attack itself. All others carry them in their flourishes; from there we take
// WHICH effect and sounds, and fire them at the attack's action point.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { records, text, readSounds } from './adr-sounds.mjs';
import { loadGR2 } from './gr2.mjs';

const EX = join(import.meta.dirname, '../extracted');
const GR2 = new Map(readdirSync(join(EX, 'gr2')).map((f) => [f.toLowerCase(), f]));
const FX = new Map([...readFileSync(join(EX, 'xml/ActorParticleEmitterDefinitions.xml'), 'latin1').matchAll(/<EffectDefinition ([^>]*)\/>/g)]
  .map(([, s]) => { const a = Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]])); return [+a.id, { file: a.definitionName, up: +(a.offsetY ?? 0) }]; }));
// Models without an action point of their own get that of their class. The one-shot hip guns have none anywhere: they kick from the first picture on, so they
// fire there (ours). The bows' own point (0.418) comes after string and arrow have shot forward (0.31) and the bow has turned away: they let go with the string (ours).
const MOMENT = { blasterrifle: 0.025, longrifle: 0.042, pistol: 0.128, heavyshouldergun: 0.41, bow: 0.31, heavyhipgun: 1.4, heavyhipgunoneshot: 0 };
// Silent in their .adr; the game's combat effects for them name these sounds (PFX_CMBT_MuzzleFlash_BlasterRifle_B1/B2, PFX_MuzzleFlash_purple_big_HeavyHipGun02).
const SOUND = { wield_blasterrifle_b1: 5109, wield_blasterrifle_b2: 5891, wield_heavyhipgun_heavyhipgun02: 5386 };
// Its files name neither effect nor sound: it borrows those of the Balnab rifle, the plain red long rifle (ours).
const LIKE = { wield_longrifle_quarrenrifle: 'Wield_LongRifle_BalnabRifle.adr' };
// The server decided how often one could shoot, and that is lost. A second between shots is ours.
const REST = 1;
// The original attacked with the gun already up, and its moments are counted from there: at them the barrel points straight ahead. Ours hangs at rest, up to
// 40 degrees aside, so it is raised first, this long (ours).
const RAISE = 0.12;

const parts = (b, r) => records(b, r[1], r[2]) ?? [];
const num = (b, r) => (r && r[2] - r[1] === 4 ? +b.readFloatBE(r[1]).toFixed(3) : 0);
function perAnimation(b, section) {
  const out = {};
  for (const a of section) {
    const p = parts(b, a), name = p.find((r) => r[0] === 2); if (a[0] !== 1 || !name) continue;
    for (const e of p.filter((r) => r[0] === 1)) {
      const f = parts(b, e), id = f.find((r) => r[0] === 5); if (!id) continue;
      const times = f.filter((r) => r[0] === 1).map((r) => { const t = parts(b, r), end = t.find((x) => x[0] === 2); return [num(b, t.find((x) => x[0] === 1)), end ? num(b, end) : null]; });
      (out[text(b, name).toLowerCase()] ??= []).push({ id: b.readUIntBE(id[1], id[2] - id[1]), times: times.length ? times : [[0, null]] });
    }
  }
  return out;
}

export function shotOf(path, attack) {
  const name = path.split('/').pop().slice(0, -4).toLowerCase();
  if (LIKE[name]) return { ...shotOf(join(EX, 'adr', LIKE[name]), attack), from: muzzle(path, attack) };
  const b = readFileSync(path), top = records(b, 0, b.length), section = (n) => { const s = top.find((r) => r[0] === n); return s ? parts(b, s) : []; };
  const own = new Map();
  const dig = (list) => { for (const r of list) { if (r[0] !== 1 && r[0] !== 2) continue; const p = parts(b, r), id = p.find((x) => x[0] === 1), file = p.find((x) => x[0] === 10); if (id && file && id[2] - id[1] === 2) own.set(b.readUInt16BE(id[1]), { file: text(b, file), up: 0 }); else dig(p); } };
  dig(section(3));
  const fx = perAnimation(b, section(11)), heard = perAnimation(b, section(10)), com = `com_${attack}_attack1`;
  const moments = {};
  for (const a of section(12)) { const p = parts(b, a), n = p.find((r) => r[0] === 2), t = p.filter((r) => r[0] === 1).flatMap((r) => parts(b, r)).map((r) => parts(b, r)[1]).find(Boolean); if (n && t) moments[text(b, n).toLowerCase()] = num(b, t); }
  const effect = (id) => own.get(id) ?? FX.get(id) ?? null, long = attack === 'heavyhipgun';
  const clip = fx[com] ? com : [`loc_${attack}_flourishpack1_move1`, ...Object.keys(fx).filter((n) => /flourishpack1_move1$/.test(n))].find((n) => fx[n]);
  if (!clip) return null;
  const { id, times: [[start, end]] } = fx[clip][0], e = effect(id); if (!e) throw new Error('no effect ' + id + ' for ' + name);
  const at = clip === com ? start : (attack !== 'bow' && moments[com]) || MOMENT[attack], out = { fx: e.file, from: muzzle(path, attack), at };
  if (e.up) out.from = [out.from[0], +(out.from[1] + e.up).toFixed(4), out.from[2]];
  if (long) {                                            // held down: from ... to, and its sounds likewise
    out.to = clip === com ? null : +(end - start + at).toFixed(3);
    if (clip === com) out.lead = RAISE;
    out.sounds = (heard[clip] ?? []).map((s) => { const [[a, z]] = s.times; return { id: s.id, at: +(a - start + at).toFixed(3), ...(z != null && { to: +(z - start + at).toFixed(3) }) }; });
  } else {                                               // the sound belonging to the first shot of the flourish; it is marked up to 0.1 s ahead of the bolt
    const near = (heard[clip] ?? []).filter((s) => s.times.length === fx[clip][0].times.length || s.times.some(([a]) => Math.abs(a - start) < 0.15)).filter((s) => !/bow/.test(attack) || s.times.some(([a, z]) => z == null && Math.abs(a - start) < 0.15));
    out.sounds = near.map((s) => ({ id: s.id, at }));
    if (attack !== 'heavyshouldergun' && attack !== 'bow') Object.assign(out, { rest: REST, lead: RAISE });      // those two take longer than that anyway
  }
  if (!out.sounds.length && SOUND[name]) out.sounds = [{ id: SOUND[name], at }];
  return out;
}

// Where the shot leaves: the bone "muzzle" of the gun's little rig, which stands straight ahead (+z) in every one. The bows have none: their grip.
function muzzle(path, attack) {
  const { files } = readSounds(path);
  for (const n of [`com_${attack}_attack1`, 'loc_stand']) {
    const f = files[n] && GR2.get(files[n] + '.gr2'); if (!f) continue;
    const bone = loadGR2(join(EX, 'gr2', f)).root.Skeletons?.[0]?.Bones?.find((x) => /(^|_)muzzle$/i.test(x.Name));
    if (bone) return bone.Transform.position.map((v) => +v.toFixed(4));
  }
  return [0, 0, 0];
}
