// The rules of a Lightsaber Duel, without pictures: played by the page against a master, by the server (server/duel.mjs) between two players.
// They were on the game's server. What is here follows the open server project Oxide (github.com/soir20/oxide), as do the stages (tools/duel-stages.json).
// A duel is up to two won sets ("rounds" on the screen), a set so many points, and each point one bout: both get the same keys, and who has them all right first strikes.
export const KEYS = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 3, ArrowRight: 4 };
export const SETS = 2, BOUT = 10e3, TIE = 100, SET_START = 1200, SET_END = 2500, END = 4000, MEMORY = 2000;          // ms, but for the first
const PATIENCE = 25e3, LOADING = 120e3;                    // ms: how long one player waits for the other's computer. Ours

// stage: a row of duel.json; challenge: 'Memory' (keys hidden once learnt), 'Victory' (ten keys each time), 'PerfectAccuracy' (one mistake and it is failed) or none.
// tell(event) gets all that happens; now: ms, from any clock that only goes forward.
export class Duel {
  constructor(stage, { challenge = null, tell, random = Math.random }) {
    Object.assign(this, { stage, challenge, tell, random, ai: stage.foe ?? null, state: 'wait', bout: 0, set: 0, now: 0, began: null, seconds: 0 });
    this.players = [0, 1].map(() => ({ progress: 0, need: 0, points: 0, sets: 0, won: 0, lost: 0, streak: 0, longest: 0, right: 0, wrong: 0, ready: false, done: null }));
    this.next = 'set'; this.until = LOADING; this.hold();
  }
  any(list) { return list[Math.floor(this.random() * list.length)]; }
  hold() { this.state = 'wait'; this.players[0].ready = false; this.players[1].ready = !!this.ai; }
  after(ms, then) { this.state = 'pause'; this.until = this.now + ms; this.next = then; }
  // One of them has seen the last thing to its end (or, at first, has loaded and seen the entrance).
  ready(i) { if (this.state !== 'wait' || this.players[i].ready) return; this.players[i].ready = true; if (this.players.every((p) => p.ready)) this.go(); }
  go() {
    if (this.next === 'set') { this.began ??= this.now; return this.newSet(); }
    const lead = this.players.findIndex((p) => p.points >= this.stage.points); if (lead < 0) return this.newBout();
    const p = this.players[lead]; p.sets++; this.tell({ t: 'set-won', p: lead, sets: this.players.map((q) => q.sets) });
    if (p.sets < SETS) return this.after(SET_END, 'set');
    this.seconds = Math.floor((this.now - this.began) / 1000); this.winner = lead; this.after(END, 'end');
    this.tell({ t: 'over', p: lead, failed: this.players.map((_, i) => this.failed(i)), results: this.players.map((_, i) => this.result(i)) });
  }
  newSet() { this.set++; this.bout = 0; for (const p of this.players) p.points = 0; this.tell({ t: 'set', n: this.set }); this.after(SET_START, 'bout'); }
  newBout() {
    const s = this.stage; this.bout++; this.special = this.bout >= s.first && (this.bout - s.first) % s.every === 0;
    const n = this.challenge === 'Victory' ? 10 : this.special ? s.special : s.basic; this.keys = Array.from({ length: n }, () => 1 + Math.floor(this.random() * 4));
    for (const p of this.players) { p.progress = 0; p.need = n; p.done = null; }
    this.state = 'bout'; this.from = this.now; if (this.ai) this.press2 = this.now + this.pace() + (this.challenge === 'Memory' ? MEMORY : 0);
    this.tell({ t: 'bout', keys: this.keys, special: this.special });
  }
  pace() { const [a, b] = this.ai.key; return a + this.random() * (b - a); }
  press(i, key) { if (this.state === 'bout' && this.players[i].progress < this.players[i].need) this.typed(i, key === this.keys[this.players[i].progress]); }
  typed(i, ok) {
    const p = this.players[i]; if (ok) { p.progress++; p.right++; if (p.progress >= p.need) p.done ??= this.now; } else { p.progress = 0; p.wrong++; }
    this.tell({ t: 'key', p: i, ok, n: p.progress });
  }
  tick(now) {
    this.now = Math.max(now, this.now);
    if (this.state === 'wait') { if (!this.ai && this.now > this.until) { if (this.next === 'set') this.gone(this.players.findIndex((p) => !p.ready)); else for (const i of [0, 1]) this.ready(i); } return; }
    if (this.state === 'pause') { if (this.now < this.until) return; if (this.next === 'end') { this.state = 'over'; return this.tell({ t: 'end' }); } return this.next === 'set' ? this.newSet() : this.newBout(); }
    if (this.state !== 'bout') return;
    const [a, b] = this.players.map((p) => p.done), late = this.now - this.from >= BOUT;
    if (a !== null && b !== null) return Math.abs(a - b) > TIE ? this.strike(a < b ? 0 : 1) : this.draw();
    if (a !== null || b !== null) { if (late || this.now - (a ?? b) > TIE) this.strike(a !== null ? 0 : 1); return; }
    if (late) return this.draw();
    if (this.ai && this.now >= this.press2) { this.press2 = this.now + this.pace(); if (this.players[1].done === null) this.typed(1, this.random() >= this.ai.mistake); }
  }
  settle() { this.next = 'on'; this.until = this.now + PATIENCE; this.hold(); }
  strike(i) {
    const w = this.players[i], l = this.players[1 - i]; w.points++; w.won++; w.streak++; w.longest = Math.max(w.longest, w.streak); l.lost++; l.streak = 0; this.settle();
    this.tell({ t: 'won', p: i, points: this.players.map((p) => p.points), move: this.any(this.stage.moves[this.special ? 1 : 0]) });
  }
  draw() { for (const p of this.players) p.streak = 0; this.settle(); this.tell({ t: 'tie' }); }
  gone(i) { if (this.state === 'over') return; this.state = 'over'; this.tell({ t: 'left', p: i }); }          // one of them went away: over for both
  failed(i) { return !!this.challenge && (this.players[i].sets < SETS || (this.challenge === 'PerfectAccuracy' && this.players[i].wrong > 0)); }
  // The end screen's lines and the score
  result(i) {
    const p = this.players[i], beat = p.sets >= SETS, keys = p.right + p.wrong, share = keys ? p.right / keys * 100 : 0, sure = Math.max(0, Math.round(1000 - 100 * (100 - share))), quick = beat ? Math.max(0, Math.round(1450 - this.seconds * this.stage.penalty)) : 0;
    const score = Math.max(0, (beat ? 5000 + (p.lost ? 0 : 5000) : 0) + (p.won - p.lost) * 500 + p.won * 500 + quick + sure + p.longest * 100);
    return { won: beat && !this.failed(i), score, seconds: this.seconds, quick, share: Math.floor(share), sure, longest: p.longest };
  }
}
