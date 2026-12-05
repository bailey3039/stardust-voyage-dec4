// STARDUST VOYAGE - ships.js (ship definitions: one job).
// Three ships, each a real trade-off (Meier: interesting decisions need
// trade-off + impact + no single best answer; Costikyan: a choice with no
// cost is not a decision). No ship dominates another on all five stats:
// SWIFT is fastest and sees furthest but carries the least fuel; BULWARK
// carries the most fuel and cargo but is the slowest and sees least;
// ALBATROSS is middle on everything — best at nothing, worst at nothing,
// and that IS its cost: it never gets the specialist's edge.

export const SHIPS = [
  {
    id: 'albatross',
    name: 'ALBATROSS',
    cn: '信天翁',
    desc: '均衡巡洋舰',
    fuel: 100, oxygen: 100, scan: 120, cargo: 12, speed: 1.0, turn: 1.0,
    color: '#5EEAD4',
    weak: '均衡，无短板',
    persona: '舰队主力巡洋舰，稳妥可靠，样样中等。',
  },
  {
    id: 'swift',
    name: 'SWIFT',
    cn: '雨燕',
    desc: '轻型侦察艇',
    fuel: 70, oxygen: 80, scan: 180, cargo: 6, speed: 1.35, turn: 1.3,
    color: '#FBBF24',
    weak: '燃料 70',
    persona: '侦察中队截击艇，飞行员守则第一条：别回头。',
  },
  {
    id: 'bulwark',
    name: 'BULWARK',
    cn: '磐石',
    desc: '重型货船',
    fuel: 160, oxygen: 140, scan: 90, cargo: 24, speed: 0.75, turn: 0.8,
    color: '#E2723A',
    weak: '速度 0.75×',
    persona: '远航货船，装得多、飞得远，就是慢。',
  },
];

export const SHIP_DEFAULT = 'albatross';
export const SHIP_STORAGE_KEY = 'stardust.ship.v1';

export function shipById(id) {
  for (const s of SHIPS) if (s.id === id) return s;
  return SHIPS[0];
}

// True when no ship beats another on every one of the five stats
// (fuel, oxygen, scan, cargo, speed). The balanced ship is best at
// nothing and worst at nothing — it never dominates, it just never shines.
export function noDominantSolution() {
  const stats = ['fuel', 'oxygen', 'scan', 'cargo', 'speed'];
  for (const a of SHIPS) {
    for (const b of SHIPS) {
      if (a === b) continue;
      let dominates = true;
      for (const k of stats) {
        if (a[k] < b[k]) { dominates = false; break; }
      }
      if (dominates) return false;
    }
  }
  return true;
}
