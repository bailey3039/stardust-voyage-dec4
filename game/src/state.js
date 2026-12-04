// STARDUST VOYAGE - state.js (world state + rules).
// Knowledge is the only progress: the ship never upgrades, the log does.
// Fuel or oxygen hitting zero is never game over — the ship is towed home,
// loses half its cargo, and keeps its log (Norman: cheap error recovery).

import { PLANETS, STAR, TUNING, CLUE_TEXT, FINAL_TEXT, mulberry32, WORLD } from './config.js';

export function createState(seed) {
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
  const home = PLANETS[0];
  return {
    seed,
    stars,
    screen: 'title', // title | playing | paused | result
    time: 0,
    ship: {
      x: home.x + home.r + 90, y: home.y - 40,
      vx: 0, vy: 0, angle: -0.6,
      fuel: 100, oxygen: 100, cargo: 0, rare: 0,
      landed: null, landT: 0,
    },
    planets: PLANETS.map((p) => ({ ...p, discovered: false, clueGot: false })),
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
    stats: { landings: 0, rescues: 0, scans: 0, thrustSec: 0 },
    result: null,
  };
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
  const t = state.time;
  const mm = Math.floor(t / 60);
  const ss = Math.floor(t % 60).toString().padStart(2, '0');
  const count = discoveryCount(state);
  const rank = count >= 12
    ? (t < 600 ? '星图绘师' : '耐心探索者')
    : '信号追寻者';
  state.result = {
    timeText: mm + ':' + ss,
    first: count,
    rare: state.ship.rare,
    returns: state.stats.rescues,
    rank,
  };
  state.screen = 'result';
}

function rescue(state, reason) {
  const home = state.planets[0];
  state.ship.x = home.x + home.r + 90;
  state.ship.y = home.y - 40;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.fuel = TUNING.rescueFuel;
  state.ship.oxygen = 100;
  state.ship.cargo = Math.floor(state.ship.cargo / 2);
  state.ship.landed = null;
  state.ship.landT = 0;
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
  if (planet.fuel > 0) ship.fuel = Math.min(100, ship.fuel + planet.fuel);
  ship.oxygen = 100;
  if (planet.ore > 0 && ship.cargo < TUNING.cargoMax) {
    ship.cargo += planet.ore;
    ship.rare += planet.ore;
  }
  let fresh = false;
  if (!planet.discovered) {
    planet.discovered = true;
    pushLog(state, planet.log);
    fresh = true;
  }
  if (planet.id === 'signal') state.signalVisited = true;
  if (planet.clue > 0 && !planet.clueGot) {
    planet.clueGot = true;
    state.clues++;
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
// audio layer: {type: 'thrust'|'scan'|'land'|'discover'|'clue'|'rescue'|'final'|'lowfuel'}.
export function stepGame(state, c, dt) {
  const out = [];
  if (state.screen !== 'playing') return out;
  const ship = state.ship;
  state.time += dt;
  if (state.event.t > 0) state.event.t -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.slowmo > 0) state.slowmo -= dt;
  if (state.homeArrowT > 0) state.homeArrowT -= dt;
  if (state.scan.t > 0) {
    state.scan.t -= dt;
    state.scan.ring = Math.min(TUNING.scanRange, state.scan.ring + 620 * dt);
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

  // Aim: mouse leads, A/D nudge as backup.
  if (c.aimAngle !== null && c.aimAngle !== undefined) ship.angle = c.aimAngle;
  if (c.turnLeft) ship.angle -= 2.6 * dt;
  if (c.turnRight) ship.angle += 2.6 * dt;

  // Thrust is acceleration, not speed: let go and the ship keeps sliding.
  if (c.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * TUNING.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * TUNING.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - TUNING.fuelBurnPerSec * dt);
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
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > TUNING.maxSpeed) {
    ship.vx = (ship.vx / speed) * TUNING.maxSpeed;
    ship.vy = (ship.vy / speed) * TUNING.maxSpeed;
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

  // Oxygen drains faster the further you are from HOME.
  const home = state.planets[0];
  const homeD = Math.hypot(ship.x - home.x, ship.y - home.y);
  const drain = TUNING.oxygenBasePerSec + TUNING.oxygenFarPerSec * Math.min(1, homeD / TUNING.oxygenFarDist);
  ship.oxygen = Math.max(0, ship.oxygen - drain * dt);
  if (ship.fuel <= 20 && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
    out.push({ type: 'lowfuel' });
  }

  if (c.scanPressed) { doScan(state); out.push({ type: 'scan' }); }
  if (c.landPressed) {
    const before = discoveryCount(state);
    const cluesBefore = state.clues;
    if (doLand(state)) {
      out.push({ type: 'land' });
      if (discoveryCount(state) > before) out.push({ type: 'discover' });
      if (state.clues > cluesBefore) out.push({ type: 'clue' });
      if (state.finalDone) out.push({ type: 'final' });
    }
  }

  // Empty tank or empty air: drift rescue, never game over.
  if (ship.fuel <= 0) { rescue(state, 'fuel'); out.push({ type: 'rescue' }); }
  else if (ship.oxygen <= 0) { rescue(state, 'oxygen'); out.push({ type: 'rescue' }); }
  return out;
}

export function resetRun(state) {
  const fresh = createState(state.seed);
  fresh.muted = state.muted;
  fresh.screen = 'playing';
  return fresh;
}
