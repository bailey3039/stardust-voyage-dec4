// STARDUST VOYAGE - render.js (drawing only, no rules).
// Three visual focuses per frame (McCloud): the ship, the target, the HUD.
// Everything else stays dark, small, and out of the way.

import { VIEW_W, VIEW_H, COLORS, STAR, NEBULAE, PLANETS } from './config.js';
import { discoveryCount } from './state.js';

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
  ctx.fillStyle = COLORS.ship;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.shipPort;
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (s.landed) {
    text(ctx, '已着陆 · 补给中', sx, sy - 30, 'bold 14px sans-serif', '#FDE68A', 'center', 2);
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
  if (state.scan.target) {
    ctx.fillStyle = COLORS.signal;
    ctx.beginPath(); ctx.arc(sx(state.scan.target.x), sy(state.scan.target.y), 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = COLORS.ship;
  ctx.beginPath(); ctx.arc(sx(state.ship.x), sy(state.ship.y), 3.5, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'FAINTLIGHT', mx + mw / 2, my + mh + 12, '11px sans-serif', 'rgba(255,255,255,0.75)', 'center', 0);
}

function drawHUD(ctx, state, discCount) {
  // Top-left: discoveries + latest log line.
  text(ctx, '发现 ' + discCount + '/12', 18, 34, 'bold 44px sans-serif', '#FFFFFF', 'left', 3);
  if (state.latestLog) {
    text(ctx, state.latestLog, 18, 66, '15px sans-serif', '#FDE68A', 'left', 2);
  }
  // Top-right: minimap.
  drawMinimap(ctx, state);
  // Bottom-right: the three resources, big.
  const s = state.ship;
  const fuelCol = s.fuel < 20 ? COLORS.danger : '#FFFFFF';
  const res = '燃料 ' + Math.round(s.fuel) + '% · 氧气 ' + Math.round(s.oxygen) + '% · 货舱 ' + s.cargo + '/8';
  text(ctx, res, VIEW_W - 18, VIEW_H - 26, 'bold 32px sans-serif', fuelCol, 'right', 3);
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
  if (s.fuel < 20 && state.screen === 'playing') {
    const pulse = 0.10 + 0.08 * Math.sin(state.time * 5);
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
    g.addColorStop(0, 'rgba(229,72,77,0)');
    g.addColorStop(1, 'rgba(229,72,77,' + pulse.toFixed(3) + ')');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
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
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '星尘远航', VIEW_W / 2, 168, 'bold 92px sans-serif', '#5EEAD4', 'center', 4);
  text(ctx, 'STARDUST VOYAGE', VIEW_W / 2, 228, 'bold 30px sans-serif', '#FFFFFF', 'center', 3);
  text(ctx, '微光星系 · FAINTLIGHT SYSTEM', VIEW_W / 2, 262, '20px sans-serif', 'rgba(255,255,255,0.8)', 'center', 2);
  text(ctx, '鼠标指向 · W 推进 · 空格扫描 · E 着陆 / 采集', VIEW_W / 2, 322, 'bold 40px sans-serif', '#FFFFFF', 'center', 3);
  text(ctx, '找到 12 个发现 · 解开闪烁信号之谜 · 燃料耗尽会被拖回母星', VIEW_W / 2, 366, '22px sans-serif', 'rgba(255,255,255,0.85)', 'center', 2);
  text(ctx, '[ 按 Enter 开始 ]', VIEW_W / 2, 436, 'bold 30px sans-serif', '#5EEAD4', 'center', 3);
  text(ctx, 'M 静音 · P 暂停 · R 重开 · H 回家', VIEW_W / 2, 486, '16px sans-serif', 'rgba(255,255,255,0.6)', 'center', 1);
}

function drawResult(ctx, state) {
  ctx.fillStyle = 'rgba(4,6,16,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const r = state.result || { timeText: '0:00', first: 0, rare: 0, returns: 0, rank: '见习领航员' };
  const done = state.finalDone;
  const full = done && r.first >= 12;
  text(ctx, full ? '星图完成 · 12/12' : (done ? '终极发现 · THE SIGNAL' : '发现 ' + r.first + '/12 · ' + r.rank), VIEW_W / 2, 150, 'bold 84px sans-serif', done ? '#FBBF24' : '#FFFFFF', 'center', 4);
  text(ctx, '用时 ' + r.timeText, VIEW_W / 2, 246, '34px sans-serif', '#FFFFFF', 'center', 2);
  text(ctx, '首次发现 ' + r.first + ' · 稀有矿 ' + r.rare + ' · 返航 ' + r.returns + ' 次', VIEW_W / 2, 296, '34px sans-serif', '#FFFFFF', 'center', 2);
  text(ctx, '评级 · ' + r.rank, VIEW_W / 2, 346, '34px sans-serif', '#FDE68A', 'center', 2);
  text(ctx, '[ R 再来一局 ]   [ Enter 回开始屏 ]', VIEW_W / 2, 436, 'bold 28px sans-serif', '#5EEAD4', 'center', 3);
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
  for (const p of state.planets) drawPlanet(ctx, p, camS, state);
  drawScan(ctx, state, camS);
  drawHomeArrow(ctx, state, camS);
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
  drawHUD(ctx, state, discoveryCount(state));
  if (state.screen === 'paused') {
    ctx.fillStyle = 'rgba(4,6,16,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, '已暂停 · 按 P 继续', VIEW_W / 2, VIEW_H / 2, 'bold 44px sans-serif', '#FFFFFF', 'center', 3);
  } else if (state.screen === 'result') {
    drawResult(ctx, state);
  }
}
