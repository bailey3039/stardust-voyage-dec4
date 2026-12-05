// STARDUST VOYAGE - progress.js (cross-run archive, ranks, missions).
// Persistent goals are the archive itself (MDA: single-run Discovery
// aesthetics upgraded to cross-run Narrative + Challenge; SDT: rank =
// competence, choosing ring/ship = autonomy, fleet telegrams =
// relatedness). The archive must always be trustworthy (Hodent): a failed
// read becomes a fresh archive, never wrong numbers.

import { mulberry32 } from './config.js';

export const ARCHIVE_KEY = 'stardust.archive.v1';
export const ARCHIVE_VERSION = 1;

export const RANKS = [
  { at: 0, name: '见习勘测员' },
  { at: 4, name: '勘测员' },
  { at: 8, name: '资深勘测员' },
  { at: 12, name: '领航员', needSignal: true },
  { at: 12, name: '星尘舰长', needSignal: true, needMinerals: 6 },
];

export function freshArchive() {
  return {
    v: ARCHIVE_VERSION,
    discovered: [],   // planet ids ever discovered
    signalDone: false,
    minerals: [],     // mineral ids ever collected
    bestTime: null,   // seconds, shortest full run
    runs: 0,
    charted: {},      // planet id -> chart order (hand-drawn star chart)
    wrecks: [],       // {x, y} rescue sites, hand-drawn red X on the chart
  };
}

export function loadArchive() {
  try {
    const raw = localStorage.getItem(ARCHIVE_KEY);
    if (!raw) return { archive: freshArchive(), fresh: true };
    const a = JSON.parse(raw);
    if (!a || a.v !== ARCHIVE_VERSION || !Array.isArray(a.discovered) || !Array.isArray(a.minerals)) {
      return { archive: freshArchive(), fresh: true };
    }
    if (typeof a.signalDone !== 'boolean') a.signalDone = false;
    if (typeof a.bestTime !== 'number') a.bestTime = null;
    if (typeof a.runs !== 'number') a.runs = 0;
    if (!a.charted || typeof a.charted !== 'object') a.charted = {};
    if (!Array.isArray(a.wrecks)) a.wrecks = [];
    return { archive: a, fresh: false };
  } catch (e) {
    return { archive: freshArchive(), fresh: true };
  }
}

export function saveArchive(a) {
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(a));
    return true;
  } catch (e) {
    return false;
  }
}

// Cumulative discovery score on the 12-point scale: planets + clues +
// THE SIGNAL. Clues ride on their planets (WRECK 1, FOG 2, CRYSTAL 3),
// so clue count = clue-planets discovered.
const CLUE_PLANETS = ['wreck', 'fog', 'crystal'];
export function discoveryScore(a) {
  let clues = 0;
  for (const id of CLUE_PLANETS) if (a.discovered.includes(id)) clues++;
  return a.discovered.length + clues + (a.signalDone ? 1 : 0);
}

export function rankFor(a) {
  const score = discoveryScore(a);
  const mins = a.minerals.length;
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (score < r.at) continue;
    if (r.needSignal && !a.signalDone) continue;
    if (r.needMinerals && mins < r.needMinerals) continue;
    rank = r;
  }
  return rank;
}

export function recordDiscovery(a, planetId) {
  if (!a.discovered.includes(planetId)) a.discovered.push(planetId);
  if (!(planetId in a.charted)) {
    let max = 0;
    for (const k in a.charted) max = Math.max(max, a.charted[k]);
    a.charted[planetId] = max + 1;
  }
}

export function recordMineral(a, mineralId) {
  if (!a.minerals.includes(mineralId)) a.minerals.push(mineralId);
}

export function recordWreck(a, x, y) {
  a.wrecks.push({ x: Math.round(x), y: Math.round(y) });
  if (a.wrecks.length > 12) a.wrecks.shift();
}

export function recordRun(a, result) {
  a.runs++;
  if (result && result.signalDone) a.signalDone = true;
  if (result && typeof result.timeSec === 'number') {
    if (a.bestTime === null || result.timeSec < a.bestTime) a.bestTime = result.timeSec;
  }
}

// Reset the star chart only: chart marks and wreck crosses go, but ranks,
// minerals and discoveries stay. Cleared planets re-chart when a later
// run discovers them again.
export function resetChart(a) {
  a.charted = {};
  a.wrecks = [];
}

// ---- mission cards: three per run, each tied to a resource trade-off
// (Costikyan: a goal that asks for no decision is a counter, not a goal).
export const MISSION_POOL = [
  { id: 'scan4', text: '本局扫描 4 个新发现', check: (s) => (s.runNew.planets + s.runNew.clues) >= 4 },
  { id: 'mineral2', text: '收集 2 块矿物', check: (s) => s.runNew.minerals >= 2 },
  { id: 'outer', text: '不被拖回一次抵达外环', check: (s) => s.reachedOuter && s.stats.rescues === 0 },
  { id: 'land3', text: '着陆 3 颗行星', check: (s) => s.stats.landings >= 3 },
  { id: 'clue1', text: '解开 1 条线索', check: (s) => s.clues >= 1 },
  { id: 'rich', text: '货舱装到一半以上', check: (s) => s.ship.cargo >= Math.ceil(s.ship.cargoMax / 2) },
];

export function dealMissions(seed) {
  const rng = mulberry32(seed);
  const pool = MISSION_POOL.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
  }
  return pool.slice(0, 3).map((m) => ({ id: m.id, text: m.text, done: false }));
}

export function missionDef(id) {
  for (const m of MISSION_POOL) if (m.id === id) return m;
  return null;
}

export function missionTick(state) {
  if (!state.missions) return;
  for (const m of state.missions) {
    if (m.done) continue;
    const def = missionDef(m.id);
    if (def) {
      try { if (def.check(state)) m.done = true; } catch (e) { /* a mission never breaks the run */ }
    }
  }
}
