// STARDUST VOYAGE - render.js (drawing only, no rules).
// Three visual focuses per frame (McCloud): the ship, the target, the HUD.
// Everything else stays dark, small, and out of the way.
// v2: per-ship silhouettes + colors (ships.js), ring boundaries + HUD ring
// name/stars (sectors.js), mineral nodes + HUD checklist (collection.js),
// hand-drawn star chart layer from the archive (progress.js: charted
// planets in discovery order, wreck red crosses), jettisoned-crate
// particles, J prompt + mineral pickup prompt, title-screen ship cards +
// captain archive panel + chart preview, result-screen mission ticks and
// rank promotion.

import { VIEW_W, VIEW_H, COLORS, STAR, NEBULAE, PLANETS, TUNING, mulberry32 } from './config.js';
import { discoveryCount } from './state.js';
import { SHIPS, shipById } from './ships.js';
import { SECTORS, ringFor } from './sectors.js';
import { MINERALS, nearestMineral, mineralsCollected, MINERAL_PICKUP_DIST } from './collection.js';
import { rankFor, discoveryScore } from './progress.js';

// Particle pool lives here: thrust sparks + discovery bursts. Main.js
// spawns them; draw() steps and paints them.
const particles = [];
export function spawnThrust(x, y, angle) {
  if (particles.length > 240) return;
  const spread = 0.5;
  const a = angle + Math.PI + (Math.random() - 0.5) * spread;
  const sp = 60 + Math.random() * 90;
  particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35, max: 0.35, r: 2 + Math.random() * 2, color: '#FBBF24' });
}
export function spawnBurst(x, y, color) {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 160;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, max: 0.7, r: 2 + Math.random() * 2.5, color });
  }
}

function text(ctx, str, x, y, font, fill, align, outline) {
  ctx.font = font;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = outline || 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = fill || COLORS.hudText;
  ctx.fillText(str, x, y);
}

function cameraFor(state) {
  const s = state.ship;
  const cx = Math.max(-2400 + VIEW_W / 2, Math.min(2400 - VIEW_W / 2, s.x));
  const cy = Math.max(-1800 + VIEW_H / 2, Math.min(1800 - VIEW_H / 2, s.y));
  return { x: cx, y: cy };
}

// ---- hand-drawn helpers: a sketch line is never perfectly straight.
// Seeded jitter keeps the wobble stable frame to frame (no flicker).
function jitterLine(ctx, x1, y1, x2, y2, seed) {
  const rng = mulberry32(seed);
  const segs = 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const dx = (x2 - x1) / segs;
  const dy = (y2 - y1) / segs;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  for (let i = 1; i < segs; i++) {
    const wob = (rng() - 0.5) * 7;
    ctx.lineTo(x1 + dx * i + nx * wob, y1 + dy * i + ny * wob);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function wobblyCircle(ctx, x, y, r, seed) {
  const rng = mulberry32(seed);
  ctx.beginPath();
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (1 + (rng() - 0.5) * 0.10);
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawRedX(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
  ctx.stroke();
}

function drawNebulae(ctx, cam) {
  for (const n of NEBULAE) {
    const sx = n.x - cam.x + VIEW_W / 2;
    const sy = n.y - cam.y + VIEW_H / 2;
    if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, 'rgba(' + n.color + ',0.20)');
    g.addColorStop(1, 'rgba(' + n.color + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
}

function drawStars(ctx, state, cam) {
  for (const s of state.stars) {
    const sx = s.x - cam.x + VIEW_W / 2;
    const sy = s.y - cam.y + VIEW_H / 2;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    const tw = 0.55 + 0.45 * Math.sin(state.time * 1.5 + s.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = '#DCE6FF';
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSun(ctx, cam, t) {
  const sx = STAR.x - cam.x + VIEW_W / 2;
  const sy = STAR.y - cam.y + VIEW_H / 2;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, STAR.r * 3.2);
  glow.addColorStop(0, 'rgba(251,191,36,0.55)');
  glow.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - STAR.r * 3.2, sy - STAR.r * 3.2, STAR.r * 6.4, STAR.r * 6.4);
  const g = ctx.createRadialGradient(sx - 14, sy - 14, 6, sx, sy, STAR.r);
  g.addColorStop(0, '#FEF3C7');
  g.addColorStop(0.6, '#FBBF24');
  g.addColorStop(1, '#D97706');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, STAR.r, 0, Math.PI * 2);
  ctx.fill();
  void t;
}

function planetGradient(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.25, color);
  g.addColorStop(1, '#0B1030');
  return g;
}

function drawPlanet(ctx, p, cam, state) {
  const sx = p.x - cam.x + VIEW_W / 2;
  const sy = p.y - cam.y + VIEW_H / 2;
  if (sx < -p.r * 3 || sx > VIEW_W + p.r * 3 || sy < -p.r * 3 || sy > VIEW_H + p.r * 3) return;
  // Faint orbit ring around the star.
  ctx.strokeStyle = 'rgba(220,230,255,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(STAR.x - cam.x + VIEW_W / 2, STAR.y - cam.y + VIEW_H / 2, Math.hypot(p.x - STAR.x, p.y - STAR.y), 0, Math.PI * 2);
  ctx.stroke();

  if (p.id === 'signal' && !state.signalRevealed) {
    // Unrevealed: a dim red smudge with a question mark, nothing more.
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(state.time * 2);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    text(ctx, '?', sx, sy, 'bold 34px sans-serif', '#FFFFFF', 'center', 3);
    return;
  }
  if (p.landmark === 'ring') {
    // HALO: wide ring first, then the body, so the ring reads behind it.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(232,196,122,0.85)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.9, p.r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,200,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.65, p.r * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = planetGradient(ctx, sx, sy, p.r, p.color);
  ctx.beginPath();
  ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // One landmark per planet, drawn from its own shape.
  ctx.save();
  ctx.translate(sx, sy);
  if (p.landmark === 'moons') {
    ctx.fillStyle = '#E8EDF5';
    ctx.beginPath(); ctx.arc(-p.r * 0.7, -p.r * 0.55, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.r * 0.55, -p.r * 0.8, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(0, p.r * 0.3, p.r * 0.55, p.r * 0.18, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (p.landmark === 'storm') {
    ctx.strokeStyle = 'rgba(255,220,180,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(6, -4, p.r * 0.45, 0.3, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(6, -4, p.r * 0.22, 1.2, Math.PI * 1.9); ctx.stroke();
  } else if (p.landmark === 'crystals') {
    ctx.fillStyle = '#E9D5FF';
    for (const [cx, cy, h] of [[-14, 6, 20], [2, -2, 26], [16, 8, 16]]) {
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + h * 0.4);
      ctx.lineTo(cx, cy - h * 0.6);
      ctx.lineTo(cx + 6, cy + h * 0.4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (p.landmark === 'clouds') {
    ctx.fillStyle = 'rgba(230,238,248,0.5)';
    for (const [cx, cy, rx] of [[-12, -6, 18], [8, 4, 22], [0, 12, 14]]) {
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.landmark === 'wreck') {
    ctx.strokeStyle = '#C7D0DB';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, p.r * 0.9, 0.2, Math.PI * 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, p.r * 0.9, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    const blink = 0.5 + 0.5 * Math.sin(state.time * 4);
    ctx.fillStyle = 'rgba(232,121,249,' + blink.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(p.r * 0.7, -p.r * 0.6, 4, 0, Math.PI * 2); ctx.fill();
  } else if (p.landmark === 'home') {
    ctx.fillStyle = '#E8EDF5';
    ctx.beginPath(); ctx.arc(-p.r * 0.6, -p.r * 0.5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(p.r * 0.1, p.r * 0.35, p.r * 0.5, p.r * 0.16, -0.3, 0, Math.PI * 2); ctx.fill();
  } else if (p.landmark === 'signal') {
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3);
    ctx.strokeStyle = 'rgba(232,121,249,' + pulse.toFixed(2) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, p.r + 10 + pulse * 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  // Name tag under discovered planets; a "?" under the unrevealed signal
  // is handled above. Undiscovered planets stay unnamed (curiosity first).
  if (p.discovered) {
    text(ctx, p.cn + ' ' + p.name, sx, sy + p.r + 16, 'bold 13px sans-serif', '#FFFFFF', 'center', 2);
  }
}

// ---- ship silhouettes: one shape per ship, drawn pointing +x.
// ALBATROSS: broad dart. SWIFT: slim needle with swept wings.
// BULWARK: chunky freighter hull with two cargo pods.
function shipPath(ctx, shipId) {
  ctx.beginPath();
  if (shipId === 'swift') {
    ctx.moveTo(24, 0);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-16, -13);
    ctx.lineTo(-8, -3);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-8, 3);
    ctx.lineTo(-16, 13);
    ctx.lineTo(-10, 5);
    ctx.closePath();
  } else if (shipId === 'bulwark') {
    ctx.moveTo(16, 0);
    ctx.lineTo(8, -11);
    ctx.lineTo(-10, -11);
    ctx.lineTo(-17, -5);
    ctx.lineTo(-17, 5);
    ctx.lineTo(-10, 11);
    ctx.lineTo(8, 11);
    ctx.closePath();
  } else {
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
  }
}

function drawShipShape(ctx, shipId, color, scale) {
  ctx.save();
  ctx.scale(scale || 1, scale || 1);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  shipPath(ctx, shipId);
  ctx.fill();
  ctx.stroke();
  if (shipId === 'bulwark') {
    // Two cargo pods riding on the hull.
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-12, -15, 14, 5);
    ctx.fillRect(-12, 10, 14, 5);
  }
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShip(ctx, state, cam) {
  const s = state.ship;
  const sx = s.x - cam.x + VIEW_W / 2;
  const sy = s.y - cam.y + VIEW_H / 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(s.angle);
  if (state._thrusting) {
    const fl = 16 + Math.random() * 10;
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-12 - fl, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  drawShipShape(ctx, state.shipId, shipById(state.shipId).color, 1);
  ctx.restore();
  if (s.landed) {
    text(ctx, '已着陆 · 补给中', sx, sy - 30, 'bold 14px sans-serif', '#FDE68A', 'center', 2);
  }
  // Jettison prompt: fuel in the red and cargo to throw.
  if (state.jettisonReady && state.screen === 'playing') {
    text(ctx, '[J] 抛弃一半货物换应急燃料', sx, sy - 52, 'bold 17px sans-serif', '#FBBF24', 'center', 3);
  }
  // Mineral pickup prompt: a sample is within reach.
  const near = nearestMineral(s.x, s.y, state.minerals);
  if (near.mineral && near.dist < MINERAL_PICKUP_DIST + 30 && state.screen === 'playing') {
    const label = near.dist <= MINERAL_PICKUP_DIST
      ? '[E] 采集 ' + near.mineral.cn + ' ' + near.mineral.name
      : near.mineral.cn + ' ' + near.mineral.name + ' · 靠近按 E 采集';
    text(ctx, label, sx, sy + 44, 'bold 15px sans-serif', '#FDE68A', 'center', 2);
  }
}

// ---- mineral nodes: fixed, visible, completable (never random drops).
function drawMinerals(ctx, state, cam) {
  for (const m of MINERALS) {
    const sx = m.x - cam.x + VIEW_W / 2;
    const sy = m.y - cam.y + VIEW_H / 2;
    if (sx < -30 || sx > VIEW_W + 30 || sy < -30 || sy > VIEW_H + 30) continue;
    const got = !!state.minerals[m.id];
    if (got) {
      // Collected: a small dim tick, the set remembers it.
      ctx.strokeStyle = 'rgba(94,234,212,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy); ctx.lineTo(sx - 1, sy + 5); ctx.lineTo(sx + 6, sy - 5);
      ctx.stroke();
      continue;
    }
    const pulse = 0.65 + 0.35 * Math.sin(state.time * 3 + m.x * 0.01);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#FBBF24';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-6, -6, 12, 12);
    ctx.restore();
    ctx.strokeStyle = 'rgba(251,191,36,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 13 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const d = Math.hypot(state.ship.x - m.x, state.ship.y - m.y);
    if (d < 260) {
      text(ctx, m.cn + ' ' + m.name, sx, sy - 26, 'bold 13px sans-serif', '#FDE68A', 'center', 2);
    }
  }
}

// ---- jettisoned crates: the decision stays visible as it drifts away.
function drawCrates(ctx, state, cam) {
  for (const cr of state.crates) {
    const sx = cr.x - cam.x + VIEW_W / 2;
    const sy = cr.y - cam.y + VIEW_H / 2;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(cr.rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, cr.life / cr.max));
    ctx.fillStyle = '#D97706';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-6, -6, 12, 12);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- ring boundaries: difficulty is the map, so the map shows it.
// Dashed circles at 1000 / 2000 from HOME, colored per ring.
function drawRings(ctx, state, cam) {
  const home = state.planets[0];
  const hx = home.x - cam.x + VIEW_W / 2;
  const hy = home.y - cam.y + VIEW_H / 2;
  ctx.setLineDash([14, 10]);
  for (let i = 1; i < SECTORS.length; i++) {
    const s = SECTORS[i];
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, s.minD, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    const lx = hx;
    const ly = hy - s.minD;
    if (ly > 20 && ly < VIEW_H - 20) {
      text(ctx, s.cn + ' ' + s.name + ' ' + '★'.repeat(s.stars), lx, ly - 12, 'bold 13px sans-serif', s.color, 'center', 2);
    }
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

// ---- hand-drawn star chart: the archive, drawn on the world itself.
// Charted planets (discovery order) linked by wobbly sketch lines,
// circled by wobbly rings; rescue sites marked with a red X.
function drawChart(ctx, state, cam) {
  const charted = state.archive && state.archive.charted ? state.archive.charted : {};
  const ids = Object.keys(charted).sort((a, b) => charted[a] - charted[b]);
  if (ids.length === 0 && (!state.archive || !state.archive.wrecks || state.archive.wrecks.length === 0)) return;
  const byId = {};
  for (const p of state.planets) byId[p.id] = p;
  ctx.strokeStyle = 'rgba(232,196,122,0.75)';
  ctx.lineWidth = 2;
  let prev = null;
  for (const id of ids) {
    const p = byId[id];
    if (!p) continue;
    const sx = p.x - cam.x + VIEW_W / 2;
    const sy = p.y - cam.y + VIEW_H / 2;
    if (prev) {
      jitterLine(ctx, prev.x, prev.y, sx, sy, charted[id] * 7919 + 13);
    }
    // Wobbly hand-drawn circle around the charted planet.
    wobblyCircle(ctx, sx, sy, p.r + 14, charted[id] * 104729 + 7);
    // Chart order number, small, like a margin note.
    text(ctx, String(charted[id]), sx - p.r - 22, sy - p.r - 12, 'bold 13px sans-serif', 'rgba(232,196,122,0.9)', 'center', 1);
    prev = { x: sx, y: sy };
  }
  // Wreck sites: hand-drawn red X, the story of a failed run.
  const wrecks = (state.archive && state.archive.wrecks) || [];
  ctx.strokeStyle = 'rgba(229,72,77,0.9)';
  ctx.lineWidth = 3;
  for (const w of wrecks) {
    const sx = w.x - cam.x + VIEW_W / 2;
    const sy = w.y - cam.y + VIEW_H / 2;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    drawRedX(ctx, sx, sy, 9);
  }
}

function drawScan(ctx, state, cam) {
  const sc = state.scan;
  if (sc.t <= 0) return;
  const s = state.ship;
  const sx = s.x - cam.x + VIEW_W / 2;
  const sy = s.y - cam.y + VIEW_H / 2;
  ctx.strokeStyle = 'rgba(232,121,249,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(4, sc.ring), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(232,121,249,0.35)';
  ctx.beginPath();
  ctx.arc(sx, sy, Math.max(4, sc.ring * 0.66), 0, Math.PI * 2);
  ctx.stroke();
  if (sc.target) {
    const tx = sc.target.x - cam.x + VIEW_W / 2;
    const ty = sc.target.y - cam.y + VIEW_H / 2;
    const ang = Math.atan2(ty - sy, tx - sx);
    const ax = sx + Math.cos(ang) * 74;
    const ay = sy + Math.sin(ang) * 74;
    ctx.fillStyle = COLORS.signal;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(-8, -8); ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    const d = Math.round(Math.hypot(sc.target.x - s.x, sc.target.y - s.y));
    text(ctx, sc.target.cn + ' ' + d + 'm', sx, sy - 42, 'bold 14px sans-serif', COLORS.signal, 'center', 2);
  }
}

function drawHomeArrow(ctx, state, cam) {
  if (state.homeArrowT <= 0) return;
  const s = state.ship;
  const home = state.planets[0];
  const sx = s.x - cam.x + VIEW_W / 2;
  const sy = s.y - cam.y + VIEW_H / 2;
  const hx = home.x - cam.x + VIEW_W / 2;
  const hy = home.y - cam.y + VIEW_H / 2;
  const ang = Math.atan2(hy - sy, hx - sx);
  const ax = sx + Math.cos(ang) * 64;
  const ay = sy + Math.sin(ang) * 64;
  ctx.fillStyle = '#FBBF24';
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-9, -9); ctx.lineTo(-9, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const d = Math.round(Math.hypot(home.x - s.x, home.y - s.y));
  text(ctx, 'HOME ' + d + 'm', ax, ay - 22, 'bold 13px sans-serif', '#FBBF24', 'center', 2);
}

function drawMinimap(ctx, state) {
  const mx = VIEW_W - 176;
  const my = 16;
  const mw = 160;
  const mh = 120;
  ctx.fillStyle = 'rgba(4,8,20,0.78)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(220,230,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(mx, my, mw, mh);
  const sx = (x) => mx + ((x + 2400) / 4800) * mw;
  const sy = (y) => my + ((y + 1800) / 3600) * mh;
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath(); ctx.arc(sx(0), sy(0), 3.5, 0, Math.PI * 2); ctx.fill();
  for (const p of state.planets) {
    if (p.id === 'signal' && !state.signalRevealed) {
      text(ctx, '?', sx(p.x), sy(p.y), 'bold 11px sans-serif', '#E5484D', 'center', 1);
      continue;
    }
    ctx.fillStyle = p.discovered ? '#FFFFFF' : p.color;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), p.id === 'halo' ? 5 : 3, 0, Math.PI * 2); ctx.fill();
  }
  // Mineral nodes on the minimap: amber diamond if uncollected, dim if got.
  for (const m of MINERALS) {
    const got = !!state.minerals[m.id];
    ctx.fillStyle = got ? 'rgba(94,234,212,0.6)' : '#FBBF24';
    ctx.save();
    ctx.translate(sx(m.x), sy(m.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.restore();
  }
  if (state.scan.target) {
    ctx.fillStyle = COLORS.signal;
    ctx.beginPath(); ctx.arc(sx(state.scan.target.x), sy(state.scan.target.y), 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = COLORS.ship;
  ctx.beginPath(); ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.5, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'FAINTLIGHT', mx + mw / 2, my + mh + 12, '11px sans-serif', 'rgba(255,255,255,0.75)', 'center', 0);
}

function drawHUD(ctx, state, discCount) {
  const s = state.ship;
  const ship = shipById(state.shipId);
  const ring = ringFor(s.x, s.y);
  const fuelFrac = s.fuelMax > 0 ? s.fuel / s.fuelMax : 0;
  // Top-left: discoveries + latest log line.
  text(ctx, '发现 ' + discCount + '/12', 18, 34, 'bold 44px sans-serif', '#FFFFFF', 'left', 3);
  if (state.latestLog) {
    text(ctx, state.latestLog, 18, 66, '15px sans-serif', '#FDE68A', 'left', 2);
  }
  // Ring now + ship now: difficulty is where you fly, in what you fly.
  text(ctx, ring.cn + ' ' + ring.name + ' ' + '★'.repeat(ring.stars), 18, 92, 'bold 18px sans-serif', ring.color, 'left', 2);
  text(ctx, ship.cn + ' ' + ship.name + ' · ' + ship.weak, 18, 114, '15px sans-serif', ship.color, 'left', 2);
  // Top-right: minimap + mineral checklist (the set, always visible).
  drawMinimap(ctx, state);
  const mins = mineralsCollected(state.minerals);
  const cx0 = VIEW_W - 176;
  const cy0 = 174; // below the minimap's FAINTLIGHT label (y 148), not on it
  text(ctx, '矿物 ' + mins + '/6', cx0, cy0, 'bold 14px sans-serif', '#FDE68A', 'left', 1);
  for (let i = 0; i < MINERALS.length; i++) {
    const bx = cx0 + 62 + i * 18;
    const by = cy0 - 6;
    const got = !!state.minerals[MINERALS[i].id];
    ctx.fillStyle = got ? '#FBBF24' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(bx, by, 12, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, 12, 12);
    if (got) {
      ctx.strokeStyle = '#070B1A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + 6); ctx.lineTo(bx + 5, by + 9); ctx.lineTo(bx + 10, by + 3);
      ctx.stroke();
    }
  }
  // Bottom-right: the three resources, big, as value/max (not fake %).
  const fuelCol = fuelFrac < TUNING.lowFuelFrac ? COLORS.danger : '#FFFFFF';
  const res = '燃料 ' + Math.round(s.fuel) + '/' + s.fuelMax + ' · 氧气 ' + Math.round(s.oxygen) + '/' + s.oxygenMax + ' · 货舱 ' + s.cargo + '/' + s.cargoMax;
  text(ctx, res, VIEW_W - 18, VIEW_H - 26, 'bold 30px sans-serif', fuelCol, 'right', 3);
  if (state.jettisonReady && state.screen === 'playing') {
    text(ctx, '油量告急 · [J] 抛弃一半货物换应急燃料', VIEW_W - 18, VIEW_H - 58, 'bold 16px sans-serif', '#FBBF24', 'right', 2);
  }
  // Bottom-left: mission cards (three, ticked live) + signal bar.
  // Missions sit above the scan bar's label (y 482), so they start higher.
  if (state.missions && state.missions.length) {
    let my = VIEW_H - 128;
    for (const m of state.missions) {
      text(ctx, (m.done ? '✓ ' : '○ ') + m.text, 18, my, '14px sans-serif', m.done ? '#5EEAD4' : 'rgba(255,255,255,0.8)', 'left', 1);
      my += 20;
    }
  }
  if (s.landed === 'home' && state.screen === 'playing') {
    text(ctx, '停靠母星 · 按 1/2/3 换船（免费，货物保留）', 18, VIEW_H - 148, '14px sans-serif', '#8FC7E8', 'left', 1);
  }
  // Bottom-left: signal strength, only while a scan is up.
  if (state.scan.t > 0 && state.scan.target) {
    const bx = 18;
    const by = VIEW_H - 44;
    ctx.fillStyle = 'rgba(4,8,20,0.7)';
    ctx.fillRect(bx - 4, by - 4, 168, 20);
    ctx.fillStyle = 'rgba(232,121,249,0.35)';
    ctx.fillRect(bx, by, 160, 12);
    ctx.fillStyle = COLORS.signal;
    ctx.fillRect(bx, by, Math.round(160 * state.scan.strength), 12);
    text(ctx, '信号 · ' + state.scan.target.cn, bx, by - 14, '13px sans-serif', COLORS.signal, 'left', 1);
  }
  // Center event banner.
  if (state.event.t > 0) {
    const a = Math.min(1, state.event.t / 0.4);
    ctx.globalAlpha = a;
    text(ctx, state.event.text, VIEW_W / 2, 108, 'bold 40px sans-serif', '#FDE68A', 'center', 3);
    ctx.globalAlpha = 1;
  }
  // Low-fuel red edge.
  if (fuelFrac < TUNING.lowFuelFrac && state.screen === 'playing') {
    const pulse = 0.10 + 0.08 * Math.sin(state.time * 5);
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    g.addColorStop(0, 'rgba(229,72,77,0)');
    g.addColorStop(1, 'rgba(229,72,77,' + pulse.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function fmtTime(sec) {
  if (sec === null || sec === undefined) return '--:--';
  const mm = Math.floor(sec / 60);
  const ss = Math.floor(sec % 60).toString().padStart(2, '0');
  return mm + ':' + ss;
}

function drawTitle(ctx, state) {
  // Scenic backdrop: the world from a fixed camera, HOME low-left.
  const cam = { x: -260, y: 120 };
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawNebulae(ctx, cam);
  drawStars(ctx, state, cam);
  drawSun(ctx, cam, state.time);
  for (const p of state.planets) {
    if (p.id === 'home' || p.id === 'moss' || p.id === 'halo') drawPlanet(ctx, p, cam, state);
  }
  // Big ringed giant low-hanging top-right, Bonestell-style scale cue.
  ctx.save();
  ctx.translate(VIEW_W - 150, 108);
  ctx.rotate(-0.3);
  ctx.strokeStyle = 'rgba(232,196,122,0.8)';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.ellipse(0, 0, 150, 34, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  const g = ctx.createRadialGradient(VIEW_W - 150 - 30, 108 - 30, 10, VIEW_W - 150, 108, 92);
  g.addColorStop(0, '#FDE9B8');
  g.addColorStop(0.5, '#E8C47A');
  g.addColorStop(1, '#7A5A20');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(VIEW_W - 150, 108, 92, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  text(ctx, '星尘远航', VIEW_W / 2, 56, 'bold 64px sans-serif', '#5EEAD4', 'center', 4);
  text(ctx, 'STARDUST VOYAGE · 微光星系 FAINTLIGHT', VIEW_W / 2, 94, 'bold 18px sans-serif', '#FFFFFF', 'center', 2);

  // Three ship cards: click or press 1/2/3. The choice IS the loadout.
  const cardW = 300;
  const cardH = 168;
  const cardY = 112;
  const rects = [];
  SHIPS.forEach((ship, idx) => {
    const x = 24 + idx * (cardW + 18);
    const selected = state.shipId === ship.id;
    ctx.fillStyle = selected ? 'rgba(94,234,212,0.16)' : 'rgba(4,8,20,0.72)';
    ctx.fillRect(x, cardY, cardW, cardH);
    ctx.strokeStyle = selected ? ship.color : 'rgba(220,230,255,0.4)';
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.strokeRect(x, cardY, cardW, cardH);
    // Silhouette, big, in the ship's own color.
    ctx.save();
    ctx.translate(x + 52, cardY + 46);
    drawShipShape(ctx, ship.id, ship.color, 1.7);
    ctx.restore();
    text(ctx, '[' + (idx + 1) + '] ' + ship.cn + ' ' + ship.name, x + 104, cardY + 30, 'bold 19px sans-serif', ship.color, 'left', 2);
    text(ctx, ship.desc, x + 104, cardY + 54, '14px sans-serif', 'rgba(255,255,255,0.85)', 'left', 1);
    text(ctx, '燃料 ' + ship.fuel + ' · 氧气 ' + ship.oxygen + ' · 扫描 ' + ship.scan, x + 16, cardY + 92, '14px sans-serif', '#FFFFFF', 'left', 1);
    const stats2 = '货舱 ' + ship.cargo + ' · 速度 ' + ship.speed + '× · 转向 ' + ship.turn + '×';
    text(ctx, stats2, x + 16, cardY + 114, '14px sans-serif', '#FFFFFF', 'left', 1);
    text(ctx, ship.persona, x + 16, cardY + 140, '13px sans-serif', 'rgba(253,230,138,0.9)', 'left', 1);
    if (selected) {
      // "Selected" rides after the second stats line: the name line is
      // too long for a top-right tag (it collided with ALBATROSS).
      ctx.font = '14px sans-serif';
      const w = ctx.measureText(stats2).width;
      text(ctx, ' · ✓已选', x + 16 + w, cardY + 114, 'bold 14px sans-serif', ship.color, 'left', 1);
    }
    rects.push({ x, y: cardY, w: cardW, h: cardH, idx });
  });
  state.__titleRects = rects;

  // Captain archive strip: rank, discoveries, minerals, best time.
  const a = state.archive || { discovered: [], minerals: [], bestTime: null, runs: 0 };
  const rank = rankFor(a).name;
  const disc = discoveryScore(a);
  const mins = a.minerals.length;
  const arch = '舰长档案 · 军衔 ' + rank + '   |   发现 ' + disc + '/12   |   矿物 ' + mins + '/6   |   最佳成绩 ' + fmtTime(a.bestTime) + '   |   出航 ' + (a.runs || 0) + ' 次';
  text(ctx, arch, VIEW_W / 2, 300, 'bold 17px sans-serif', '#FDE68A', 'center', 2);

  // Left: how to play. Right: hand-drawn star-chart preview.
  text(ctx, '鼠标指向 · W 推进 · 空格扫描 · E 着陆 / 采集', 24, 340, 'bold 17px sans-serif', '#FFFFFF', 'left', 2);
  text(ctx, '找到 12 个发现 · 解开闪烁信号之谜', 24, 366, '15px sans-serif', 'rgba(255,255,255,0.85)', 'left', 1);
  text(ctx, '燃料耗尽会被拖回母星 · 油量见红按 [J] 抛货换燃料', 24, 390, '15px sans-serif', 'rgba(255,255,255,0.85)', 'left', 1);
  text(ctx, '[ 按 Enter 开始 ]', 24, 428, 'bold 24px sans-serif', '#5EEAD4', 'left', 3);

  const charted = a.charted || {};
  const chartIds = Object.keys(charted).sort((k1, k2) => charted[k1] - charted[k2]);
  const bx = 636;
  const by = 322;
  const bw = 300;
  const bh = 108;
  ctx.fillStyle = 'rgba(4,8,20,0.72)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = 'rgba(232,196,122,0.6)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(bx, by, bw, bh);
  text(ctx, '手绘星图 · 已绘 ' + chartIds.length + '/12', bx + 12, by + 18, 'bold 14px sans-serif', '#E8C47A', 'left', 1);
  const px = (x) => bx + 14 + ((x + 2400) / 4800) * (bw - 28);
  const py = (y) => by + 30 + ((y + 1800) / 3600) * (bh - 42);
  const byId = {};
  for (const p of state.planets) byId[p.id] = p;
  ctx.strokeStyle = 'rgba(232,196,122,0.8)';
  ctx.lineWidth = 1.5;
  let prev = null;
  for (const id of chartIds) {
    const p = byId[id];
    if (!p) continue;
    if (prev) jitterLine(ctx, prev.x, prev.y, px(p.x), py(p.y), charted[id] * 7919 + 13);
    ctx.fillStyle = '#E8C47A';
    ctx.beginPath(); ctx.arc(px(p.x), py(p.y), 2.5, 0, Math.PI * 2); ctx.fill();
    prev = { x: px(p.x), y: py(p.y) };
  }
  const wrecks = a.wrecks || [];
  ctx.strokeStyle = 'rgba(229,72,77,0.9)';
  ctx.lineWidth = 2;
  for (const w of wrecks) drawRedX(ctx, px(w.x), py(w.y), 4);
  if (chartIds.length === 0) {
    text(ctx, '星图还是空白 · 出航去描它', bx + bw / 2, by + 66, '14px sans-serif', 'rgba(255,255,255,0.7)', 'center', 1);
  }
  text(ctx, '[X] 重置星图（档案与军衔保留）', bx + 12, by + bh - 12, '12px sans-serif', 'rgba(255,255,255,0.6)', 'left', 1);

  text(ctx, '1/2/3 选船 · X 重置星图 · M 静音 · P 暂停 · R 重开 · H 回家', VIEW_W / 2, 512, '15px sans-serif', 'rgba(255,255,255,0.6)', 'center', 1);
}

function drawResult(ctx, state) {
  ctx.fillStyle = 'rgba(4,6,16,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const r = state.result || { timeText: '0:00', first: 0, minerals: 0, returns: 0, rank: '见习领航员', missions: [], rankBefore: '', rankAfter: '', promoted: false, signalDone: false };
  const done = state.finalDone;
  const full = done && r.first >= 12;
  text(ctx, full ? '星图完成 · 12/12' : (done ? '终极发现 · THE SIGNAL' : '发现 ' + r.first + '/12 · ' + r.rank), VIEW_W / 2, 96, 'bold 60px sans-serif', done ? '#FBBF24' : '#FFFFFF', 'center', 4);
  text(ctx, '用时 ' + r.timeText, VIEW_W / 2, 158, '28px sans-serif', '#FFFFFF', 'center', 2);
  text(ctx, '首次发现 ' + r.first + ' · 矿物 ' + (r.minerals || 0) + '/6 · 返航 ' + r.returns + ' 次', VIEW_W / 2, 196, '28px sans-serif', '#FFFFFF', 'center', 2);
  text(ctx, '评级 · ' + r.rank, VIEW_W / 2, 234, '28px sans-serif', '#FDE68A', 'center', 2);
  // Mission ticks: the run's own goals, checked off in front of you.
  if (r.missions && r.missions.length) {
    let my = 282;
    for (const m of r.missions) {
      text(ctx, (m.done ? '✓ ' : '○ ') + m.text, VIEW_W / 2, my, '20px sans-serif', m.done ? '#5EEAD4' : 'rgba(255,255,255,0.75)', 'center', 1);
      my += 30;
    }
  }
  // Rank ladder: before -> after, promotion called out.
  const rankLine = r.promoted
    ? '军衔晋升 · ' + r.rankBefore + ' → ' + r.rankAfter + ' ★'
    : '军衔 · ' + (r.rankAfter || r.rankBefore);
  text(ctx, rankLine, VIEW_W / 2, 392, 'bold 24px sans-serif', r.promoted ? '#FBBF24' : '#FFFFFF', 'center', 2);
  const a = state.archive;
  if (a) {
    text(ctx, '累计发现 ' + discoveryScore(a) + '/12 · 矿物 ' + a.minerals.length + '/6 · 出航 ' + a.runs + ' 次', VIEW_W / 2, 424, '18px sans-serif', 'rgba(255,255,255,0.8)', 'center', 1);
  }
  text(ctx, '[ R 再来一局 ]   [ T 回开始屏 ]', VIEW_W / 2, 478, 'bold 24px sans-serif', '#5EEAD4', 'center', 3);
}

export function draw(ctx, state) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state.screen === 'title') { drawTitle(ctx, state); return; }
  // Camera + shake.
  const cam = cameraFor(state);
  let shX = 0;
  let shY = 0;
  if (state.shake > 0) {
    shX = (Math.random() - 0.5) * 6;
    shY = (Math.random() - 0.5) * 6;
  }
  const camS = { x: cam.x + shX, y: cam.y + shY };
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawNebulae(ctx, camS);
  drawStars(ctx, state, camS);
  drawSun(ctx, camS, state.time);
  drawRings(ctx, state, camS);
  for (const p of state.planets) drawPlanet(ctx, p, camS, state);
  drawMinerals(ctx, state, camS);
  drawChart(ctx, state, camS);
  drawScan(ctx, state, camS);
  drawHomeArrow(ctx, state, camS);
  drawCrates(ctx, state, camS);
  drawShip(ctx, state, camS);
  // Particles step + paint.
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= 1 / 60;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx / 60;
    pt.y += pt.vy / 60;
    const px = pt.x - camS.x + VIEW_W / 2;
    const py = pt.y - camS.y + VIEW_H / 2;
    if (px < -8 || px > VIEW_W + 8 || py < -8 || py > VIEW_H + 8) continue;
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(px, py, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // The result screen is its own panel: the HUD stays out of it (no
  // doubled mission lists, no resource line bleeding through the title).
  if (state.screen !== 'result') drawHUD(ctx, state, discoveryCount(state));
  if (state.screen === 'paused') {
    ctx.fillStyle = 'rgba(4,6,16,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, '已暂停 · 按 P 继续', VIEW_W / 2, VIEW_H / 2, 'bold 44px sans-serif', '#FFFFFF', 'center', 3);
    text(ctx, '[X] 重置星图（档案与军衔保留）', VIEW_W / 2, VIEW_H / 2 + 48, '20px sans-serif', 'rgba(255,255,255,0.7)', 'center', 1);
  } else if (state.screen === 'result') {
    drawResult(ctx, state);
  }
}
