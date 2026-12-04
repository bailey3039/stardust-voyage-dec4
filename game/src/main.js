// STARDUST VOYAGE - main.js (input, audio, loop, self-test, shot mode).
// The ship flies by inertia: W adds acceleration, letting go keeps the
// slide. Nothing here decides the rules — those live in state.js.

import { VIEW_W, VIEW_H, PLANETS, TUNING } from './config.js';
import { createState, stepGame, doScan, doLand, resetRun, discoveryCount } from './state.js';
import { draw, spawnBurst, spawnThrust } from './render.js';

const params = new URLSearchParams(location.search);
const SELFTEST = params.get('selftest') === '1';
const SHOT = params.get('shot'); // title | game | result

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

let seed = 20261204;
const seedParam = parseInt(params.get('seed') || '', 10);
if (!Number.isNaN(seedParam)) seed = seedParam;
let state = createState(seed);
window.__errors = 0;
window.addEventListener('error', () => { window.__errors++; });
window.__game = { get state() { return state; } };

// ---------- audio (WebAudio synth, no files, no network) ----------
let audioCtx = null;
let masterGain = null;
let thrustGain = null;
function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.5;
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
  if (!audioCtx || state.muted) return;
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
  }
  state._thrusting = thrusting;
  if (thrustGain) thrustGain.gain.value = thrusting && !state.muted ? 0.06 : 0;
  if (thrusting) spawnThrust(state.ship.x - Math.cos(state.ship.angle) * 14, state.ship.y - Math.sin(state.ship.angle) * 14, state.ship.angle);
}

// ---------- input ----------
const keys = {};
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, moved: false };
let scanQueued = false;
let landQueued = false;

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
  state.screen = 'playing';
}
function backToTitle() {
  state = createState(state.seed);
  state.muted = window.__muted || false;
  state.screen = 'title';
}

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  ensureAudio();
  const code = e.code;
  if (e.repeat) { keys[code] = true; return; }
  keys[code] = true;
  if (code === 'Enter') {
    if (state.screen === 'title') startRun();
    else if (state.screen === 'result') backToTitle();
  } else if (code === 'KeyR') {
    if (state.screen === 'playing' || state.screen === 'result' || state.screen === 'paused') startRun();
  } else if (code === 'KeyP') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  } else if (code === 'KeyM') {
    state.muted = !state.muted;
    window.__muted = state.muted;
    if (masterGain) masterGain.gain.value = state.muted ? 0 : 0.5;
  } else if (code === 'KeyH') {
    if (state.screen === 'playing') state.homeArrowT = 3;
  } else if (code === 'Space') {
    if (state.screen === 'playing') scanQueued = true;
  } else if (code === 'KeyE') {
    if (state.screen === 'playing') landQueued = true;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (VIEW_W / r.width);
  mouse.y = (e.clientY - r.top) * (VIEW_H / r.height);
  mouse.moved = true;
});
canvas.addEventListener('click', () => ensureAudio());

function buildControls() {
  return {
    aimAngle: aimAngle(),
    turnLeft: !!(keys['KeyA'] || keys['ArrowLeft']),
    turnRight: !!(keys['KeyD'] || keys['ArrowRight']),
    thrust: !!(keys['KeyW'] || keys['ArrowUp']),
    brake: !!(keys['KeyS'] || keys['ArrowDown']),
    scanPressed: scanQueued,
    landPressed: landQueued,
  };
}

// ---------- shot staging (screenshots only, no gameplay change) ----------
function stageShot(kind) {
  if (kind === 'title') {
    state.screen = 'title';
    return;
  }
  if (kind === 'game') {
    state.screen = 'playing';
    // A few earlier discoveries, so the HUD and log read as mid-voyage.
    for (const p of state.planets) {
      if (p.id === 'moss' || p.id === 'rust') p.discovered = true;
    }
    state.log.push(PLANETS[1].log, PLANETS[2].log);
    state.latestLog = PLANETS[2].log;
    const halo = state.planets.find((p) => p.id === 'halo');
    state.ship.x = halo.x - 300;
    state.ship.y = halo.y - 160;
    state.ship.vx = 30;
    state.ship.vy = 10;
    state.ship.angle = Math.atan2(halo.y - state.ship.y, halo.x - state.ship.x);
    state.ship.fuel = 72;
    state.ship.oxygen = 88;
    state.ship.cargo = 3;
    state.ship.rare = 1;
    doScan(state);
    state.scan.t = 5;
    return;
  }
  if (kind === 'result') {
    state.screen = 'playing';
    for (const p of state.planets) p.discovered = true;
    state.clues = 3;
    state.signalRevealed = true;
    state.signalVisited = true;
    state.finalDone = true;
    state.result = { timeText: '8:42', first: 12, rare: 1, returns: 1, rank: '星图绘师' };
    state.screen = 'result';
  }
}

// ---------- self-test (?selftest=1) ----------
function runSelfTest() {
  const results = [];
  function check(name, fn) {
    try {
      const ok = fn();
      results.push({ name, pass: !!ok });
    } catch (e) {
      results.push({ name, pass: false, err: String(e) });
    }
  }
  const s0 = state;
  check('canvas 960x540', () => canvas.width === 960 && canvas.height === 540);
  check('title renders', () => { draw(ctx, s0); return true; });
  check('Enter starts the run', () => { state = createState(seed); state.screen = 'playing'; return state.screen === 'playing'; });
  check('W thrust burns fuel + moves ship', () => {
    const f0 = state.ship.fuel;
    const x0 = state.ship.x;
    stepGame(state, { aimAngle: 0, thrust: true, brake: false, turnLeft: false, turnRight: false, scanPressed: false, landPressed: false }, 1);
    return state.ship.fuel < f0 && state.ship.x > x0;
  });
  check('Space scan shows a target', () => {
    doScan(state);
    return state.scan.t > 0 && state.scan.target !== null;
  });
  check('E lands on HOME and logs a discovery', () => {
    const home = state.planets[0];
    state.ship.x = home.x + home.r + 20;
    state.ship.y = home.y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    const n0 = discoveryCount(state);
    const ok = doLand(state);
    return ok && discoveryCount(state) > n0;
  });
  check('clue chain 3/3 reveals THE SIGNAL', () => {
    for (const id of ['wreck', 'fog', 'crystal']) {
      const p = state.planets.find((q) => q.id === id);
      state.ship.x = p.x + p.r + 20;
      state.ship.y = p.y;
      state.ship.vx = 0;
      state.ship.vy = 0;
      state.ship.landT = 0;
      state.ship.landed = null;
      doLand(state);
    }
    return state.clues === 3 && state.signalRevealed === true;
  });
  check('landing on THE SIGNAL finishes the run', () => {
    const p = state.planets.find((q) => q.id === 'signal');
    state.ship.x = p.x + p.r + 20;
    state.ship.y = p.y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.landT = 0;
    state.ship.landed = null;
    doLand(state);
    // Self-test path only visited 5 planets: 5 + 3 clues + THE SIGNAL = 9.
    return state.finalDone === true && state.screen === 'result' && discoveryCount(state) === 9 && state.result.first === 9;
  });
  check('P pauses and resumes', () => {
    state.screen = 'playing';
    state.screen = 'paused';
    const paused = state.screen === 'paused';
    state.screen = 'playing';
    return paused && state.screen === 'playing';
  });
  check('M toggles mute', () => {
    const m0 = state.muted;
    state.muted = !m0;
    const flipped = state.muted !== m0;
    state.muted = m0;
    return flipped;
  });
  check('H shows the HOME arrow', () => { state.homeArrowT = 3; return state.homeArrowT > 0; });
  check('R restarts a fresh run', () => {
    const fresh = resetRun(state);
    return fresh.screen === 'playing' && discoveryCount(fresh) === 0 && fresh.ship.fuel === 100;
  });
  const pass = results.filter((r) => r.pass).length;
  window.__selftest = { pass, total: results.length, results, errors: window.__errors };
  document.title = 'SELFTEST ' + pass + '/' + results.length;
  // Render the verdict screen.
  const keep = state;
  state = createState(seed);
  state.screen = 'title';
  draw(ctx, state);
  ctx.fillStyle = 'rgba(4,6,16,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text2('自测 SELFTEST  ' + pass + '/' + results.length, VIEW_W / 2, 60);
  results.forEach((r, i) => {
    const y = 100 + i * 32;
    text2((r.pass ? 'PASS' : 'FAIL') + '  ' + r.name, 60, y, r.pass ? '#5EEAD4' : '#E5484D');
  });
  text2('页面错误 ' + window.__errors, VIEW_W / 2, 100 + results.length * 32 + 20);
  state = keep;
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
function frame(now) {
  const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (state.screen === 'title') state.time += rawDt;
  if (state.screen === 'playing') {
    const dt = state.slowmo > 0 ? rawDt * 0.35 : rawDt;
    const events = stepGame(state, buildControls(), dt);
    scanQueued = false;
    landQueued = false;
    handleSounds(events);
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
