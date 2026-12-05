// STARDUST VOYAGE - sectors.js (ring sectors: one job).
// Difficulty is the map itself (Chen, Flow in Games, A-grade read):
// no difficulty menu. Flying to a ring IS choosing a difficulty, and the
// player can always fly back to an easier ring (flOw: retreat to the easy
// level at any time). Rings are measured from HOME, the base the player
// always returns to. Difficulty is tuned by economy, not enemies
// (Hunicke: adjust the economy): fuel and oxygen multipliers per ring.

import { PLANETS } from './config.js';

export const SECTORS = [
  { id: 'INNER', name: 'INNER', cn: '内环', minD: 0, maxD: 1000, fuelMul: 1.0, oxyMul: 1.0, stars: 1, color: '#5EEAD4' },
  { id: 'MID', name: 'MID', cn: '中环', minD: 1000, maxD: 2000, fuelMul: 1.5, oxyMul: 1.3, stars: 2, color: '#FBBF24' },
  { id: 'OUTER', name: 'OUTER', cn: '外环', minD: 2000, maxD: Infinity, fuelMul: 2.0, oxyMul: 1.8, stars: 3, color: '#E5484D' },
];

// Skill gate (Schreiber): cumulative discoveries needed to enter OUTER.
export const OUTER_GATE_NEED = 6;

export function ringDistance(x, y) {
  const home = PLANETS[0];
  return Math.hypot(x - home.x, y - home.y);
}

export function ringFor(x, y) {
  const d = ringDistance(x, y);
  for (const s of SECTORS) {
    if (d >= s.minD && d < s.maxD) return s;
  }
  return SECTORS[SECTORS.length - 1];
}

export function gateOpen(cumulativeDiscoveries) {
  return cumulativeDiscoveries >= OUTER_GATE_NEED;
}
