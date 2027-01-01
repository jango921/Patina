// The two starfighters that now and then leave the Hangar. Their ways are the game's own (txt/Rails.txt 36 and 37); which ship takes which way, for how
// long it is seen and how often one sets off is as the open server project Oxide has it (github.com/soir20/oxide).
import * as THREE from 'three';
import { Rail } from './sf/flight.js';
import { looseEffect } from './effects.js';
import { play } from './audio.js';

const CHANCE = 36 / (36 + 1259);                         // each second, for each ship that is not under way
const M = new THREE.Matrix4(), FROM = new THREE.Vector3(), TO = new THREE.Vector3(), UP = new THREE.Vector3();

class Flyby {
  constructor(root, def, effects) {
    Object.assign(this, { root, def, effects, rail: new Rail(def.points), time: -1, second: 0 });
    this.gate = new THREE.Group(); this.gate.add(root); this.gate.visible = false;
    for (const e of effects) { const seat = new THREE.Group(); seat.position.set(...e.def.at); seat.add(e.fx.group); this.gate.add(seat); }
  }
  start() {
    this.time = 0; this.gate.visible = true; this.place(); for (const { fx } of this.effects) fx.restart();
    const mine = this.flight = {};
    play(this.def.sound, { at: () => this.gate.position.toArray() }).then((v) => { if (this.flight === mine) this.voice = v; else v?.stop(0.1); });
  }
  stop() { this.time = -1; this.flight = null; this.gate.visible = false; this.voice?.stop(); this.voice = null; }
  place() {
    const f = this.rail.frame(this.time, 0.1, 1);        // the roll written at the points tips it into its turns
    this.gate.position.fromArray(f.p); FROM.fromArray(f.p); TO.fromArray(f.ahead).add(FROM);
    this.gate.quaternion.setFromRotationMatrix(M.lookAt(TO, FROM, UP.fromArray(f.up)));      // models look along +z
  }
  update(dt) {
    if (this.time < 0) { this.second += dt; if (this.second < 1) return; this.second -= 1; if (Math.random() < CHANCE) this.start(); return; }
    this.time += dt; if (this.time >= this.def.seen) return this.stop();
    this.place(); for (const e of this.effects) if (this.time >= e.def.after) e.fx.update(dt);
  }
  dispose() { this.stop(); for (const { fx } of this.effects) fx.dispose(); this.gate.removeFromParent(); }
}

export class Flybys {
  constructor(list, parent) { this.list = list; for (const f of list) parent.add(f.gate); }
  static async create(defs, load, parent) {
    return new Flybys(await Promise.all(defs.map(async (d) => new Flyby(await load(d), d, await Promise.all(d.effects.map(async (e) => ({ def: e, fx: await looseEffect(e.file) })))))), parent);
  }
  update(dt) { for (const f of this.list) f.update(dt); }
  dispose() { for (const f of this.list) f.dispose(); }
}
