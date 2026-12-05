// STARDUST VOYAGE - state.js (world state + rules).
// Knowledge is the only progress: the ship never upgrades, the log does.
// Fuel or oxygen hitting zero is never game over — the ship is towed home,
// loses half its cargo, and keeps its log (Norman: cheap error recovery).
// v2: three ships (ships.js), three rings (sectors.js), six minerals
// (collection.js), cross-run archive + ranks + missions (progress.js),
// and the J jettison — failure itself is a decision (Juul: failure must
// be cheap; Costikyan: a failure that asks for a decision is gameplay).

import { PLANETS, STAR, TUNING, CLUE_TEXT, FINAL_TEXT, mulberry32, WORLD } from './config.js';
import { shipById, SHIP_DEFAULT } from './ships.js';
import { ringFor, gateOpen, OUTER_GATE_NEED } from './sectors.js';
import { nearestMineral, mineralsCollected, MINERAL_PICKUP_DIST, MINERAL_SET_TITLE } from './collection.js';
import { freshArchive, dealMissions, missionTick, recordDiscovery, recordMineral, recordWreck, recordRun, rankFor, discoveryScore } from './progress.js';

export function createState(seed, shipId, runIndex) {
  const rng = mulberry32(seed);
  // Deterministic starfield: 420 stars spread over the world.
  const stars = [];
  for (let i = 0; i < 420; i++) {
    stars.push({
      x: WORLD.minX + rng() * (WORLD.maxX - WORLD.minX),
      y: WORLD.minY + rng() * (WORLD.maxY - WORLD.minY),
      r: 0.6 + rng() * 1.5,
      tw: rng() * Math.PI * 2,
    });
  }
  const ship = shipById(shipId || SHIP_DEFAULT);
  const home = PLANETS[0];
  const st = {
    seed,
    stars,
    screen: 'title', // title | playing | paused | result
    time: 0,
    shipId: ship.id,
    ship: {
      x: home.x + home.r + 90, y: home.y - 40,
      vx: 0, vy: 0, angle: -0.6,
      fuel: ship.fuel, oxygen: ship.oxygen, cargo: 0, rare: 0,
      fuelMax: ship.fuel, oxygenMax: ship.oxygen, cargoMax: ship.cargo,
      scanRange: TUNING.scanRange * ship.scan / 120,
      speedMul: ship.speed, turnMul: ship.turn,
      landed: null, landT: 0,
    },
    planets: PLANETS.map((p) => ({ ...p, discovered: false, clueGot: false })),
    minerals: {},
    log: [],
    latestLog: '',
    clues: 0,
    signalRevealed: false,
    signalVisited: false,
    finalDone: false,
    scan: { t: 0, ring: 0, target: null, strength: 0, beepT: 0 },
    event: { text: '', t: 0 },
    shake: 0,
    slowmo: 0,
    muted: false,
    homeArrowT: 0,
    stats: { landings: 0, rescues: 0, scans: 0, thrustSec: 0, jettisons: 0 },
    result: null,
    // v2: archive, ranks, missions, rings, crates
    archive: freshArchive(),
    rankAtStart: '见习勘测员',
    missions: dealMissions(seed + 101 * (runIndex || 0)),
    runNew: { planets: 0, clues: 0, minerals: 0 },
    reachedOuter: false,
    ring: 'INNER',
    gateLocked: false,
    gateMsgT: 0,
    reliefT: 0,
    crates: [],
    jettisonReady: false,
    archiveSaved: false,
  };
  st.rankAtStart = rankFor(st.archive).name;
  return st;
}

// Attach the real (loaded) archive after createState: rank-at-start must
// be read from it, not from the fresh placeholder.
export function attachArchive(state, archive) {
  state.archive = archive || freshArchive();
  state.rankAtStart = rankFor(state.archive).name;
}

export function discoveryCount(state) {
  let n = 0;
  for (const p of state.planets) if (p.discovered) n++;
  return n + state.clues + (state.finalDone ? 1 : 0);
}

export function nearestPlanet(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    const d = Math.hypot(p.x - x, p.y - y) - p.r;
    if (d < bestD) { bestD = d; best = p; }
  }
  return { planet: best, edgeDist: bestD };
}

function pushLog(state, text) {
  state.log.push(text);
  state.latestLog = text;
}

function banner(state, text, sec) {
  state.event = { text, t: sec || 1.6 };
}

function maybeFinal(state) {
  if (state.finalDone) return;
  if (state.clues >= 3 && state.signalVisited) {
    state.finalDone = true;
    pushLog(state, FINAL_TEXT);
    banner(state, '终极发现 · THE SIGNAL', 2.2);
    state.slowmo = 0.25;
    state.shake = 0.1;
    finishRun(state);
  }
}

function finishRun(state) {
  missionTick(state);
  const t = state.time;
  const mm = Math.floor(t / 60);
  const ss = Math.floor(t % 60).toString().padStart(2, '0');
  const count = discoveryCount(state);
  const rank = count >= 12
    ? (t < 600 ? '星图绘师' : '耐心探索者')
    : '信号追寻者';
  const rankBefore = state.rankAtStart;
  const mins = mineralsCollected(state.minerals);
  recordRun(state.archive, { signalDone: state.finalDone, timeSec: state.finalDone ? t : null });
  const rankAfter = rankFor(state.archive).name;
  state.result = {
    timeText: mm + ':' + ss,
    timeSec: t,
    first: count,
    minerals: mins,
    returns: state.stats.rescues,
    rank,
    missions: state.missions.map((m) => ({ text: m.text, done: m.done })),
    rankBefore,
    rankAfter,
    promoted: rankAfter !== rankBefore,
    signalDone: state.finalDone,
  };
  state.screen = 'result';
}

function rescue(state, reason) {
  recordWreck(state.archive, state.ship.x, state.ship.y);
  const home = state.planets[0];
  state.ship.x = home.x + home.r + 90;
  state.ship.y = home.y - 40;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.fuel = Math.round(state.ship.fuelMax * TUNING.rescueFuelFrac);
  state.ship.oxygen = state.ship.oxygenMax;
  state.ship.cargo = Math.floor(state.ship.cargo / 2);
  state.ship.landed = null;
  state.ship.landT = 0;
  state.reliefT = TUNING.rescueReliefSec;
  state.stats.rescues++;
  banner(state, reason === 'fuel' ? '燃料耗尽 · 漂流求救，已拖回母星' : '氧气耗尽 · 漂流求救，已拖回母星', 2.4);
}

// Land on the nearest planet when close and slow enough. Returns true when
// a landing happened. E is the only way in; flying into a planet at speed
// just bounces the ship off softly, it never destroys it.
export function doLand(state) {
  const ship = state.ship;
  if (ship.landed || ship.landT > 0) return false;
  const { planet, edgeDist } = nearestPlanet(state, ship.x, ship.y);
  if (!planet) return false;
  if (planet.id === 'signal' && !state.signalRevealed) return false;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (edgeDist > TUNING.landDist || speed > TUNING.landMaxSpeed) return false;
  ship.landed = planet.id;
  ship.landT = TUNING.landFreezeSec;
  ship.vx = 0;
  ship.vy = 0;
  state.stats.landings++;
  if (planet.fuel > 0) ship.fuel = Math.min(ship.fuelMax, ship.fuel + planet.fuel);
  ship.oxygen = ship.oxygenMax;
  if (planet.ore > 0 && ship.cargo < ship.cargoMax) {
    ship.cargo += planet.ore;
    ship.rare += planet.ore;
  }
  let fresh = false;
  if (!planet.discovered) {
    planet.discovered = true;
    state.runNew.planets++;
    recordDiscovery(state.archive, planet.id);
    pushLog(state, planet.log);
    fresh = true;
  }
  if (planet.id === 'signal') state.signalVisited = true;
  if (planet.clue > 0 && !planet.clueGot) {
    planet.clueGot = true;
    state.clues++;
    state.runNew.clues++;
    pushLog(state, CLUE_TEXT[planet.clue]);
    banner(state, '线索 ' + state.clues + '/3 · ' + planet.cn, 2.0);
    if (state.clues >= 3) state.signalRevealed = true;
  } else if (fresh) {
    banner(state, '首次发现 · ' + planet.cn + ' ' + planet.name, 1.6);
    state.shake = 0.1;
  } else {
    banner(state, '着陆 · ' + planet.cn + ' ' + planet.name + '（补给完成）', 1.2);
  }
  maybeFinal(state);
  if (state.screen === 'playing' && discoveryCount(state) >= 12 && !state.finalDone) {
    // All twelve without the final flag (edge case): still finish.
    finishRun(state);
  }
  return true;
}

// Pick up the nearest uncollected mineral sample: fly within range and
// press E. Minerals are never cargo and never jettisoned — the set is the
// collection, and the set is what the rank ladder counts.
export function tryCollectMineral(state) {
  const ship = state.ship;
  const { mineral, dist } = nearestMineral(ship.x, ship.y, state.minerals);
  if (!mineral || dist > MINERAL_PICKUP_DIST) return false;
  state.minerals[mineral.id] = true;
  state.runNew.minerals++;
  recordMineral(state.archive, mineral.id);
  const n = mineralsCollected(state.minerals);
  pushLog(state, '矿物样本 · ' + mineral.cn + ' ' + mineral.name + '（' + n + '/6）');
  if (n >= 6) {
    banner(state, '矿物套装集齐 · 称号“' + MINERAL_SET_TITLE + '”', 2.4);
  } else if (n === 5) {
    banner(state, '矿物样本 · ' + mineral.cn + ' —— 还差 1 块集齐', 2.0);
  } else {
    banner(state, '矿物样本 · ' + mineral.cn + '（' + n + '/6）', 1.6);
  }
  state.shake = 0.08;
  return true;
}

// Jettison half the ore cargo for emergency fuel. A deliberately bad rate
// (1 cargo = 5 fuel): the decision must hurt, or it is not a decision.
// Minerals are never jettisoned. Crates drift out of the stern so the
// choice is visible, not just a number.
export function doJettison(state) {
  const ship = state.ship;
  if (ship.cargo < TUNING.jettisonMinCargo) return false;
  if (ship.fuel >= ship.fuelMax) return false;
  const n = Math.floor(ship.cargo / 2);
  if (n < 1) return false;
  ship.cargo -= n;
  ship.fuel = Math.min(ship.fuelMax, ship.fuel + n * TUNING.jettisonFuelPerCargo);
  for (let i = 0; i < n; i++) {
    const a = ship.angle + Math.PI + (Math.random() - 0.5) * 0.9;
    state.crates.push({
      x: ship.x - Math.cos(ship.angle) * 16,
      y: ship.y - Math.sin(ship.angle) * 16,
      vx: Math.cos(a) * (50 + Math.random() * 60) + ship.vx * 0.4,
      vy: Math.sin(a) * (50 + Math.random() * 60) + ship.vy * 0.4,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 4,
      life: 2.5, max: 2.5,
    });
  }
  state.stats.jettisons++;
  banner(state, '抛弃 ' + n + ' 件货物 · 换取应急燃料', 1.8);
  return true;
}

// Scan: one pulse, shows the nearest undiscovered target's direction and
// strength for a few seconds. Beeps speed up as you close in.
export function doScan(state) {
  const ship = state.ship;
  let target = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.discovered && p.id !== 'signal') continue;
    if (p.id === 'signal' && !state.signalRevealed) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < bestD) { bestD = d; target = p; }
  }
  state.scan.t = TUNING.scanShowSec;
  state.scan.ring = 0;
  state.scan.target = target;
  state.scan.strength = target ? Math.max(0, 1 - bestD / 2200) : 0;
  state.scan.beepT = 0;
  state.stats.scans++;
}

// One fixed step of the simulation. `c` is the controls object built by
// main.js from keyboard + mouse. Returns an array of sound events for the
// audio layer: {type: 'thrust'|'scan'|'land'|'discover'|'clue'|'rescue'|'final'|'lowfuel'|'mineral'|'mineralset'|'jettison'}.
export function stepGame(state, c, dt) {
  const out = [];
  if (state.screen !== 'playing') return out;
  const ship = state.ship;
  state.time += dt;
  if (state.event.t > 0) state.event.t -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.slowmo > 0) state.slowmo -= dt;
  if (state.homeArrowT > 0) state.homeArrowT -= dt;
  if (state.gateMsgT > 0) state.gateMsgT -= dt;
  if (state.reliefT > 0) state.reliefT -= dt;
  if (state.scan.t > 0) {
    state.scan.t -= dt;
    state.scan.ring = Math.min(ship.scanRange, state.scan.ring + 620 * dt);
    if (state.scan.target) {
      state.scan.beepT -= dt;
      if (state.scan.beepT <= 0) {
        state.scan.beepT = 1.0 - 0.7 * state.scan.strength;
        out.push({ type: 'scanbeep', strength: state.scan.strength });
      }
    }
  }

  // Frozen while parked after a landing.
  if (ship.landT > 0) {
    ship.landT -= dt;
    if (ship.landT <= 0) ship.landed = null;
    return out;
  }

  // Ring now: difficulty is where the ship is, not a menu.
  const ring = ringFor(ship.x, ship.y);
  state.ring = ring.id;
  if (ring.id === 'OUTER') state.reachedOuter = true;

  // Aim: mouse leads, A/D nudge as backup.
  if (c.aimAngle !== null && c.aimAngle !== undefined) ship.angle = c.aimAngle;
  if (c.turnLeft) ship.angle -= 2.6 * ship.turnMul * dt;
  if (c.turnRight) ship.angle += 2.6 * ship.turnMul * dt;

  // Thrust is acceleration, not speed: let go and the ship keeps sliding.
  // Burn scales with the ring, and halves for a while after a rescue
  // (an invisible hand — the player only feels the recovery).
  if (c.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * TUNING.thrustAccel * ship.speedMul * dt;
    ship.vy += Math.sin(ship.angle) * TUNING.thrustAccel * ship.speedMul * dt;
    let burn = TUNING.fuelBurnPerSec * ring.fuelMul;
    if (state.reliefT > 0) burn *= 0.5;
    ship.fuel = Math.max(0, ship.fuel - burn * dt);
    state.stats.thrustSec += dt;
    out.push({ type: 'thrust' });
  }
  if (c.brake) {
    ship.vx *= Math.max(0, 1 - TUNING.brakePerSec * dt);
    ship.vy *= Math.max(0, 1 - TUNING.brakePerSec * dt);
  } else {
    ship.vx *= Math.max(0, 1 - TUNING.dragPerSec * dt);
    ship.vy *= Math.max(0, 1 - TUNING.dragPerSec * dt);
  }
  const maxSpeed = TUNING.maxSpeed * ship.speedMul;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft world edge: push back instead of stopping dead.
  if (ship.x < WORLD.minX) { ship.x = WORLD.minX; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.maxX) { ship.x = WORLD.maxX; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < WORLD.minY) { ship.y = WORLD.minY; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.maxY) { ship.y = WORLD.maxY; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Soft planet collision: slide off, never destroyed.
  for (const p of state.planets) {
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = p.r + 10;
    if (d > 0 && d < min) {
      ship.x = p.x + (dx / d) * min;
      ship.y = p.y + (dy / d) * min;
      const dot = (ship.vx * dx + ship.vy * dy) / d;
      if (dot < 0) { ship.vx -= (dot * dx) / d; ship.vy -= (dot * dy) / d; }
    }
  }

  // Outer-ring skill gate: without 6 cumulative discoveries the ship is
  // pushed back to the boundary (the gate is a wall with a sign, not a
  // menu). Message throttled so it does not spam every frame.
  const gateOpenNow = gateOpen(discoveryScore(state.archive));
  state.gateLocked = !gateOpenNow;
  const ringAfter = ringFor(ship.x, ship.y);
  if (ringAfter.id === 'OUTER' && !gateOpenNow) {
    const home = state.planets[0];
    const dx = ship.x - home.x;
    const dy = ship.y - home.y;
    const d = Math.hypot(dx, dy) || 1;
    ship.x = home.x + (dx / d) * 1990;
    ship.y = home.y + (dy / d) * 1990;
    const dot = (ship.vx * dx + ship.vy * dy) / d;
    if (dot > 0) { ship.vx -= (dot * dx) / d; ship.vy -= (dot * dy) / d; }
    state.ring = 'MID';
    if (state.gateMsgT <= 0) {
      banner(state, '外环未解锁 · 需要 ' + OUTER_GATE_NEED + ' 个发现（当前 ' + discoveryScore(state.archive) + '/6）', 2.4);
      state.gateMsgT = 3;
    }
  } else {
    state.ring = ringAfter.id;
    if (state.ring === 'OUTER') state.reachedOuter = true;
  }

  // Oxygen drains faster the further you are from HOME, and faster in
  // the outer rings.
  const ringNow = ringFor(ship.x, ship.y);
  const home = state.planets[0];
  const homeD = Math.hypot(ship.x - home.x, ship.y - home.y);
  const drain = (TUNING.oxygenBasePerSec + TUNING.oxygenFarPerSec * Math.min(1, homeD / TUNING.oxygenFarDist)) * ringNow.oxyMul;
  ship.oxygen = Math.max(0, ship.oxygen - drain * dt);

  // Low fuel: beep, and the J prompt becomes available.
  const fuelFrac = ship.fuel / ship.fuelMax;
  state.jettisonReady = fuelFrac < TUNING.lowFuelFrac && ship.cargo >= TUNING.jettisonMinCargo;
  if (fuelFrac < TUNING.lowFuelFrac && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
    out.push({ type: 'lowfuel' });
  }

  if (c.scanPressed) { doScan(state); out.push({ type: 'scan' }); }
  if (c.landPressed) {
    const before = discoveryCount(state);
    const cluesBefore = state.clues;
    if (tryCollectMineral(state)) {
      out.push({ type: 'mineral' });
      if (mineralsCollected(state.minerals) >= 6) out.push({ type: 'mineralset' });
    } else if (doLand(state)) {
      out.push({ type: 'land' });
      if (discoveryCount(state) > before) out.push({ type: 'discover' });
      if (state.clues > cluesBefore) out.push({ type: 'clue' });
      if (state.finalDone) out.push({ type: 'final' });
    }
  }
  if (c.jettisonPressed) {
    if (doJettison(state)) out.push({ type: 'jettison' });
  }

  // Jettisoned crates drift and fade.
  for (let i = state.crates.length - 1; i >= 0; i--) {
    const cr = state.crates[i];
    cr.life -= dt;
    if (cr.life <= 0) { state.crates.splice(i, 1); continue; }
    cr.x += cr.vx * dt;
    cr.y += cr.vy * dt;
    cr.rot += cr.vr * dt;
    cr.vx *= Math.max(0, 1 - 0.4 * dt);
    cr.vy *= Math.max(0, 1 - 0.4 * dt);
  }

  missionTick(state);

  // Empty tank or empty air: drift rescue, never game over.
  if (ship.fuel <= 0) { rescue(state, 'fuel'); out.push({ type: 'rescue' }); }
  else if (ship.oxygen <= 0) { rescue(state, 'oxygen'); out.push({ type: 'rescue' }); }
  return out;
}

export function resetRun(state) {
  const archive = state.archive;
  const fresh = createState(state.seed, state.shipId, archive ? archive.runs : 0);
  fresh.muted = state.muted;
  fresh.screen = 'playing';
  attachArchive(fresh, archive);
  return fresh;
}

// Swap ships while docked at HOME: free, cargo stays, maxima follow the
// new hull (fuel/oxygen clamp to the new maxima, never above them).
export function switchShip(state, shipId) {
  const ship = shipById(shipId);
  if (!ship || state.ship.landed !== 'home') return false;
  state.shipId = ship.id;
  state.ship.fuelMax = ship.fuel;
  state.ship.oxygenMax = ship.oxygen;
  state.ship.cargoMax = ship.cargo;
  state.ship.scanRange = TUNING.scanRange * ship.scan / 120;
  state.ship.speedMul = ship.speed;
  state.ship.turnMul = ship.turn;
  state.ship.fuel = Math.min(state.ship.fuel, ship.fuel);
  state.ship.oxygen = Math.min(state.ship.oxygen, ship.oxygen);
  state.ship.cargo = Math.min(state.ship.cargo, ship.cargo);
  banner(state, '换船 · ' + ship.cn + ' ' + ship.name + '（货物保留）', 1.6);
  return true;
}
