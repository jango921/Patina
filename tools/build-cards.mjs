// Card Assault: everything src/cards/ needs, out of the game's own files. node tools/build-cards.mjs [data] [pictures] [sounds]
//   web/assets/cards/cards.json     the cards, decks, opponents and stages        web/assets/cards/<card>.webp   their faces without words
//   web/assets/cards/{back,gem-*,sign-*,face-*,credits,victory}.webp                                  web/assets/audio-cards.json    the sounds
// The names, numbers and abilities of the cards were in the card game's own client, which is lost. What films of the game and the pack's pictures still show was written down in
// tools/local/cards.mjs, with much of ours where the original is lost (the file says what is whose); without that file this tool makes nothing, and the game does not appear in the portal.
// The frames are the real ones: the start screens of the campaign stages (icon_image_startScreen_*) each show a card without words, lying a little turned. They are
// laid straight; what a frame has on it (numbers, gems, picture) is taken off by laying several over each other, and a card without a start screen gets its picture put in.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { trimPictures } from './build-pictures.mjs';

const ROOT = join(import.meta.dirname, '..'), EX = join(ROOT, 'extracted'), OUT = join(ROOT, 'web/assets/cards'), TABLE = join(import.meta.dirname, 'local/cards.mjs');
if (!existsSync(TABLE)) { console.log('tools/local/cards.mjs is missing: no Card Assault.'); process.exit(0); }
const { BONUS, CARDS, DECKS, FOES, LESSON, SAYS, SERIES } = await import(TABLE), parts = process.argv.slice(2), want = (p) => !parts.length || parts.includes(p);
mkdirSync(OUT, { recursive: true });
const TEXT = JSON.parse(readFileSync(join(ROOT, 'client_original/decoded/texts.json'))).ids, byId = new Map(CARDS.map((c) => [c.id, c]));
const names = readdirSync(join(EX, 'dds')), shown = Object.fromEntries(names.filter((f) => /^icon_image_startScreen_\d\d/.test(f)).map((f) => ['s' + f.slice(23, 25), f]));
const picture = new Map(readFileSync(join(EX, 'txt/Images.txt'), 'latin1').split('\n').map((l) => l.split('^')).filter((l) => l[1]).map((l) => [l[1].trim(), Number(l[0])]));

// "clone3 b1,3": the cards of a deck, each with how many
const deck = (s) => s.split(' ').map((x) => { const [, id, n] = /^(.+?),?(\d)$/.exec(x) ?? []; if (!byId.has(id)) throw new Error('no card ' + x); return [id, Number(n)]; });
if (want('data')) {
  const decks = Object.fromEntries(Object.entries(DECKS).map(([k, d]) => { const list = deck(d.cards), n = list.reduce((a, [, x]) => a + x, 0); if (n !== 40 || list.some(([, x]) => x > 3)) throw new Error(`deck ${k}: ${n} cards`); return [k, { name: d.name ?? null, cards: list }]; }));
  const series = SERIES.map(({ text, image, stages, label, ...s }) => ({ ...s, name: TEXT[label], stages: stages.map(([foe, prize, start], i) => { const [t, d] = text(i), file = shown[byId.get(prize)?.art] ?? null; if (!file || !TEXT[t]) throw new Error('stage ' + t);
    return { short: `${s.id}${String(i + 1).padStart(2, '0')}`, node: `node_stage${String(i + 1).padStart(2, '0')}`, foe, prize, start, title: TEXT[t], text: TEXT[d], icon: image ? image(i) : picture.get(file) }; }) }));
  for (const s of series) for (const x of s.stages) if (!decks[x.foe] || !FOES[x.foe] || !x.icon) throw new Error('stage ' + x.short);
  writeFileSync(join(OUT, 'cards.json'), JSON.stringify({ cards: Object.fromEntries(CARDS.map(({ id, art, ...c }) => [id, { ...c, ...(!shown[art] && { bare: 1 }) }])), decks, foes: Object.fromEntries(Object.entries(FOES).map(([k, [name]]) => [k, name])), series, bonus: BONUS, says: SAYS, lesson: LESSON, portal: { campaign: [TEXT[51940], 5928], decks: [TEXT[51941], 5929] },
    ends: Object.fromEntries([51978, 51979, 51980, 51981, 51982].map((n, i) => [['turns', 'margin', 'played', 'heroes', 'best'][i], TEXT[n]])) }));
  console.log(`${CARDS.length} cards, ${series.map((s) => s.stages.length).join(' + ')} stages`);
}

if (want('pictures')) {
  const TMP = mkdtempSync(join(tmpdir(), 'cards-')), t = (n) => join(TMP, n + '.png'), dds = (n) => join(EX, 'dds', n + (n.endsWith('.dds') ? '' : '.dds')), run = (args) => new Promise((ok, no) => execFile('magick', args.map(String), (e, _, err) => (e ? no(new Error(err.slice(0, 500))) : ok())));
  const all = async (list, f) => { const q = [...list]; await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = q.shift()) !== undefined;) await f(x); })); };
  const W = 500, H = 700;
  // Corners of the front card on the first start screen; on the others it lies this much further right and down.
  const CORNERS = [[128, 19.5, 0, 0], [368, 27.5, W, 0], [355, 231, W, H], [112, 223, 0, H]];
  const OFF = { s02: [-12, -1], s04: [-1, -2], s05: [2, 3], s06: [-4, -2], s07: [13, 3], s08: [4, 4], s09: [1, 4], s10: [5, 1], s11: [5, 0], s12: [3, -1], s13: [5, 1], s14: [4, 1], s15: [4, 3], s16: [3, 1], s17: [2, 3], s18: [5, 3], s19: [4, -2], s20: [4, 2], s21: [2, -1], s22: [2, 2], s23: [2, -1], s24: [0, -1], s25: [9, 3], s26: [5, -1], s27: [3, -1], s28: [5, 1], s29: [2, 0], s30: [2, -1], s31: [7, 3], s32: [3, 2] };
  try {
    await all(Object.keys(shown), (k) => { const [dx, dy] = OFF[k] ?? (Number(k.slice(1)) >= 40 ? [0, 1] : [0, 0]);
      return run([dds(shown[k]), '-alpha', 'off', '-virtual-pixel', 'black', '-filter', 'Lanczos', '-define', `distort:viewport=${W}x${H}+0+0`, '-distort', 'Perspective', CORNERS.map(([x, y, u, v]) => `${x + dx},${y + dy} ${u},${v}`).join(' '), '+repage', t(k)]); });
    const faces = (f, kind) => CARDS.filter((c) => c.f === f && c.kind === kind && shown[c.art]).map((c) => c.art), units = CARDS.filter((c) => c.kind === 'unit' && shown[c.art]).map((c) => c.art);
    // the two six-sided plates without their numbers: the darkest of all, as the numbers are white
    const HEX = { att: [14, 124, 92, 106], def: [14, 228, 92, 106] };
    await Promise.all(Object.entries(HEX).map(([k, [x, y, w, h]]) => run([...units.map((a) => t(a)), '-crop', `${w}x${h}+${x}+${y}`, '+repage', '-evaluate-sequence', 'Min', '-brightness-contrast', '12x8',
      '(', '-size', `${w}x${h}`, 'xc:none', '-fill', k === 'att' ? '#d8222c' : '#55b81c', '-draw', 'polygon 45,24 68,38 68,67 45,81 22,67 22,38', '-blur', '0x3', ')', '-compose', 'over', '-composite',
      '(', '-size', `${w}x${h}`, 'xc:black', '-fill', 'white', '-draw', 'polygon 45,1 88,25 88,79 45,104 2,79 2,25', '-blur', '0x1.2', ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', t(k)])));
    // the gems, each cut from one card, and the clean strip they lie on
    const GEM = { r: ['s01', 186], y: ['s01', 249], g: ['s09', 186], b: ['s09', 249] };
    await Promise.all(Object.entries(GEM).map(([k, [a, x]]) => run([t(a), '-crop', `64x64+${x}+598`, '+repage', '(', '-size', '64x64', 'xc:black', '-fill', 'white', '-draw', 'polygon 32,2 60,12 57,42 33,58 8,42 5,12', '-blur', '0x1.5', ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', t('gem-' + k)])));
    for (const k of 'rygb') await run([t('gem-' + k), '-trim', '+repage', '-quality', 90, join(OUT, `gem-${k}.webp`)]);
    for (const k of ['att', 'def']) await run([t(k), '-quality', 92, join(OUT, `plate-${k}.webp`)]);
    await run([dds('trading_cards_strip'), '-alpha', 'off', '-crop', '128x128+0+0', '+repage', t('backs')]);

    // the sign of each faction, out of the upper right corner of a card, and the red one of the credits
    await Promise.all(Object.entries({ R: 's01', S: 's09', U: 's05', I: 's25' }).map(([k, a]) => run([t(a), '-crop', '78x78+396+26', '+repage', '(', '-size', '78x78', 'xc:black', '-fill', 'white', '-draw', 'circle 39,39 39,3', '-blur', '0x1', ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-quality', 90, join(OUT, `sign-${k}.webp`)])));
    await run([dds('credits_symbol') + '[0]', '-quality', 95, join(OUT, 'credits.webp')]); await run([dds('100020308'), '-crop', '256x272+0+10', '+repage', '-alpha', 'off', '-quality', 88, join(OUT, 'victory.webp')]);
    // the empty frame of each faction and kind: one real card, its window open, without numbers and gems
    const WINDOW = { unit: 'polygon 104,92 396,92 470,126 470,446 54,452 54,366 62,330 60,120', tactic: 'polygon 96,92 396,92 470,126 470,446 54,452 46,300 62,200 76,100', resource: 'polygon 96,92 396,92 470,126 470,446 54,452 46,300 62,200 96,112' };
    const FRAMES = ['R', 'S', 'U', 'I', 'H'].flatMap((f) => ['unit', 'tactic', 'resource'].map((kind) => [f, kind, faces(f, kind)])).filter(([, , l]) => l.length);
    const gemsOf = Object.fromEntries(CARDS.map((c) => [c.art, c.gems.length]));
    await all(FRAMES, async ([f, kind, list]) => {
      const a = t([...list].sort((x, y) => gemsOf[x] - gemsOf[y])[0]), n = `frame-${f}-${kind}`;
      // under the gems: the columns left of them, drawn out
      const cover = ['(', a, '-crop', '16x72+90+596', '+repage', '-resize', '340x72!', '-blur', '0x3', ')', '-geometry', '+120+596', '-compose', 'over', '-composite'];
      const soft = (w, h, r) => ['(', '-size', `${w}x${h}`, 'xc:black', '-fill', 'white', '-draw', `roundrectangle ${r},${r} ${w - 1 - r},${h - 1 - r} ${r},${r}`, '-blur', `0x${r / 2}`, ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite'];
      const cost = kind === 'unit' ? ['(', a, '-crop', '12x24+34+92', '+repage', '-scale', '1x1!', '-scale', '56x62!', ...soft(56, 62, 4), ')', '-geometry', '+44+26', '-compose', 'over', '-composite']
        : kind === 'tactic' ? ['(', ...CARDS.filter((c) => c.kind === 'tactic' && shown[c.art]).map((c) => t(c.art)), '-crop', '52x60+36+22', '+repage', '-evaluate-sequence', 'Max', ...soft(52, 60, 6), ')', '-geometry', '+36+22', '-compose', 'over', '-composite'] : [];
      await run([a, ...cover, ...cost, '(', '-size', `${W}x${H}`, 'xc:white', '-fill', 'black', '-draw', WINDOW[kind], '-blur', '0x0.8', ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', t(n)]);
    });
    // the original faces of the strip are 128 high and narrower than they were drawn: only their pictures are used
    const art = (c) => (typeof c.art === 'number' ? [dds(String(c.art)), '-crop', '256x214+0+34', '+repage', '-alpha', 'off'] : [dds('trading_cards_strip'), '-alpha', 'off', '-crop', `97x65+${{ 1: 208, 2: 380, 3: 552, 4: 720 }[c.art.slice(6)]}+17`, '+repage', '-filter', 'Mitchell']);
    await all(CARDS, async (c) => {
      const plates = c.kind === 'unit' ? ['att', 'def'].flatMap((k) => [t(k), '-geometry', `+${HEX[k][0]}+${HEX[k][1]}`, '-compose', 'over', '-composite']) : [];
      const gems = shown[c.art] ? [] : [...c.gems].flatMap((g, i, l) => [t('gem-' + g), '-geometry', `+${250 - l.length * 31 + i * 62 - 1}+598`, '-compose', 'over', '-composite']);
      const base = shown[c.art] ? [t(c.art)] : ['-size', `${W}x${H}`, 'xc:black', '(', ...art(c), '-resize', '424x364!', ')', '-geometry', '+50+90', '-composite', t(`frame-${c.f}-${c.kind}`), '-geometry', '+0+0', '-compose', 'over', '-composite'];
      await run([...base, ...plates, ...gems, '-crop', '488x690+4+4', '+repage', '-resize', '400x600!', '-quality', 84, join(OUT, c.id + '.webp')]);
    });
    // the back, from the same strip, and the opponents' portraits
    await run([dds('trading_cards_strip'), '-alpha', 'off', '-crop', '111x121+29+4', '+repage', '-filter', 'Mitchell', '-resize', '400x600!', '-quality', 88, join(OUT, 'back.webp')]);
    await all(Object.entries(FOES), ([k, [, a]]) => run(typeof a === 'number' ? [dds(String(a)), '-crop', '256x272+0+10', '+repage', '-alpha', 'off', '-resize', '136x144!', '-quality', 88, join(OUT, `face-${k}.webp`)] : [t(a), '-crop', '300x318+110+104', '+repage', '-resize', '136x144!', '-quality', 88, join(OUT, `face-${k}.webp`)]));
  } finally { rmSync(TMP, { recursive: true, force: true }); }
  // the pictures the windows show by number: the stages, the two tiles and the logo
  await all(new Set([...SERIES.flatMap((s) => s.stages.map(([, prize]) => shown[byId.get(prize).art])), ...[...picture].filter(([, n]) => [5879, 5928, 5929, 5941, 5955, 2158, 2159].includes(n)).map(([f]) => f)]), async (f) => {
    const real = names.find((x) => x.toLowerCase() === f.toLowerCase()); if (!real) return console.warn('no picture', f); await run([dds(real) + '[0]', join(ROOT, 'web/art/ui/sourceart', f.replace(/\.dds$/i, '.png'))]); });
  trimPictures();
  console.log('faces done');
}

if (want('sounds')) {
  const emitters = readFileSync(join(EX, 'xml/ActorSoundEmitterDefinitions.xml'), 'latin1'), at = (s) => Object.fromEntries([...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]])), sounds = {};
  const files = new Map(['mp3', 'ogg', 'wav'].flatMap((d) => (existsSync(join(EX, d)) ? readdirSync(join(EX, d)).map((f) => [f.toLowerCase(), `${d}/${f}`]) : [])));
  for (const [, head, body] of emitters.matchAll(/<EffectDefinition ([^>]*)>([\s\S]*?)<\/EffectDefinition>/g)) { const a = at(head); if (!/^(UI_TCG_|MX_TCG_)/.test(a.name)) continue;
    sounds[a.id] = { name: a.name, files: [...body.matchAll(/<SoundDefinition ([^>]*)\/>/g)].map((m) => at(m[1])).map((f) => [files.get(f.fileName.toLowerCase()), +f.weight]).filter(([f]) => f), volume: +(a.volume ?? 1), volumeRange: 0, rate: 1, rateRange: 0, loop: /^MX_/.test(a.name), near: 1, far: 100, fadeIn: 0, fadeOut: /^MX_/.test(a.name) ? 1 : 0.1, flat: true }; }
  // three sounds of the card game that no definition names any more: under numbers of ours
  ['TCG_CA_Card_Flip', 'TCG_CA_March', 'TCG_CA_Probe_Scan_Sweep'].forEach((n, i) => { sounds[990001 + i] = { name: n, files: [[`mp3/${n}.mp3`, 1]], volume: 0.7, volumeRange: 0, rate: 1, rateRange: 0, loop: false, near: 1, far: 100, fadeIn: 0, fadeOut: 0.1, flat: true }; });
  writeFileSync(join(ROOT, 'web/assets/audio-cards.json'), JSON.stringify(sounds)); console.log(`${Object.keys(sounds).length} sounds`);
}
