// STARDUST VOYAGE - collection.js (collectibles: one job).
// Six rare mineral samples, fixed positions, never random drops (Skinner:
// variable-ratio reinforcement is the closest mechanism to gambling; use
// a fixed, visible, completable set instead — Belk: a set of non-identical
// objects with a boundary). MID 3 + OUTER 3, grouped so the set itself is
// a difficulty ladder (Engelstein: set collection). Each sample has its
// own name and origin; completing the set earns the title "矿物学家".

export const MINERALS = [
  { id: 'moss-iron', name: 'MOSS IRON', cn: '苔铁矿', x: 520, y: -180, ring: 'MID', group: '内环矿物' },
  { id: 'rust-copper', name: 'RUST COPPER', cn: '锈铜矿', x: 940, y: 140, ring: 'MID', group: '内环矿物' },
  { id: 'fog-crystal', name: 'FOG CRYSTAL', cn: '雾晶', x: 980, y: -480, ring: 'MID', group: '内环矿物' },
  { id: 'halo-gold', name: 'HALO GOLD', cn: '环带金', x: 1560, y: 720, ring: 'OUTER', group: '深空矿物' },
  { id: 'deep-cobalt', name: 'DEEP COBALT', cn: '深空钴', x: -2050, y: -1250, ring: 'OUTER', group: '深空矿物' },
  { id: 'redstar-manganese', name: 'REDSTAR MANGANESE', cn: '红星锰', x: 2150, y: -1350, ring: 'OUTER', group: '深空矿物' },
];

export const MINERAL_PICKUP_DIST = 46; // fly within this + press E
export const MINERAL_SET_TITLE = '矿物学家';

export function nearestMineral(x, y, collected) {
  let best = null;
  let bestD = Infinity;
  for (const m of MINERALS) {
    if (collected && collected[m.id]) continue;
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bestD) { bestD = d; best = m; }
  }
  return { mineral: best, dist: bestD };
}

export function mineralsCollected(collected) {
  let n = 0;
  for (const m of MINERALS) if (collected && collected[m.id]) n++;
  return n;
}
