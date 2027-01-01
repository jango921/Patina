// The player's health and power, as the panel at the bottom shows them. Away from the battles both are full.
import { PLAYER } from './rules.js';
let now = null; const told = [];
export const vitals = () => now ?? { health: PLAYER.health, power: PLAYER.power };
export const maxima = PLAYER;
export const setVitals = (v) => { now = v; for (const f of told) f(); };
export const onVitals = (f) => { told.push(f); };
