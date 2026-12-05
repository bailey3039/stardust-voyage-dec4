// STARDUST VOYAGE - main.js (input, audio, loop, self-test, shot mode).
// The ship flies by inertia: W adds acceleration, letting go keeps the
// slide. Nothing here decides the rules — those live in state.js.
// v2: ship select (1/2/3 or click), archive load/save, star-chart reset
// (X on title/pause), J jettison, `?shot=outer` staging, 12-check
// self-test reporting window.__selftest.status ('PASS'/'FAIL') and
// window.__errors as an array.

import { VIEW_W, VIEW_H, PLANETS, TUNING } from './config.js';
import { createState, attachArchive, stepGame, doScan, doLand, resetRun, switchShip, discoveryCount } from './state.js';
import { SHIPS, shipById, SHIP_DEFAULT } from './ships.js';
import { ringFor, gateOpen } from './sectors.js';
import { MINERALS, nearestMineral, mineralsCollected, MINERAL_PICKUP_DIST } from './collection.js';
import { freshArchive, loadArchive, saveArchive, rankFor, discoveryScore, resetChart, dealMissions } from './progress.js';
import { draw, spawnBurst, spawnThrust } from './render.js';

const params = new URLSearchParams(location.search);
const SELFTEST = params.get('selftest') === '1';
const SHOT = params.get('shot'); // title | game | outer | result

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

let seed = 20261204;
const seedParam = parseInt(params.get('seed') || '', 10);
if (!Number.isNaN(seedParam)) seed = seedParam;

const SHIP_KEY = 'stardust.ship.v1';
function loadShipId() {
  try {
    const id = localStorage.getItem(SHIP_KEY);
    if (id && shipById(id)) return id;
  } catch (e) { /* no storage, fall through */ }
  return SHIP_DEFAULT;
}
function saveShipId(id) {
  try { localStorage.setItem(SHIP_KEY, id); } catch (e) { /* ignore */ }
}

let state = createState(seed, loadShipId(), 0);
const loaded = loadArchive();
attachArchive(state, loaded.archive);
window.__errors = [];
window.addEventListener('error', (ev) => {
  window.__errors.push(String((ev && ev.message) || 'error'));
});
window.__game = { get state() { return state; } };

// ---------- audio (WebAudio synth, no files, no network) ----------
let audioCtx = null;
let masterGain = null;
let thrustGain = null;
let muted = false;
function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = muted ? 0 : 0.5;
    masterGain.connect(audioCtx.destination);
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const filt = audioCtx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 320;
    thrustGain = audioCtx.createGain();
    thrustGain.gain.value = 0;
    osc.connect(filt);
    filt.connect(thrustGain);
    thrustGain.connect(masterGain);
    osc.start();
  } catch (e) { audioCtx = null; }
}
function beep(freq, dur, type, vol, delay) {
  if (!audioCtx || muted) return;
  try {
    const t0 = audioCtx.currentTime + (delay || 0);
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(masterGain);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  } catch (e) { /* audio is cosmetic */ }
}
function handleSounds(events) {
  let thrusting = false;
  for (const ev of events) {
    if (ev.type === 'thrust') thrusting = true;
    else if (ev.type === 'scanbeep') beep(660 + 420 * ev.strength, 0.08, 'sine', 0.07);
    else if (ev.type === 'scan') { beep(440, 0.3, 'sine', 0.1); beep(880, 0.25, 'sine', 0.08, 0.12); }
    else if (ev.type === 'land') beep(140, 0.25, 'triangle', 0.2);
    else if (ev.type === 'discover') { beep(523, 0.15, 'sine', 0.12); beep(659, 0.15, 'sine', 0.12, 0.1); beep(784, 0.3, 'sine', 0.12, 0.2); spawnBurst(state.ship.x, state.ship.y, '#5EEAD4'); }
    else if (ev.type === 'clue') { beep(392, 0.2, 'sine', 0.12); beep(587, 0.35, 'sine', 0.12, 0.15); }
    else if (ev.type === 'rescue') { beep(330, 0.4, 'sawtooth', 0.08); beep(220, 0.5, 'sawtooth', 0.08, 0.3); }
    else if (ev.type === 'final') { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.35, 'sine', 0.12, i * 0.14)); }
    else if (ev.type === 'lowfuel') beep(980, 0.05, 'square', 0.04);
    else if (ev.type === 'mineral') { beep(660, 0.1, 'sine', 0.1); beep(990, 0.18, 'sine', 0.1, 0.09); }
    else if (ev.type === 'mineralset') { [523, 659, 784, 1046, 1318].forEach((f, i) => beep(f, 0.25, 'sine', 0.11, i * 0.12)); }
    else if (ev.type === 'jettison') { beep(160, 0.25, 'sawtooth', 0.1); beep(90, 0.3, 'triangle', 0.12, 0.05); }
  }
  state._thrusting = thrusting;
  if (thrustGain) thrustGain.gain.value = thrusting && !muted ? 0.06 : 0;
  if (thrusting) spawnThrust(state.ship.x - Math.cos(state.ship.angle) * 14, state.ship.y - Math.sin(state.ship.angle) * 14, state.ship.angle);
}

// ---------- input ----------
const keys = {};
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, moved: false };
let scanQueued = false;
let landQueued = false;
let jettisonQueued = false;

function cameraFor(s) {
  const cx = Math.max(-2400 + VIEW_W / 2, Math.min(2400 - VIEW_W / 2, s.ship.x));
  const cy = Math.max(-1800 + VIEW_H / 2, Math.min(1800 - VIEW_H / 2, s.ship.y));
  return { x: cx, y: cy };
}

function aimAngle() {
  if (!mouse.moved) return null;
  const cam = cameraFor(state);
  const sx = state.ship.x - cam.x + VIEW_W / 2;
  const sy = state.ship.y - cam.y + VIEW_H / 2;
  return Math.atan2(mouse.y - sy, mouse.x - sx);
}

function startRun() {
  ensureAudio();
  state = resetRun(state);
  state.muted = muted;
  window.__game = { get state() { return state; } };
}
function backToTitle() {
  state = createState(state.seed, state.shipId, 0);
  attachArchive(state, loaded.archive);
  state.muted = muted;
  state.screen = 'title';
  window.__game = { get state() { return state; } };
}
function resetChartHere() {
  resetChart(state.archive);
  saveArchive(state.archive);
  state.event = { text: '星图已重置 · 档案与等级保留', t: 2.0 };
}
function selectShip(idx) {
  const ship = SHIPS[idx];
  if (!ship) return;
  state.shipId = ship.id;
  saveShipId(ship.id);
}

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  ensureAudio();
  const code = e.code;
  if (e.repeat) { keys[code] = true; return; }
  keys[code] = true;
  if (code === 'KeyM') {
    muted = !muted;
    state.muted = muted;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
    return;
  }
  if (state.screen === 'title') {
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') { selectShip(Number(code.slice(-1)) - 1); return; }
    if (code === 'KeyX') { resetChartHere(); return; }
    if (code === 'Enter' || code === 'Space') { startRun(); return; }
    return;
  }
  if (state.screen === 'playing') {
    if (code === 'Space') { scanQueued = true; return; }
    if (code === 'KeyE') { landQueued = true; return; }
    if (code === 'KeyJ') { jettisonQueued = true; return; }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      if (state.ship.landed === 'home') switchShip(state, SHIPS[Number(code.slice(-1)) - 1].id);
      return;
    }
    if (code === 'KeyH') { state.homeArrowT = 3; return; }
    if (code === 'KeyP' || code === 'Escape') { state.screen = 'paused'; return; }
    return;
  }
  if (state.screen === 'paused') {
    if (code === 'KeyP' || code === 'Escape') { state.screen = 'playing'; return; }
    if (code === 'KeyR') { startRun(); return; }
    if (code === 'KeyX') { resetChartHere(); return; }
    return;
  }
  if (state.screen === 'result') {
    if (code === 'Enter' || code === 'KeyR') { startRun(); return; }
    if (code === 'KeyT') { backToTitle(); return; }
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (VIEW_W / r.width);
  mouse.y = (e.clientY - r.top) * (VIEW_H / r.height);
  mouse.moved = true;
});
canvas.addEventListener('click', (e) => {
  ensureAudio();
  if (state.screen === 'title') {
    const rects = state.__titleRects || [];
    const cr = canvas.getBoundingClientRect();
    const x = (e.clientX - cr.left) * (VIEW_W / cr.width);
    const y = (e.clientY - cr.top) * (VIEW_H / cr.height);
    for (const r of rects) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { selectShip(r.idx); return; }
    }
    return;
  }
  if (state.screen === 'playing') landQueued = true;
});
window.addEventListener('beforeunload', () => { if (!SHOT) saveArchive(state.archive); });

function buildControls() {
  return {
    aimAngle: aimAngle(),
    turnLeft: !!(keys['KeyA'] || keys['ArrowLeft']),
    turnRight: !!(keys['KeyD'] || keys['ArrowRight']),
    thrust: !!(keys['KeyW'] || keys['ArrowUp']),
    brake: !!(keys['KeyS'] || keys['ArrowDown']),
    scanPressed: scanQueued,
    landPressed: landQueued,
    jettisonPressed: jettisonQueued,
  };
}

// ---------- shot staging (screenshots only; demo data in memory, never saved) ----------
function demoArchive() {
  const a = freshArchive();
  a.discovered = ['home', 'crystal', 'moss', 'rust', 'wreck', 'fog', 'halo'];
  a.minerals = ['moss-iron', 'rust-copper', 'fog-crystal', 'halo-gold'];
  a.runs = 5;
  a.bestTime = 480;
  a.charted = { home: 1, crystal: 2, moss: 3, rust: 4, wreck: 5, fog: 6, halo: 7 };
  a.wrecks = [{ x: 300, y: 200 }];
  return a;
}
function stageShot(kind) {
  if (kind === 'title') {
    attachArchive(state, demoArchive());
    state.screen = 'title';
    return;
  }
  if (kind === 'game') {
    const a = demoArchive();
    attachArchive(state, a);
    for (const id of a.minerals) state.minerals[id] = true;
    state.screen = 'playing';
    for (const p of state.planets) {
      if (p.id === 'moss' || p.id === 'rust') p.discovered = true;
    }
    state.log.push(PLANETS[1].log, PLANETS[2].log);
    state.latestLog = PLANETS[2].log;
    const m = MINERALS[0];
    state.ship.x = m.x + 25;
    state.ship.y = m.y - 15;
    state.ship.vx = 12;
    state.ship.vy = 6;
    state.ship.angle = Math.atan2(m.y - state.ship.y, m.x - state.ship.x);
    state.ship.fuel = Math.round(state.ship.fuelMax * 0.6);
    state.ship.oxygen = Math.round(state.ship.oxygenMax * 0.88);
    state.ship.cargo = 5;
    state.ship.rare = 1;
    doScan(state);
    state.scan.t = 5;
    return;
  }
  if (kind === 'outer') {
    const a = demoArchive();
    a.discovered = ['home', 'crystal', 'moss', 'rust', 'wreck', 'fog', 'halo', 'signal'];
    attachArchive(state, a);
    for (const id of a.minerals) state.minerals[id] = true;
    // Run-level discovery flags match the archive, so the HUD reads 8/12
    // (not 0/12) and the signal planet renders instead of its "?" smudge.
    for (const p of state.planets) {
      if (a.discovered.includes(p.id)) p.discovered = true;
    }
    state.signalRevealed = true;
    state.screen = 'playing';
    const halo = state.planets.find((p) => p.id === 'halo');
    state.ship.x = halo.x - 140;
    state.ship.y = halo.y + 70;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = Math.atan2(halo.y - state.ship.y, halo.x - state.ship.x);
    state.ship.fuel = Math.round(state.ship.fuelMax * 0.2);
    state.ship.oxygen = Math.round(state.ship.oxygenMax * 0.7);
    state.ship.cargo = 6;
    state.ring = 'OUTER';
    state.jettisonReady = true;
    return;
  }
  if (kind === 'result') {
    const a = demoArchive();
    a.signalDone = true;
    attachArchive(state, a);
    for (const id of a.minerals) state.minerals[id] = true;
    const missions = dealMissions(7);
    missions[0].done = true;
    missions[1].done = true;
    state.missions = missions;
    state.finalDone = true;
    state.time = 520;
    state.result = {
      timeText: '8:40',
      timeSec: 520,
      first: 11,
      minerals: 4,
      returns: 1,
      rank: '星图绘师',
      missions: missions.map((m) => ({ text: m.text, done: m.done })),
      rankBefore: '见习勘测员',
      rankAfter: '资深勘测员',
      promoted: true,
      signalDone: true,
    };
    state.screen = 'result';
  }
}

// ---------- self-test (?selftest=1): 12 checks ----------
function runSelfTest() {
  const results = [];
  const errors = [];
  function check(name, fn) {
    try {
      const ok = fn();
      results.push({ name, pass: !!ok });
      if (!ok) errors.push(name + ': assertion failed');
    } catch (e) {
      results.push({ name, pass: false, err: String(e) });
      errors.push(name + ': ' + String(e && e.message ? e.message : e));
    }
  }
  const idle = { aimAngle: null, thrust: false, brake: false, turnLeft: false, turnRight: false, scanPressed: false, landPressed: false, jettisonPressed: false };

  check('stars-deterministic', () => {
    const a = createState(7, 'albatross', 0);
    const b = createState(7, 'albatross', 0);
    return a.stars.length === 420 && a.stars[0].x === b.stars[0].x && a.stars[0].y === b.stars[0].y;
  });
  check('ships-no-dominant', () => {
    if (SHIPS.length !== 3) return false;
    for (const s of SHIPS) if (!(s.fuel && s.oxygen && s.scan && s.cargo && s.speed && s.turn)) return false;
    const a = shipById('albatross'), s = shipById('swift'), b = shipById('bulwark');
    return a.cargo !== s.cargo && s.cargo !== b.cargo && a.fuel !== s.fuel && s.fuel !== b.fuel
      && a.scan < s.scan && s.scan > b.scan && a.speed < s.speed && s.speed > b.speed;
  });
  check('rings-multipliers', () => {
    // Rings are measured from HOME (-520, 240): pick points whose
    // HOME-distance falls in each band. (0,0) is 573 from HOME: INNER.
    // (1000,240) is 1520 from HOME: MID. (2500,0) is 3029: OUTER.
    return ringFor(0, 0).id === 'INNER' && ringFor(1000, 240).id === 'MID' && ringFor(2500, 0).id === 'OUTER'
      && ringFor(1000, 240).fuelMul === 1.5 && ringFor(2500, 0).oxyMul === 1.8;
  });
  check('gate-threshold', () => gateOpen(5) === false && gateOpen(6) === true && gateOpen(12) === true);
  check('minerals-six-fixed', () => {
    if (MINERALS.length !== 6) return false;
    const n = nearestMineral(520, -180, {});
    return n.mineral && n.mineral.id === 'moss-iron' && n.dist < MINERAL_PICKUP_DIST;
  });
  check('archive-corrupt-safe', () => {
    let saved = null;
    try { saved = localStorage.getItem('stardust.archive.v1'); } catch (e) { /* no storage */ }
    try { localStorage.setItem('stardust.archive.v1', 'garbage{'); } catch (e) { return false; }
    const r = loadArchive();
    try {
      if (saved === null) localStorage.removeItem('stardust.archive.v1');
      else localStorage.setItem('stardust.archive.v1', saved);
    } catch (e) { /* ignore */ }
    return r.fresh === true && Array.isArray(r.archive.discovered) && r.archive.discovered.length === 0;
  });
  check('ranks-ladder', () => {
    if (rankFor(freshArchive()).name !== '见习勘测员') return false;
    const a = freshArchive();
    a.discovered = ['home', 'crystal', 'moss', 'rust'];
    return rankFor(a).name === '勘测员';
  });
  check('missions-three-distinct', () => {
    const m = dealMissions(42);
    return m.length === 3 && new Set(m.map((x) => x.id)).size === 3;
  });
  check('jettison-half-cargo', () => {
    const s = createState(9, 'albatross', 0);
    s.screen = 'playing';
    s.ship.fuel = 10;
    s.ship.cargo = 6;
    const before = s.ship.fuel;
    stepGame(s, { ...idle, jettisonPressed: true }, 0.016);
    return s.ship.cargo === 3 && s.ship.fuel === before + 15 && s.crates.length === 3 && s.stats.jettisons === 1;
  });
  check('land-refuels', () => {
    const s = createState(11, 'albatross', 0);
    s.screen = 'playing';
    // Park just outside HOME's edge: HOME sits at (-520, 240), r 46,
    // so (-464, 240) is 10px off the edge — inside landDist, speed 0.
    s.ship.x = -464; s.ship.y = 240; s.ship.vx = 0; s.ship.vy = 0;
    s.ship.fuel = 20; s.ship.oxygen = 30;
    stepGame(s, { ...idle, landPressed: true }, 0.016);
    return s.ship.landed === 'home' && s.ship.fuel > 20 && s.ship.oxygen === s.ship.oxygenMax;
  });
  check('scan-pulse', () => {
    const s = createState(13, 'albatross', 0);
    s.screen = 'playing';
    stepGame(s, { ...idle, scanPressed: true }, 0.016);
    return s.scan.t > 0 && s.stats.scans === 1;
  });
  check('rescue-not-gameover', () => {
    const s = createState(15, 'albatross', 0);
    s.screen = 'playing';
    s.ship.fuel = 0.1;
    s.ship.cargo = 6;
    stepGame(s, { ...idle, thrust: true }, 0.5);
    // Rescue tows the ship back to HOME's doorstep (-384, 200): check
    // distance from HOME (-520, 240), not from the origin (0, 0).
    return s.stats.rescues === 1 && s.ship.cargo === 3 && Math.hypot(s.ship.x + 520, s.ship.y - 240) < 300;
  });

  const pass = results.filter((r) => r.pass).length;
  window.__selftest = {
    status: pass === results.length ? 'PASS' : 'FAIL',
    pass,
    total: results.length,
    results,
    errors,
  };
  window.__errors = errors;
  document.title = 'SELFTEST ' + pass + '/' + results.length;
  // Verdict overlay over the title screen.
  draw(ctx, state);
  ctx.fillStyle = 'rgba(4,6,16,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text2('自测 SELFTEST  ' + pass + '/' + results.length, VIEW_W / 2, 60);
  results.forEach((r, i) => {
    const y = 100 + i * 32;
    text2((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name, 60, y, r.pass ? '#5EEAD4' : '#E5484D');
  });
  text2('页面错误 ' + window.__errors.length, VIEW_W / 2, 100 + results.length * 32 + 20);
  function text2(str, x, y, color) {
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = x === VIEW_W / 2 ? 'center' : 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || '#FFFFFF';
    ctx.fillText(str, x, y);
  }
}

// ---------- main loop ----------
let last = performance.now();
let saveT = 0;
function frame(now) {
  const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (state.screen === 'title') state.time += rawDt;
  if (state.screen === 'playing') {
    const dt = state.slowmo > 0 ? rawDt * 0.35 : rawDt;
    const events = stepGame(state, buildControls(), dt);
    scanQueued = false;
    landQueued = false;
    jettisonQueued = false;
    handleSounds(events);
    if (state.screen === 'result' && !state.archiveSaved) {
      state.archiveSaved = true;
      if (!SHOT) saveArchive(state.archive);
    }
    saveT += dt;
    if (saveT > 5 && !SHOT) {
      saveT = 0;
      saveArchive(state.archive);
    }
    if (SHOT === 'game' && state.scan.t <= 0) doScan(state);
  }
  draw(ctx, state);
  if (SHOT) window.__shotReady = true;
  requestAnimationFrame(frame);
}

if (SHOT) stageShot(SHOT);
if (SELFTEST) {
  draw(ctx, state);
  runSelfTest();
} else {
  requestAnimationFrame(frame);
}
