// A match of Card Assault on the screen. Where everything lies, its size, its colours, how a battle, a patrol and an exhausted card look and what the two say were measured in films of the real game at 1920 x 1080
// (youtube.com/watch?v=k6-Y4WV3s7I from 2:26, MxZ0AmGgqQU). The board's own pictures are lost, so its plates are drawn here and in cards.css; the cards are the real ones. What happens is decided by rules.js.
import { allGameSounds, gameSound } from '../audio.js';
import { Match, SLOTS } from './rules.js';
import { Opponent } from './ai.js';
import { DIR, cardFace, cardLook, cardTable, el, words } from './face.js';
import { deckInUse, wonStages } from './box.js';
import { Lesson, preset, rexPlays } from './lesson.js';
import { probePicture } from './probe.js';

const W = 1920, H = 1080, CW = 200, CH = 300, TWICE = 450;                                            // a card is drawn 200 x 300 and made smaller or larger; TWICE: two clicks within so many ms
const SOUND = { music: 2865, flip: 990001, go: 990002, able: 990003, pick: 2823, over: 2819, click: 2818, put: 2826, lost: 2825, score: 2821, stun: 2831 };   // which sound goes with what is ours; they are the card game's
const WAIT = { draw: 170, shuffle: 700, stock: 550, credits: 750, unit: 800, turn: 700, phase: 250, ready: 150, battle: 900, tactic: 1000, ability: 700, power: 300, deal: 350, flip: 900, gems: 900, result: 1100, destroyed: 600, back: 500, stun: 600, score: 550, patrol: 500, moved: 500, show: 1600, redeal: 450, done: 300, over: 700 };
// Each side's part of the board: what lies where. The lower half is the upper one turned over, with the panel in another order
const PLACE = [{ row: 708, low: 674, tray: 788, strip: 888, back: 919, score: 855, piles: 924, stock: 790, lamps: 701, money: 660, face: [1568, 603], name: 583, att: 641, def: 652, plus: -138 }, { row: 288, low: 254, tray: 368, strip: 45, back: 74, score: 44, piles: 62, stock: 175, lamps: 156, money: 270, face: [1564, 268], name: 345, att: 342, def: 337, plus: -138 }];
const svg = (w, h, body, view = `0 0 ${w} ${h}`) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${view}">${body}</svg>`;
const STAR = '<path d="M50 0l5 32 15-17-7 21 37-8-32 17 32 5-32 5 32 17-37-8 7 21-15-17-5 32-5-32-15 17 7-21-37 8 32-17-32-5 32-5-32-17 37 8-7-21 15 17z" fill="#ffe08a"/><circle cx="50" cy="50" r="13" fill="#fff"/>';
// the metal plates with their edges, grooves and the ribbed parts of the panels
const plates = () => {
  const upper = 'M32 70L64 38H1480L1500 52 1512 38 1534 30 1878 20 1908 36V410L1890 427 1566 402 1481 453H66L32 420Z', lower = 'M32 573L64 541H1481L1566 594 1878 553 1908 570V942L1890 960 1534 952 1500 930 1481 957H66L32 925Z';
  const edge = (d) => `<path d="${d}" fill="url(#metal)" stroke="#0a1526" stroke-width="5"/><path d="${d}" fill="none" stroke="#9aa2ae" stroke-width="2.5"/><path d="${d}" filter="url(#grain)" opacity=".35"/>`, ribs = (x, y, n, h) => Array.from({ length: n }, (_, i) => `<path d="M${x + i * 7} ${y}v${h}" stroke="#3c4552" stroke-width="2"/><path d="M${x + 2 + i * 7} ${y}v${h}" stroke="#7d8693" stroke-width="1"/>`).join('');
  const groove = (d) => `<path d="${d}" fill="none" stroke="#3b4451" stroke-width="2.5"/><path d="${d}" fill="none" stroke="#818a97" stroke-width="1" transform="translate(1.5 2)"/>`;
  const panel = (d, low) => `<path d="${d}" fill="url(#panel${low})" stroke="#18222f" stroke-width="4"/><path d="${d}" fill="none" stroke="#a7aeb9" stroke-width="2"/>`;
  return svg(W, H, `<defs><linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b7480"/><stop offset=".5" stop-color="#57616d"/><stop offset="1" stop-color="#4c5661"/></linearGradient><linearGradient id="panel0" y2="1" x2="0"><stop offset="0" stop-color="#727b87"/><stop offset="1" stop-color="#58626e"/></linearGradient><linearGradient id="panel1" y2="1" x2="0"><stop offset="0" stop-color="#5f6975"/><stop offset="1" stop-color="#6b7480"/></linearGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".012 .35" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .1 0 0 0 0 .13 0 0 0 0 .18 0 0 0 .9 -.3"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
${edge(upper)}${edge(lower)}${panel('M1504 56L1520 40 1878 21 1907 37V410L1889 426 1552 402 1532 384V330L1518 314V148L1504 134Z', 0)}${panel('M1532 608L1548 592 1878 554 1907 571V941L1889 959H1520L1504 943V862L1518 846V674L1532 658Z', 1)}${ribs(1526, 150, 9, 110)}${ribs(1545, 300, 4, 60)}${ribs(1526, 715, 9, 130)}${ribs(1540, 625, 4, 70)}
${groove('M1610 97H1868L1882 111V318L1866 334H1660')}${groove('M1610 883H1868L1882 869V662L1866 646H1660')}${[1607, 1688, 1770].map((x) => groove(`M${x} 36v52`) + groove(`M${x} 892v54`)).join('')}`); };
const MARK = svg(100, 112, '<path d="M50 3L95 29V83L50 109 5 83V29Z" fill="#123c66" stroke="#bff4ff" stroke-width="3"/><path d="M50 11L88 33V79L50 101 12 79V33Z" fill="none" stroke="#3f8fc4" stroke-width="2"/><path d="M30 34l20 15 20-15 9 9-17 13 17 17-9 9-20-16-20 16-9-9 17-17-17-13z" fill="#dffaff"/>');

export async function createCards({ stage, name, portrait, onEnd = () => {}, onExit = () => {}, pace = 1 }) {
  const [T, , probe] = await Promise.all([cardTable(), cardLook(), probePicture()]), quit = new AbortController(), on = { signal: quit.signal }, foeName = T.foes[stage.foe], SAY = T.says, line = (k, x = '') => SAY[k].replace('%', x), NAMES = [name, foeName], droid = () => { const i = el('div', 'holodroid'); if (probe) i.style.backgroundImage = `url(${probe})`; return i; }, nameOf = (c) => T.cards[c.id].name;
  const view = el('div', 'cards tdhud'), board = el('div', 'board'), layer = el('div', 'layer'); view.append(board); document.body.append(view);
  let m = null, gone = false, run = 0, ask = null, chosen = null, relieve = null, over = null, drag = null, show = null, last = null, shown = new Map(), stats = null, guide = null, popDone = null, marked = null;
  const fit = () => { const k = Math.min(innerWidth / W, innerHeight / H); board.style.transform = `translate(${(innerWidth - W * k) / 2}px, ${(innerHeight - H * k) / 2}px) scale(${k})`; board.k = k; }; fit(); addEventListener('resize', fit, on);

  // ---- the board ----
  const part = (name, x, y, w, h, into = board) => { const e = el('div', name); Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); into.append(e); return e; };
  const ground = part('ground', 0, 0, W, H); ground.innerHTML = plates();
  const sides = PLACE.map((Y, s) => { const P = {};
    P.strips = Array.from({ length: SLOTS }, () => part('strip', 0, Y.strip, 10, 61)); P.slots = Array.from({ length: SLOTS }, () => { const e = part('place', 0, s ? 135 : 555, 10, 305), a = el('i'); a.append(el('i')); e.append(a); return e; });
    P.score = part('score', 1511, Y.score, 80, 82); P.piles = ['deck', 'hand', 'discard'].map((k, i) => { const e = part('pile ' + k, [1632, 1712, 1804][i], Y.piles - 34, 62, 68); for (let n = [3, 2, 1][i]; n > 0; n--) e.append(el('i')); return e; });
    P.stock = part('stock', 1610, Y.stock - 66, 252, 132); P.lamps = [...'RSG'].map((k, i) => { const e = part('lamp', 1873, Y.lamps + i * 47, 33, 31); e.textContent = k; return e; });
    P.face = part('portrait', ...Y.face, 86, 102); P.face.append(el('i')); P.icon = part('coin', 1720, Y.money, 36, 48); P.icon.innerHTML = svg(44, 44, STAR, '0 0 100 100'); P.money = part('money', 1765, Y.money, 90, 48); P.name = part('who', 1664, Y.name, 216, 54); P.name.textContent = NAMES[s]; P.say = part(`say s${s}`, 1430, s ? 442 : 0, 358, 0); return P; });
  sides[1].face.firstChild.style.backgroundImage = `url(${DIR}face-${stage.foe}.webp)`; Promise.resolve(portrait).then((u) => { if (u) { sides[0].face.firstChild.style.backgroundImage = `url(${u})`; sides[0].url = u; } });
  const title = part('title', 0, 0, 184, 17), bar = part('chatbar', 5, 2, 18, 984), off = el('button', 'chatoff', '×'), logs = part('logs', 30, 380, 300, 606), fight = part('fight', 0, 0, W, H), row = part('row', 0, 0, W, H), exit = el('button', 'exit'), sheet = part('sheet', 0, 0, W, H), pop = part('pop', 0, 0, 10, 10), finger = part('finger', 0, 0, 56, 56), tag = part('tag', 0, 0, 10, 10), ring = part('ring', 1596, 700, 284, 180);
  bar.append(el('i')); exit.title = 'Exit'; exit.innerHTML = svg(44, 42, '<path d="M4 4l20-3v40L4 37z" fill="none" stroke="#35c6ea" stroke-width="4"/><path d="M24 5h6v8M30 29v8h-6" fill="none" stroke="#35c6ea" stroke-width="3"/><path d="M28 21l9-8v5h6v6h-6v5z" fill="#35c6ea"/>'); finger.innerHTML = svg(56, 56, '<path d="M4 18L18 4 34 20 42 12 50 50 12 42 20 34Z" fill="#ffd21f" stroke="#a86f00" stroke-width="2"/>');
  board.append(layer, exit, off, row, sheet, pop, finger, tag, ring); const big = el('div', 'big'); board.append(big);
  off.title = 'Hide the chat log'; off.onclick = () => logs.classList.toggle('hidden'); bar.title = 'Show everything that happened'; bar.onclick = () => { logs.classList.remove('hidden'); logs.classList.toggle('all'); logs.scrollTop = 1e6; };
  exit.onclick = () => dialog('Exit the game?', [['YES', onExit], ['NO', null]]);
  function dialog(text, buttons, head) { sheet.replaceChildren(); sheet.classList.add('on'); const box = el('div', 'box glass'); if (head) box.append(el('h3', '', head)); box.append(typeof text === 'string' ? el('p', '', text) : text); for (const [t, f] of buttons) { const b = el('button', '', t); b.onclick = () => { gameSound('play', SOUND.click); sheet.classList.remove('on'); f?.(); }; box.append(b); } sheet.append(box); }

  // places: while there is a battle its one is wide
  const spot = (i) => { const at = m?.battle?.at, wide = at === undefined ? 448 : i === at ? 913 : 215, left = 70 + (at === undefined ? i * 479 : i * 246 + (i > at ? 698 : 0)); return { left, wide, mid: left + wide / 2, me: i === at }; };
  const needs = (c) => T.cards[c.id].fx?.find((x) => x.on === 'gems')?.need ?? '';

  // ---- where every card lies ---- key -> { x, y (of its middle), k (size), z, up, more }
  function layout() {
    const P = new Map(), put = (c, x, y, k, z, o = {}) => P.set(c.key, { c, x, y, k, z, up: false, ...o }), b = m.battle;
    m.sides.forEach((S, s) => {
      const Y = PLACE[s]; for (const c of S.deck.slice(-1)) put(c, 1661, Y.piles, 0.2, 1, { off: true }); for (const c of S.discard.slice(-1)) put(c, 1833, Y.piles, 0.2, 1, { off: true });
      const n = S.hand.length, step = Math.min(278, 1440 / Math.max(1, n - 1)); S.hand.forEach((c, i) => { if (s) return put(c, 1742, Y.piles, 0.2, 1, { off: true }); const lift = (over === c.key || chosen === c.key) && !drag; put(c, 935 + (i - (n - 1) / 2) * step, lift ? 872 : 1211, 1.375, lift ? 90 : 40 + i, { up: true, hand: true }); });
      const q = S.stock.length, gap = q > 1 ? Math.min(81, 162 / (q - 1)) : 0; S.stock.forEach((c, i) => put(c, 1817 - (q - 1 - i) * gap, Y.stock, 0.4, 10 + i, { up: c.up, stock: true, side: s }));
      S.slots.forEach((u, i) => { if (!u) return; const p = spot(i), tac = p.me && b.side[s].tactics.length, tray = p.me && needs(u); put(u, p.me ? p.left + (tac ? 244 : 223) : p.mid, b && (!p.me || tray) ? Y.low : Y.row + (tac ? 17 : 0), b && (!p.me || tray) ? 0.76 : 0.975, 24, { up: true, unit: true, side: s, slot: i }); });
      S.scored.forEach((l, i) => { const p = spot(i), gap = Math.min(52, (p.wide - 76) / Math.max(1, l.length - 1)); l.forEach((c, k) => put(c, (p.me ? p.left + 456 : p.mid) + (k - (l.length - 1) / 2) * gap, Y.back, 0.25, 12 + k)); });
      if (b) { const p = spot(b.at); b.side[s].tactics.forEach((c, k) => put(c, p.left + 200 - k * 34, Y.row - 19, 0.83, 22 - k, { up: true })); b.side[s].flips.forEach((c, k) => put(c, p.left + 633 + k * 74, Y.row, 0.975, 32 + k, { up: c.up, dim: c.up })); }
    });
    (show ?? []).forEach((c, i, l) => put(c, 800 + (i - (l.length - 1) / 2) * 300, 520, 1.375, 95, { up: true }));
    return P;
  }
  const mine = (o) => ask && ask.options.includes(o);
  const forCard = (c) => ask?.options.filter((o) => o.card === c && o.do !== 'keep' && o.do !== 'throw' && o.do !== 'use') ?? [], forSlot = (s, i) => ask?.options.filter((o) => (o.do === 'pick' ? o.side === s && o.slot === i : s === 0 && o.slot === i && (o.do === 'go' || o.do === 'ability'))) ?? [], forPile = (s, i) => ask?.options.find((o) => o.do === 'pile' && o.side === s && o.slot === i);
  const drop = (key = chosen) => (key === null || !ask ? [] : ask.options.filter((o) => o.card?.key === key && o.do === 'unit'));
  const inHand = (c) => m.sides[0].hand.includes(c), onBoard = (c) => m.sides.some((S, s) => S.stock.includes(c) && (s === 0 || c.up));
  function draw() {
    if (gone || !m) return; const P = layout(), zones = drop(drag?.key ?? chosen), b = m.battle;
    for (const [key, e] of shown) if (!P.has(key)) { e.style.opacity = 0; shown.delete(key); setTimeout(() => e.remove(), 350); }
    for (const [key, p] of P) {
      let e = shown.get(key); const d = T.cards[p.c.id];
      if (!e) { e = el('div', 'card'); e.in = el('div', 'in'); e.back = el('div', 'back'); e.in.append(e.back); const mark = el('div', 'mark'); mark.innerHTML = MARK; e.append(e.in, mark); const s = p.side ?? (p.hand ? 0 : m.sides.findIndex((S, k) => [S.deck, S.discard, S.hand, ...S.scored].some((l) => l.includes(p.c)) || b?.side[k].flips.includes(p.c) || b?.side[k].tactics.includes(p.c))); Object.assign(e.style, { opacity: 0, transform: `translate(1661px, ${PLACE[s < 0 ? 0 : s].piles}px) scale(.2)` }); layer.append(e); shown.set(key, e); e.offsetWidth; }
      if (p.up && !e.face) { e.face = cardFace(p.c.id, d); e.in.append(e.face); } e.c = p.c; e.p = p;
      if (!(drag && drag.key === key && drag.moved)) e.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.k})`; Object.assign(e.style, { opacity: p.off ? 0 : 1, zIndex: drag?.key === key ? 99 : p.z });
      const l = p.hand || p.stock ? forCard(p.c) : p.unit ? forSlot(p.side, p.slot) : [], stocks = l[0]?.do === 'stock';
      e.className = ['card', p.up && 'up', p.hand && 'hand', p.dim && 'dim', l.length && 'can', stocks && !l[0].up && 'down', chosen === key && 'chosen', (p.unit || p.stock) && p.c.tired && 'tired', p.unit && p.c.stun && 'stun', drag?.key === key && drag.moved && 'drag', e.extra].filter(Boolean).join(' ');
      if (p.unit) for (const k of ['a', 'd']) { const n = m.stat(p.side, p.slot, k, null) + (b?.at === p.slot ? b.side[p.side][k] : 0), x = e.face[k]; x.textContent = Math.max(0, n); x.classList.toggle('more', n > d[k]); x.classList.toggle('less', n < d[k]); }
    }
    sides.forEach((X, s) => { const S = m.sides[s], own = m.active === s, force = !!b;
      X.slots.forEach((e, i) => { const p = spot(i); e.style.left = p.left + 'px'; e.style.width = p.wide + 'px'; const t = X.strips[i]; t.style.left = (p.me ? p.left + 230 : p.left - 4) + 'px'; t.style.width = (p.me ? 452 : p.wide + 8) + 'px'; e.classList.toggle('can', (s === 0 && zones.some((o) => o.slot === i)) || (!S.slots[i] && forSlot(s, i).length > 0)); t.classList.toggle('can', !!forPile(s, i)); });
      X.score.textContent = m.score(s); [S.deck, S.hand, S.discard].forEach((l, i) => { X.piles[i].title = `${['Cards in the deck', 'Cards in the hand', 'Discard pile'][i]}: ${l.length}`; X.piles[i].classList.toggle('none', !l.length); }); X.lamps.forEach((e, i) => e.classList.toggle('on', own && 'RSG'[i] === m.phase));
      X.icon.classList.toggle('force', force); X.money.textContent = force ? S.force : own ? S.credits : 0; });
    title.textContent = `Match: 0 Turn: ${m.turn}`; drawFight(); prompt(); hint(); point();
  }
  function drawFight() {
    const b = m.battle; if (!b) { fight.replaceChildren(); fight.of = null; return; } const p = spot(b.at), x = p.left + 408;
    if (fight.of !== b) { fight.replaceChildren(); fight.of = b; const a = el('div', `aim ${b.by ? 'down' : ''}`); a.style.left = x - 90 + 'px'; a.innerHTML = svg(180, 190, '<defs><linearGradient id="aim" y2="1" x2="0"><stop offset="0" stop-color="#1490ff"/><stop offset=".55" stop-color="#1f8ff0"/><stop offset="1" stop-color="#7fc6ff" stop-opacity=".25"/></linearGradient></defs><path d="M90 4L172 98 128 84V186H52V84L8 98Z" fill="url(#aim)" stroke="#8af0ec" stroke-width="3"/>'); fight.append(a);
      fight.parts = [0, 1].map((s) => { const by = s === b.by, Y = PLACE[s], e = el('div', `power ${by ? 'att' : 'def'}`), g = el('div', 'plus'), t = el('div', 'tray'); Object.assign(e.style, { left: x - 62 + 'px', top: Y[by ? 'att' : 'def'] - 66 + 'px' }); e.innerHTML = by ? svg(124, 134, '<path d="M62 2L78 26 112 30 103 62 122 82 92 98 62 132 32 98 2 82 21 62 12 30 46 26Z" fill="#c9c6c4" stroke="#6d6a6a" stroke-width="2"/><path d="M62 18L104 42V90L62 114 20 90V42Z" fill="#dcdad8" stroke="#8b8785" stroke-width="2"/><path d="M62 27L96 47V86L62 105 28 86V47Z" fill="#d6262c" stroke="#7d0f12" stroke-width="2"/>') : svg(124, 134, '<path d="M62 2Q92 14 114 14 120 84 62 130 4 84 10 14 32 14 62 2Z" fill="#cfd0c9" stroke="#6f716a" stroke-width="2"/><path d="M62 15Q86 25 103 25 106 80 62 116 18 80 21 25 38 25 62 15Z" fill="#45a51e" stroke="#1d5a08" stroke-width="2"/>'); e.append(el('b')); Object.assign(g.style, { left: x - 100 + 'px', top: Y[by ? 'att' : 'def'] + Y.plus + 'px' }); Object.assign(t.style, { left: p.left + 134 + 'px', top: Y.tray + 'px' }); fight.append(t, e, g); return { e, g, t, n: 0 }; }); }
    for (const s of [0, 1]) { const { e, g, t } = fight.parts[s], X = b.side[s], n = String(m.power(s)); if (e.lastChild.textContent !== n) { e.classList.remove('hop'); e.offsetWidth; if (e.lastChild.textContent) e.classList.add('hop'); e.lastChild.textContent = n; }
      g.textContent = X.gems ? `+${X.gems}` : ''; g.classList.toggle('on', !!X.gems);
      const u = m.sides[s].slots[b.at], need = u ? T.cards[u.id].fx.filter((f) => f.on === 'gems').map((f) => f.need) : []; if (!u && t.of) continue; t.of = u?.key; t.classList.toggle('on', need.length > 0); t.replaceChildren(...need.map((w) => { const l = el('span', X.lit?.includes(w) ? 'lit' : ''); for (const k of w) { const i = el('i'); i.style.backgroundImage = `url(${DIR}gem-${k}.webp)`; l.append(i); } return l; })); }
  }
  function bubble(s, text, buttons = []) { const e = sides[s].say, as = text + buttons.map(([t]) => t).join(); e.acts = buttons; if (e.as === as) return; e.as = as; e.replaceChildren(); e.classList.toggle('on', !!text); if (!text) return; e.append(el('span', '', text)); const l = el('div'); buttons.forEach(([t], i) => { const b = el('button', '', t); b.onclick = () => { gameSound('play', SOUND.click); e.acts[i]?.[1](); }; l.append(b); }); if (buttons.length) e.append(l); }
  function prompt() {
    const b = m.battle; if (m.over) { bubble(1, ''); return; }
    bubble(1, !ask && m.turn && (b ? b.turn === 1 : m.active === 1) ? SAY.thinks[b ? 'tactic' : m.phase === 'R' ? 'ready' : m.step] ?? SAY.thinks.any : ''); row.classList.remove('on');
    if (!ask) return bubble(0, !b && m.turn && m.active === 0 && m.phase === 'R' ? SAY.readies : ''); const w = ask.why, pick = (what) => ask.options.find((o) => o.do === what), does = (t, o) => [t, () => mine(o) && answer(o)], end = pick('end') ?? ask.closed;
    if (relieve) return bubble(0, SAY.ask.relieve, [['YES', () => answer(relieve)], ['NO', () => { relieve = null; chosen = null; draw(); }]]);
    if (chosen !== null) return bubble(0, SAY.ask.column, [['CANCEL', () => { chosen = null; draw(); }]]);
    const text = (SAY.ask[w] ?? SAY.ask.own).replace('%', ask.more?.id ? nameOf(ask.more) : ''); bubble(0, text, w === 'hand' ? [does('REDRAW', pick('redeal')), does('KEEP', pick('keep'))] : w === 'react' ? [does('YES', pick('use')), does('NO', end)] : w === 'peek' ? [does('PUT BACK', pick('keep')), does('DISCARD', pick('throw'))] : end ? [does(b || !['stock', 'set', 'setDone', 'go', 'patrol', 'goDone'].includes(w) ? 'PASS' : 'END', end)] : []);
    // cards that lie neither in the hand nor open on the board are laid out to choose from
    const far = ask.options.filter((o) => o.card && ['take', 'keep'].includes(o.do) && !inHand(o.card) && !onBoard(o.card)); row.classList.toggle('on', far.length > 0); if (row.of !== ask) { row.of = ask; row.replaceChildren(...far.map((o) => { const f = el('div', 'choice'); f.append(cardFace(o.card.id, T.cards[o.card.id])); if (o.do === 'take') f.onclick = () => { if (mine(o)) answer(o); }; return f; })); row.classList.toggle('many', far.length > 5); }
  }
  // the little tag over a unit under the pointer, and over a card clicked once
  function hint() { const e = over !== null || marked !== null ? shown.get(marked ?? over) : null, p = e?.p, l = p && (p.unit ? forSlot(p.side, p.slot) : p.hand || p.stock ? forCard(p.c) : []), o = l?.[0], text = !o || chosen !== null || drag?.moved ? '' : marked !== null ? 'Double-click' : p.unit && o.do === 'go' ? (o.patrol ? 'Patrol?' : 'Attack?') : o.do === 'ability' ? 'Use?' : ''; tag.textContent = text; tag.classList.toggle('on', !!text); if (text) Object.assign(tag.style, { left: p.x + 'px', top: p.y - CH * p.k / 2 - 12 + 'px' }); }
  // the yellow arrow of the tutorial
  function point() { const a = ask?.only?.[0]; finger.classList.toggle('on', !!a && !popDone); if (!a || popDone) return; let x, y; if (a.do === 'end') { x = 1610; y = 548; } else { const p = a.do === 'unit' && chosen !== null ? { x: spot(a.slot).mid, y: 640, k: 0 } : [...shown.values()].map((e) => e.p).find((q) => (a.card ? q.c === a.card : q.unit && q.side === 0 && q.slot === a.slot)); if (!p) return; x = p.x + (p.k ? 20 : 0); y = p.y - CH * p.k / 2 + 30; } Object.assign(finger.style, { left: x - 4 + 'px', top: y - 56 + 'px' }); }
  const say = (who, text, c = null, side = -1) => { const e = el('div', 'log'), i = el('i', side >= 0 ? 'man' : ''); e.append(i, el('b', '', who), el('span', '', text)); if (side === 1) i.style.backgroundImage = `url(${DIR}face-${stage.foe}.webp)`; else if (side === 0 && sides[0].url) i.style.backgroundImage = `url(${sides[0].url})`; logs.append(e); while (logs.children.length > 200) logs.firstChild.remove(); [...logs.children].slice(0, -5).forEach((x) => x.classList.add('gone')); setTimeout(() => e.classList.add('old'), 5500); setTimeout(() => e.classList.add('gone'), 6500); logs.scrollTop = 1e6; };

  // ---- pop-ups ---- the texts have marks for bold, names and pictures: tools/local/cards.mjs
  function rich(text) {
    const out = el('div', 'rich'), sum = (w) => { if (/^[ad]\d/.test(w)) { const e = el('b', 'chip ' + w[0], w[1]); if (w[2]) e.classList.add('up'); return [e]; } if (w === '=') return [el('em', '', '=')]; return [el('em', '', '+'), ...[...w].map((k) => { const i = el('i', 'gem'); i.style.backgroundImage = `url(${DIR}gem-${k}.webp)`; return i; })]; };
    for (const t of text.split('\n')) { const pic = /^\[(\w+) ?(.*)\]$/.exec(t); if (!pic) { if (!t) { out.append(el('p', 'gap')); continue; } const p = el('p'); let bold = false; for (const x of t.split(/(\*\*|\*)/)) { if (x === '**') { bold = !bold; continue; } if (x === '*') { p.it = !p.it; continue; } if (x) p.append(bold || p.it ? el('span', `${bold ? 'bold ' : ''}${p.it ? 'it' : ''}`, x) : x); } out.append(p); continue; }
      const [, k, x] = pic, d = el('div', 'pic p-' + k); out.append(d);
      if (k === 'phases') [...'RSG'].forEach((c, i) => { if (i) d.append(el('em', 'to')); d.append(el('b', c === x ? 'on' : '', ['Ready', 'Set', 'Go'][i])); }); else if (k === 'sum') d.append(...x.split(' ').flatMap(sum)); else if (k === 'big') d.append(el('b', '', x)); else if (k === 'card') { const f = el('div', 'head'); f.append(cardFace(x, T.cards[x])); d.append(f); } else if (k === 'line') d.append(words(x));
      else if (k === 'credits' || k === 'force') { const i = el('span', 'icon'); if (k === 'force') i.innerHTML = svg(44, 44, STAR, '0 0 100 100'); else i.style.backgroundImage = `url(${DIR}credits.webp)`; d.append(i, el('b', '', x)); } else if (k === 'score') { const a = el('span', 'icon ' + x), c = el('span', 'mini'); if (x === 'patrol') a.append(droid()); else a.innerHTML = svg(64, 64, '<path d="M8 8L40 42M56 8L24 42" stroke="#5cff6e" stroke-width="5" stroke-linecap="round"/><path d="M40 42l12 13M24 42L12 55" stroke="#c9ced6" stroke-width="7" stroke-linecap="round"/>'); d.append(a, el('em', 'to'), el('b', 'one', '+1'), c); }
      else if (k === 'hand') for (const c of m.sides[0].hand.slice(-2)) { const f = el('div', 'head'); f.append(cardFace(c.id, T.cards[c.id])); d.append(f); } else if (k === 'mouse') d.innerHTML = svg(54, 76, '<rect x="5" y="5" width="44" height="66" rx="22" fill="#d5dbe4" stroke="#5a6676" stroke-width="2"/><path d="M27 5h0a22 22 0 0 1 22 22v6H27z" fill="#ffd21f" stroke="#5a6676" stroke-width="2"/>'); else if (k === 'victory') d.append(el('b', '', SAY.victory), el('span', 'icon yoda')); }
    return out;
  }
  function popup(n, ok) { const L = T.lesson[n - 1]; return new Promise((done) => { const shut = () => { pop.classList.remove('on'); ring.classList.remove('on'); popDone = null; }; pop.replaceChildren(rich(L.text)); pop.className = `pop glass on${L.text.length > 300 || /\[/.test(L.text) ? ' wide' : ''}`; ring.classList.toggle('on', L.mark === 'stock');
    if (ok) { const b = el('button', '', 'OK'); b.onclick = () => { gameSound('play', SOUND.click); shut(); draw(); done(); }; pop.append(b); popDone = shut; draw(); } else { popDone = null; pop.shut = shut; draw(); done(); } }); }

  // ---- what the player does ----
  function answer(o) { const a = ask; ask = null; chosen = null; relieve = null; drag = null; over = null; marked = null; row.classList.remove('on'); pop.shut?.(); pop.shut = null; a.ok(o); draw(); }
  const me = { choose: async (_, s, options, why, more) => { const r = guide ? await guide.ask(options, why) : { allowed: options }; if (r.itself) return r.allowed[0]; return new Promise((ok) => { ask = { options: r.allowed, closed: options.find((o) => o.do === 'end'), only: guide && r.allowed.length < options.length + (options.length === 1) ? r.allowed : null, why, more, ok }; draw(); }); } };
  const where = (e) => { const r = view.getBoundingClientRect(), k = board.k; return [(e.clientX - r.left - (innerWidth - W * k) / 2) / k, (e.clientY - r.top - (innerHeight - H * k) / 2) / k]; };
  const inside = ([x, y], e) => { const l = parseFloat(e.style.left), t = parseFloat(e.style.top); return x >= l && y >= t && x <= l + parseFloat(e.style.width) && y <= t + parseFloat(e.style.height); };
  const cardAt = ([x, y]) => { let best = null; for (const e of shown.values()) { const p = e.p; if (p.off) continue; const w = CW * p.k / 2, h = CH * p.k / 2, low = p.hand ? 400 : h; if (Math.abs(x - p.x) <= w && y >= p.y - h && y <= p.y + low && (!best || p.z > best.p.z)) best = e; } return best; };
  const columnAt = (at, l = drop()) => l.find((o) => inside(at, sides[0].slots[o.slot])) ?? null;
  const place = (o) => { if (m.sides[0].slots[o.slot]) { relieve = o; chosen = o.card.key; drag = null; draw(); } else { gameSound('play', SOUND.put); answer(o); } };
  // dragging a card: where it may be let go
  const letGo = (at, l) => { const o = l[0]; if (!o) return null; if (o.do === 'unit') return columnAt(at, l); if (o.do === 'stock') return inside(at, sides[0].stock) ? o : null; return o.do === 'tactic' && at[1] < 860 && at[0] < 1500 ? o : null; };
  const blocked = (e) => e.target.closest('button, .sheet.on, .row.on .choice, .big.on, .chatbar, .logs.all') || (popDone && !e.target.closest('.pop'));
  view.addEventListener('pointerdown', (e) => {
    if (big.classList.contains('on')) { big.classList.remove('on'); e.stopPropagation(); return; } const at = where(e);
    if (e.button === 2) { const c = cardAt(at); if (c?.p.up) { big.replaceChildren(cardFace(c.c.id, T.cards[c.c.id])); big.classList.add('on'); gameSound('play', SOUND.over); } return; } if (e.button || !ask || blocked(e)) return;
    if (chosen !== null && !relieve) { const o = columnAt(at); if (o) return place(o); }
    const c = cardAt(at), now = performance.now(); if (!c) { for (const s of [0, 1]) for (let i = 0; i < SLOTS; i++) { const o = inside(at, sides[s].strips[i]) ? forPile(s, i) : inside(at, sides[s].slots[i]) ? forSlot(s, i)[0] : null; if (o) { gameSound('play', SOUND.click); return answer(o); } } if (chosen !== null && !relieve) chosen = null; marked = null; return draw(); }
    const p = c.p, l = p.hand || p.stock ? forCard(p.c) : p.unit ? forSlot(p.side, p.slot) : [], pile = !p.hand && !p.stock && !p.unit && [0, 1].flatMap((s) => [0, 1, 2].map((i) => m.sides[s].scored[i].includes(p.c) && forPile(s, i))).find(Boolean); if (pile) { gameSound('play', SOUND.click); return answer(pile); }
    if (!l.length) { marked = null; return draw(); } const o = l[0]; gameSound('play', SOUND.pick); if (o.do === 'pick' || o.do === 'take') return answer(o);
    const twice = last && last.key === p.c.key && now - last.at < TWICE; last = { key: p.c.key, at: now }; marked = null;
    if (twice) { last = null; drag = null; if (o.do === 'unit') { chosen = p.c.key; if (l.length === 1 && guide) return draw(); return draw(); } return answer(o); }
    if (p.hand) { drag = { key: p.c.key, e: c, from: at, moved: false, l }; if (chosen !== null && chosen !== p.c.key) chosen = null; } else marked = p.c.key; draw();
  }, on);
  addEventListener('pointermove', (e) => {
    if (gone || !m) return; const at = where(e); if (drag) { if (!drag.moved && Math.hypot(at[0] - drag.from[0], at[1] - drag.from[1]) < 12) return; if (!drag.moved) { drag.moved = true; draw(); } drag.e.style.transition = 'none'; drag.e.style.transform = `translate(${at[0]}px, ${at[1]}px) scale(.975)`; sides[0].stock.classList.toggle('can', drag.l[0]?.do === 'stock'); return; }
    const c = popDone ? null : cardAt(at), key = c && (c.p.hand || c.p.unit || c.p.stock) ? c.p.c.key : null; if (key !== over) { over = key; if (marked !== key) marked = null; if (key !== null && c.p.hand) gameSound('play', SOUND.over, 0.5); logs.classList.toggle('under', !!key && c.p.hand); draw(); }
    const spotted = ask && !popDone && (columnAt(at) || [0, 1].some((s) => sides[s].slots.some((z, i) => !m.sides[s].slots[i] && forSlot(s, i).length && inside(at, z)) || sides[s].strips.some((z, i) => forPile(s, i) && inside(at, z)))); view.style.cursor = c?.classList.contains('can') || spotted ? 'pointer' : '';
  }, on);
  addEventListener('pointerup', (e) => { if (!drag) return; const d = drag; drag = null; d.e.style.transition = ''; sides[0].stock.classList.remove('can'); if (d.moved) { last = null; const o = ask && letGo(where(e), d.l.filter(mine)); if (o) return o.do === 'unit' ? place(o) : (gameSound('play', SOUND.put), answer(o)); } else marked = d.key; draw(); }, on);
  view.addEventListener('contextmenu', (e) => e.preventDefault(), on);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; e.stopImmediatePropagation(); if (big.classList.contains('on')) big.classList.remove('on'); else if (chosen !== null) { chosen = null; relieve = null; draw(); } else if (sheet.classList.contains('on') && !m?.over) sheet.classList.remove('on'); else if (!m?.over) exit.onclick(); }, { ...on, capture: true });

  // ---- what happens ---- rules.js waits until each thing was seen
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const flash = (c, kind, ms) => { const e = shown.get(c.key); if (!e) return; e.extra = kind; e.classList.add(kind); setTimeout(() => { if (e.extra === kind) e.extra = null; e.classList.remove(kind); }, ms); return e; };
  // the signs that fly from the inventory to the number
  const fly = (s, force) => { const q = m.sides[s].stock.map((c) => shown.get(c.key)?.p).filter(Boolean); q.forEach((p, i) => { const e = el('div', 'spark' + (force ? ' force' : '')); if (force) e.innerHTML = svg(40, 40, STAR, '0 0 100 100'); e.style.transform = `translate(${p.x - 20}px, ${p.y - 20}px)`; board.append(e); setTimeout(() => { e.style.transform = `translate(1722px, ${PLACE[s].money + 4}px)`; e.style.opacity = 0.2; }, 60 + i * 70); setTimeout(() => e.remove(), 700 + i * 70); }); };
  function watch(mineRun) { return async (what, x = {}) => {
    if (gone || mineRun !== run) return new Promise(() => {}); const s = x.side ?? -1, who = s >= 0 ? NAMES[s] : '', cn = x.card ? nameOf(x.card) : '';
    if (what === 'turn') say(who, line('turn'), null, s); else if (what === 'stock') { gameSound('play', SOUND.flip); say(who, x.card.up ? line('stock', cn) : line('down'), null, s); } else if (what === 'unit') { gameSound('play', SOUND.flip); say(who, line('played', cn), null, s); } else if (what === 'relieved') say(nameOf(x.by), line('relieved', cn), x.by); else if (what === 'tactic') { gameSound('play', SOUND.flip); say(who, line('played', cn), null, s); }
    else if (what === 'patrol') { gameSound('play', SOUND.able); say(cn, line('patrol'), x.card); } else if (what === 'battle') { gameSound('play', SOUND.go); const u = m.sides[x.by].slots[x.at], v = m.sides[1 - x.by].slots[x.at]; say(nameOf(u), line('battle', nameOf(v)), u); } else if (what === 'flip' || what === 'draw') gameSound('play', SOUND.flip, what === 'draw' ? 0.5 : 1); else if (what === 'shuffle') say(who, line('shuffle'), null, s); else if (what === 'redeal') say(foeName === who ? foeName : 'Patina', line('redraw', who), null, s); else if (what === 'back') say(who, line('back', cn), null, s);
    else if (what === 'gems' || what === 'ability') { gameSound('play', SOUND.able); flash(x.card, 'flash', 700); if (what === 'ability') say(who, line('able', cn), null, s); } else if (what === 'destroyed') { gameSound('play', SOUND.lost); const e = shown.get(x.card.key); if (e) { e.classList.add('dying'); shown.delete(x.card.key); setTimeout(() => e.remove(), 600); } }
    else if (what === 'score') gameSound('play', SOUND.score); else if (what === 'stun') gameSound('play', SOUND.stun); else if (what === 'result') { const w = x.a > x.d ? x.by : x.d > x.a ? 1 - x.by : -1, u = m.sides[w < 0 ? x.by : w].slots[x.at]; if (u) say(nameOf(u), line(w < 0 ? 'tie' : 'won'), u); }
    if (guide && what === 'patrol' && s === 1) { draw(); await guide.happens(what, s); } if (what === 'show') show = x.cards; draw(); if (what === 'unit') flash(x.card, 'holo', 800);
    if (what === 'patrol') { const e = flash(x.card, 'scan', 1600 * pace); if (e) { const g = el('div', 'probe'); g.append(el('u'), droid()); e.append(g); g.style.animationDuration = 1.6 * pace + 's'; setTimeout(() => g.remove(), 1600 * pace); } } else if (what === 'credits') fly(s, false); else if (what === 'battle') for (const k of [0, 1]) fly(k, true);
    await pause((WAIT[what] ?? 150) * pace); if (what === 'show') { show = null; draw(); } if (gone || mineRun !== run) return new Promise(() => {}); if (guide && !(what === 'patrol' && s === 1)) await guide.happens(what, x.side ?? (what === 'over' ? 0 : -1));
  }; }
  async function start() {
    const mineRun = ++run; for (const e of shown.values()) e.remove(); shown.clear(); logs.replaceChildren(); ask = null; chosen = null; relieve = null; drag = null; show = null; marked = null; popDone = null; pop.className = 'pop'; ring.classList.remove('on'); sheet.classList.remove('on'); bubble(0, ''); allGameSounds('stop'); gameSound('play', SOUND.music);
    guide = stage.lesson ? new Lesson(popup) : null; const first = !stage.lesson && stage.prize && !(stage.short in wonStages());
    m = new Match({ cards: T.cards, decks: [deckInUse(T).cards, T.decks[stage.foe].cards], who: [me, guide ? rexPlays : new Opponent()], start: [[], stage.start], tell: watch(mineRun), preset: guide ? preset : null }); draw();
    const o = await m.run(); if (gone || mineRun !== run) return; const S = m.sides[0], a = m.score(0), b = m.score(1), won = o.won === 0; stats = { won, turns: m.turn, margin: Math.abs(a - b), played: S.played, heroes: S.heroes, best: S.best, mine: a }; draw();
    const note = (body, head) => new Promise((ok) => dialog(body, [['OK', ok]], head)), leave = () => bubble(0, SAY.ask.over, [['Exit', () => { bubble(0, ''); onEnd(stats); }]]);
    if (!guide) { if (won && first) { const c = el('div', 'gift'); for (let i = 0; i < 3; i++) c.append(cardFace(stage.prize, T.cards[stage.prize])); await note(c, 'Delivery'); } const c = el('div', 'ended'); c.append(el('p', '', won ? SAY.won1 : SAY.lost1), el('h2', '', won ? SAY.victory : SAY.defeat)); if (won) c.append(el('i')); await note(c); }
    if (!gone && mineRun === run) leave();
  }
  await Promise.all([...new Set([...deckInUse(T).cards, ...T.decks[stage.foe].cards].map(([id]) => id)), 'back', 'credits', 'sign-R', 'sign-S', 'sign-U', 'sign-I', 'gem-r', 'gem-y', 'gem-g', 'gem-b'].map((id) => { const i = new Image(); i.src = `${DIR}${id}.webp`; return i.decode().catch(() => {}); }));
  start().catch((e) => { console.error('card game failed', e); onExit(); });
  return { act: { restart: start }, update() {}, get match() { return m; }, get ask() { return ask; }, answer, dispose() { gone = true; run++; quit.abort(); allGameSounds('stop'); view.remove(); } };
}
