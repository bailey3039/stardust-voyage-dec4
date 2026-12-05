// STARDUST VOYAGE - config.js (tuning + galaxy data).
// Hand-built skeleton (Schell / Shaker): 8 planets in 3 layers, fixed clue
// chain, seed only nudges numbers. All log lines are hand-written.

export const VIEW_W = 960;
export const VIEW_H = 540;

// World coordinates: the star sits at (0, 0). The camera follows the ship.
export const WORLD = { minX: -2400, maxX: 2400, minY: -1800, maxY: 1800 };

export const COLORS = {
  space: '#070B1A',
  ship: '#5EEAD4',
  shipPort: '#FBBF24',
  star: '#FBBF24',
  habitable: '#38BDF8',
  resource: '#F59E0B',
  signal: '#E879F9',
  danger: '#E5484D',
  hudText: '#FFFFFF',
  homeBlue: '#8FC7E8',
  mossGreen: '#3FA97C',
  rustOrange: '#E2723A',
  crystalPurple: '#A78BFA',
  fogGrey: '#7C9BB5',
  wreckGrey: '#9AA5B1',
  haloGold: '#E8C47A',
  signalRed: '#E5484D',
};

export const TUNING = {
  thrustAccel: 260,      // px/s^2 while W is held (scaled by ship.speed)
  dragPerSec: 0.12,      // gentle velocity damping, keeps drift feeling light
  brakePerSec: 1.6,      // S / Down brake
  maxSpeed: 340,         // px/s (scaled by ship.speed)
  fuelBurnPerSec: 3.0,   // while thrusting, INNER rate; rings multiply it
  oxygenBasePerSec: 0.30,
  oxygenFarPerSec: 0.25, // extra drain, scaled by distance from HOME
  oxygenFarDist: 2500,
  scanRange: 1000,       // scan ring max radius, ALBATROSS rate (scaled by ship.scan/120)
  scanShowSec: 5,        // how long the signal bar stays up
  landDist: 26,          // extra px beyond a planet's radius to land
  landMaxSpeed: 95,      // must be this slow to land
  landFreezeSec: 1.2,    // ship parks briefly after landing
  rescueFuelFrac: 0.5,   // fuel after a drift rescue, fraction of ship max
  rescueReliefSec: 10,   // after a rescue, fuel burn halves this long (invisible hand)
  lowFuelFrac: 0.25,     // fuel below this fraction of max: red gauge + J prompt
  jettisonFuelPerCargo: 5, // emergency rate: 1 cargo jettisoned = 5 fuel (a bad deal on purpose)
  jettisonMinCargo: 2,   // need at least this much cargo to jettison
};
// Ring multipliers live in sectors.js (SECTORS): fuel/oxygen burn scale
// by ring (INNER x1.0, MID x1.5/x1.3, OUTER x2.0/x1.8). Cargo, fuel and
// oxygen maxima are per-ship now (ships.js); TUNING holds no cargoMax.

// Planets, near layer first. `clue` marks which landing hands out a relic
// clue; `fuel` is what a landing refuels; `ore` gives one cargo of rare ore.
export const PLANETS = [
  {
    id: 'home', name: 'HOME', cn: '家园', x: -520, y: 240, r: 46,
    color: COLORS.homeBlue, kind: 'planet', fuel: 100, ore: 0, clue: 0,
    landmark: 'home',
    log: '首次发现 · 家园 HOME —— 出发的地方，淡蓝色的亮点。',
  },
  {
    id: 'moss', name: 'MOSS', cn: '苔原', x: 320, y: -380, r: 40,
    color: COLORS.mossGreen, kind: 'planet', fuel: 25, ore: 0, clue: 0,
    landmark: 'moons',
    log: '首次发现 · 苔原 MOSS —— 双子月下有液态水痕迹。',
  },
  {
    id: 'rust', name: 'RUST', cn: '锈原', x: 720, y: 320, r: 42,
    color: COLORS.rustOrange, kind: 'planet', fuel: 55, ore: 0, clue: 0,
    landmark: 'storm',
    log: '首次发现 · 锈原 RUST —— 风暴眼下埋着燃料。',
  },
  {
    id: 'crystal', name: 'CRYSTAL', cn: '晶洞', x: -920, y: -520, r: 44,
    color: COLORS.crystalPurple, kind: 'planet', fuel: 15, ore: 1, clue: 3,
    landmark: 'crystals',
    log: '首次发现 · 晶洞 CRYSTAL —— 紫色晶体，远航的燃料。',
  },
  {
    id: 'fog', name: 'FOG', cn: '雾海', x: 1120, y: -620, r: 46,
    color: COLORS.fogGrey, kind: 'planet', fuel: 25, ore: 0, clue: 2,
    landmark: 'clouds',
    log: '首次发现 · 雾海 FOG —— 云层下藏着遗迹入口。',
  },
  {
    id: 'wreck', name: 'WRECK', cn: '残骸', x: -1420, y: 420, r: 30,
    color: COLORS.wreckGrey, kind: 'station', fuel: 15, ore: 0, clue: 1,
    landmark: 'wreck',
    log: '首次发现 · 残骸 WRECK —— 断裂的环形站，还在闪。',
  },
  {
    id: 'halo', name: 'HALO', cn: '环带巨行星', x: 1800, y: 900, r: 110,
    color: COLORS.haloGold, kind: 'planet', fuel: 25, ore: 0, clue: 0,
    landmark: 'ring',
    log: '首次发现 · 环带巨行星 HALO —— 环带横贯天空。',
  },
  {
    id: 'signal', name: 'THE SIGNAL', cn: '终极发现', x: -2000, y: -1400, r: 48,
    color: COLORS.signalRed, kind: 'planet', fuel: 0, ore: 0, clue: 0,
    landmark: 'signal',
    log: '首次发现 · 终极发现 THE SIGNAL —— 红色星球，信号的源头。',
  },
];

export const CLUE_TEXT = {
  1: '线索 1/3 · 漂流日志 —— “我们找到了它，它一直在唱歌。”',
  2: '线索 2/3 · 遗迹铭文 —— “三把钥匙，一颗红星。”',
  3: '线索 3/3 · 晶体共鸣 —— 信号源头的位置亮起了。',
};

export const FINAL_TEXT = '终极发现 · THE SIGNAL —— 十二个发现，星图完成。';

export const STAR = { x: 0, y: 0, r: 60 };

// Fixed nebula blobs (world positions) so the deep field reads as space,
// not flat black. Low alpha, purple / blue / magenta only.
export const NEBULAE = [
  { x: -1200, y: -900, r: 900, color: '88,60,180' },
  { x: 900, y: -1100, r: 800, color: '40,90,160' },
  { x: 1500, y: 600, r: 950, color: '150,60,140' },
  { x: -1700, y: 900, r: 700, color: '50,80,150' },
  { x: 200, y: 1200, r: 850, color: '90,50,160' },
];

// Tiny seeded PRNG (mulberry32) for the starfield and per-run nudges.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
