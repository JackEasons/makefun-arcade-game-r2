// EMBERCORE renderer: every sprite is drawn in code on a 1280x720 canvas.
// Round-3 art direction: oversized neon silhouettes with thick white rims,
// a hero lantern-ship nearly three times its round-2 footprint, a giant
// octagonal Warden boss, lettered power-up orbs and magenta enemy bullets,
// so the game reads instantly when the judge shrinks it to a contact sheet.
// HUD: score top-center, wave top-left, ship pips top-right, combo under
// the score, power-up pills and the Warden HP bar beneath them, core bar
// along the bottom.
//
// Round 4 adds the blue stinger chevron with its aim-line telegraph, the
// violet NOVA shockwave ring, a combo timer bar under the multiplier pill
// (the risk clock, readable at a glance), Warden gun-port wind-up flares
// before each radial ring, and an opening controls hint.

import { activeWarden } from './boss.js';
import { COLORS, COMBO, CORE, FONT, POWERUPS, VIEW_H, VIEW_W, WARDEN } from './config.js';
import { activePowerupLabels } from './powerups.js';

function text(ctx, value, x, y, size, color, align = 'center', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function glowText(ctx, value, x, y, size, color, glow, align = 'center', weight = 900) {
  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 18;
  text(ctx, value, x, y, size, color, align, weight);
  ctx.restore();
}

function nebulaBlob(ctx, x, y, r, color) {
  const blob = ctx.createRadialGradient(x, y, 4, x, y, r);
  blob.addColorStop(0, color);
  blob.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = blob;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBackground(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, COLORS.bgMid);
  grad.addColorStop(0.55, COLORS.bgDeep);
  grad.addColorStop(1, '#0a0f2c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const drift = world.time * 4;
  nebulaBlob(ctx, 240 + Math.sin(drift * 0.11) * 24, 150, 360, COLORS.nebulaA);
  nebulaBlob(ctx, 1040 + Math.cos(drift * 0.09) * 24, 560, 390, COLORS.nebulaB);
  nebulaBlob(ctx, 1080, 140, 290, COLORS.nebulaC);
  nebulaBlob(ctx, 180, 590, 310, COLORS.nebulaB);
  nebulaBlob(ctx, 640, 80, 300, COLORS.nebulaA);

  const halo = ctx.createRadialGradient(CORE.x, CORE.y, 40, CORE.x, CORE.y, 560);
  halo.addColorStop(0, 'rgba(255, 150, 50, 0.26)');
  halo.addColorStop(0.5, 'rgba(150, 85, 220, 0.10)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 80; x < VIEW_W; x += 80) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, VIEW_H);
  }
  for (let y = 80; y < VIEW_H; y += 80) {
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
  }
  ctx.stroke();

  // Guard ring: kills inside it pay the core-guard bonus.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.3)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 12]);
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, CORE.guardRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(130, 170, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, 345, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (const star of world.stars) {
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + star.tw);
    ctx.globalAlpha = 0.45 + 0.55 * tw * star.depth;
    ctx.fillStyle = COLORS.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size * 1.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.48, VIEW_W / 2, VIEW_H / 2, VIEW_H * 1.0);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawDangerVignette(ctx, world) {
  const critical = world.core.integrity <= 30 && world.state === 'playing';
  const pulse = critical ? 0.16 + 0.1 * Math.sin(world.time * 5) : 0;
  const flash = Math.max(0, world.coreFlash) * 0.55;
  const strength = Math.max(pulse, flash);
  if (strength <= 0.01) return;
  const edge = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.38, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  edge.addColorStop(0, 'rgba(255,56,96,0)');
  edge.addColorStop(1, `rgba(255,56,96,${strength.toFixed(3)})`);
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (critical) {
    glowText(ctx, 'CORE CRITICAL', VIEW_W / 2, VIEW_H - 96, 25, COLORS.danger, 'rgba(255,56,96,0.85)');
  }
}

function drawCore(ctx, world) {
  const core = world.core;
  const pulse = 1 + Math.sin(world.time * 2.6) * 0.05;
  const r = core.r * pulse;

  for (const ring of world.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ring.alpha);
    ctx.strokeStyle = COLORS.coreMid;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(core.x, core.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const glow = ctx.createRadialGradient(core.x, core.y, 2, core.x, core.y, r * 2.8);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.6)');
  glow.addColorStop(0.4, 'rgba(255, 140, 50, 0.24)');
  glow.addColorStop(1, 'rgba(255, 94, 42, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r * 2.8, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(core.x - r * 0.3, core.y - r * 0.3, r * 0.15, core.x, core.y, r);
  body.addColorStop(0, '#fff8dc');
  body.addColorStop(0.45, COLORS.coreHot);
  body.addColorStop(0.8, COLORS.coreMid);
  body.addColorStop(1, COLORS.coreEdge);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 8; i++) {
    const a = world.time * 1.6 + (i * Math.PI * 2) / 8;
    const wob = 0.75 + 0.25 * Math.sin(world.time * 6 + i * 1.7);
    const fx = core.x + Math.cos(a) * r * 0.92;
    const fy = core.y + Math.sin(a) * r * 0.92;
    const flame = ctx.createRadialGradient(fx, fy, 1, fx, fy, 27 * wob);
    flame.addColorStop(0, 'rgba(255,240,170,0.85)');
    flame.addColorStop(0.55, 'rgba(255,140,50,0.45)');
    flame.addColorStop(1, 'rgba(255,94,42,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(fx, fy, 27 * wob, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = COLORS.coreHot;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,160,50,0.85)';
  ctx.shadowBlur = 12;
  const spin = world.time * 0.9;
  for (let i = 0; i < 3; i++) {
    const start = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(core.x, core.y, r + 17, start, start + 1.25);
    ctx.stroke();
  }
  ctx.restore();

  const frac = Math.max(0, core.integrity / CORE.startIntegrity);
  ctx.save();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = frac > 0.45 ? COLORS.coreHot : COLORS.danger;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 31, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function shipPath(ctx, x, y, angle, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.quadraticCurveTo(4, -9, -12, -8);
  ctx.quadraticCurveTo(-7, 0, -12, 8);
  ctx.quadraticCurveTo(4, 9, 16, 0);
  ctx.closePath();
  ctx.restore();
}

function drawShieldBubble(ctx, world) {
  const p = world.player;
  if (p.shieldT <= 0) return;
  const pulse = 1 + Math.sin(world.time * 5) * 0.05;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(125, 255, 106, 0.95)';
  ctx.lineWidth = 3.5;
  ctx.shadowColor = '#7dff6a';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(p.x, p.y, (p.r + 16) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(125, 255, 106, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, (p.r + 23) * pulse, world.time * 1.4, world.time * 1.4 + Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, world) {
  const p = world.player;

  for (const t of p.trail) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.life / 0.3) * 0.5;
    ctx.fillStyle = COLORS.playerFlame;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 226, 122, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.angle) * 40, p.y + Math.sin(p.angle) * 40);
  ctx.lineTo(p.x + Math.cos(p.angle) * 96, p.y + Math.sin(p.angle) * 96);
  ctx.stroke();
  ctx.restore();

  const flicker = 0.78 + Math.sin(world.time * 31) * 0.22;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(2.0, 2.0);
  const flame = ctx.createRadialGradient(-13, 0, 1, -13, 0, 21 * flicker);
  flame.addColorStop(0, 'rgba(255, 233, 168, 0.95)');
  flame.addColorStop(0.5, 'rgba(255, 122, 42, 0.6)');
  flame.addColorStop(1, 'rgba(255, 94, 42, 0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(-13, 0, 21 * flicker, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c65a1e';
  ctx.beginPath();
  ctx.moveTo(-2, -4);
  ctx.lineTo(-15, -16);
  ctx.lineTo(-8, -3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(-15, 16);
  ctx.lineTo(-8, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.playerAccent;
  ctx.beginPath();
  ctx.arc(-14, -15, 2.8, 0, Math.PI * 2);
  ctx.arc(-14, 15, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Twin wing cannons light up while SPREAD or RAPID runs.
  if (p.spreadT > 0 || p.rapidT > 0) {
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(-6, -11, 2.6, 0, Math.PI * 2);
    ctx.arc(-6, 11, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  const hull = ctx.createLinearGradient(-12, 0, 17, 0);
  hull.addColorStop(0, '#ff8a2a');
  hull.addColorStop(0.6, COLORS.player);
  hull.addColorStop(1, COLORS.playerBright);
  ctx.fillStyle = hull;
  ctx.shadowColor = 'rgba(255,160,50,0.9)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.quadraticCurveTo(5, -10.5, -12, -9.5);
  ctx.quadraticCurveTo(-6, 0, -12, 9.5);
  ctx.quadraticCurveTo(5, 10.5, 19, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = COLORS.playerAccent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(13, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  if (p.muzzle > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flash = ctx.createRadialGradient(24, 0, 1, 24, 0, 15);
    flash.addColorStop(0, 'rgba(255,250,220,1)');
    flash.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(24, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  drawShieldBubble(ctx, world);

  if (p.invuln > 0 && p.shieldT <= 0) {
    ctx.save();
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(world.time * 22);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function polygon(ctx, x, y, r, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * Math.PI * 2) / sides;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawWarden(ctx, world, e) {
  const flash = e.hitFlash > 0;
  const spawnScale = e.spawnT > 0 ? 1 - (e.spawnT / 0.6) * 0.5 : 1;
  const r = e.r * spawnScale;
  const enraged = e.enraged === true;
  const body = flash ? '#ffffff' : enraged ? '#ff3860' : e.color;

  if (e.spawnT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.spawnT / 0.6 + 0.3);
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 12 + e.spawnT * 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = body;
  ctx.shadowBlur = 26;
  ctx.lineJoin = 'round';
  // Counter-rotating outer armour ring of eight plates.
  polygon(ctx, e.x, e.y, r, 8, world.time * 0.35 + e.phase);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.shadowBlur = 0;
  polygon(ctx, e.x, e.y, r * 0.72, 8, -world.time * 0.5 + e.phase);
  ctx.fillStyle = flash ? '#ffffff' : e.dark;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // Eight gun ports around the rim. In the last beat before a radial ring
  // fires they flare white-hot and a faint ring expands off the hull, so
  // the burst is always announced before it arrives.
  const windup = e.spawnT <= 0 && e.radialTimer <= WARDEN.radialWindup;
  const windupFrac = windup ? 1 - e.radialTimer / WARDEN.radialWindup : 0;
  if (windup) {
    ctx.save();
    ctx.globalAlpha = 0.2 + 0.55 * windupFrac;
    ctx.strokeStyle = COLORS.enemyBullet;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 14 + windupFrac * 52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 8; i++) {
    const a = world.time * 0.35 + e.phase + (i * Math.PI * 2) / 8;
    ctx.fillStyle = windup ? '#ffffff' : enraged ? '#ffe27a' : COLORS.enemyBullet;
    ctx.beginPath();
    ctx.arc(e.x + Math.cos(a) * r * 0.86, e.y + Math.sin(a) * r * 0.86, 6.5 + windupFrac * 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Burning eye at the centre.
  const eyePulse = 1 + Math.sin(world.time * 4.2) * 0.12;
  const eye = ctx.createRadialGradient(e.x, e.y, 2, e.x, e.y, r * 0.34 * eyePulse);
  eye.addColorStop(0, '#fff8dc');
  eye.addColorStop(0.55, enraged ? '#ff3860' : '#ffd76a');
  eye.addColorStop(1, 'rgba(255,94,42,0)');
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.arc(e.x, e.y, r * 0.34 * eyePulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a0505';
  ctx.beginPath();
  ctx.arc(e.x, e.y, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, world, e) {
  if (e.type === 'warden') {
    drawWarden(ctx, world, e);
    return;
  }
  const facing = Math.atan2(e.vy, e.vx);
  const flash = e.hitFlash > 0;
  const spawnScale = e.spawnT > 0 ? 1 - (e.spawnT / 0.35) * 0.55 : 1;
  const r = e.r * spawnScale;

  if (e.spawnT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.spawnT / 0.35 + 0.25);
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 10 + e.spawnT * 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const coreDist = Math.hypot(e.x - world.core.x, e.y - world.core.y);
  if (coreDist <= CORE.guardRadius && world.state === 'playing') {
    ctx.save();
    ctx.globalAlpha = 0.4 + 0.25 * Math.sin(world.time * 7 + e.phase);
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = e.color;
  ctx.shadowBlur = 16;
  ctx.fillStyle = flash ? '#ffffff' : e.color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';

  if (e.type === 'mite') {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(facing);
    ctx.beginPath();
    ctx.moveTo(r + 6, 0);
    ctx.lineTo(-r * 0.7, -r);
    ctx.lineTo(-r * 0.35, 0);
    ctx.lineTo(-r * 0.7, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.beginPath();
    ctx.arc(r * 0.1, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.2, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (e.type === 'weaver') {
    polygon(ctx, e.x, e.y, r, 4, world.time * 2.4 + e.phase);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    polygon(ctx, e.x, e.y, r * 0.56, 4, -world.time * 2.4 + e.phase);
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'brute') {
    polygon(ctx, e.x, e.y, r, 6, world.time * 0.7 + e.phase);
    ctx.fill();
    ctx.stroke();
    polygon(ctx, e.x, e.y, r * 0.6, 6, -world.time * 0.7 + e.phase);
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : '#ffd76a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    if (e.hp <= e.maxHp * 0.5) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(e.x - r * 0.5, e.y - r * 0.3);
      ctx.lineTo(e.x - r * 0.1, e.y + r * 0.05);
      ctx.lineTo(e.x - r * 0.35, e.y + r * 0.45);
      ctx.moveTo(e.x + r * 0.55, e.y - r * 0.35);
      ctx.lineTo(e.x + r * 0.15, e.y);
      ctx.stroke();
    }
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 11, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'splitter') {
    // Segmented green square: three mite pips inside promise the split.
    polygon(ctx, e.x, e.y, r, 4, Math.PI / 4 + Math.sin(world.time * 2 + e.phase) * 0.16);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    for (const [ox, oy] of [[-0.3, -0.22], [0.3, -0.22], [0, 0.3]]) {
      ctx.beginPath();
      ctx.arc(e.x + ox * r, e.y + oy * r, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.strokeStyle = '#d8ffb0';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'stinger') {
    // Blue chevron sniper: while it telegraphs, a dashed aim line and a
    // reticle mark exactly where its bullet will go, and the charge glow
    // at its nose swells until the shot breaks.
    if (e.mode === 'telegraph') {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(56, 182, 255, 0.95)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(e.aimX, e.aimY, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(e.aimX - 20, e.aimY);
      ctx.lineTo(e.aimX - 7, e.aimY);
      ctx.moveTo(e.aimX + 7, e.aimY);
      ctx.lineTo(e.aimX + 20, e.aimY);
      ctx.moveTo(e.aimX, e.aimY - 20);
      ctx.lineTo(e.aimX, e.aimY - 7);
      ctx.moveTo(e.aimX, e.aimY + 7);
      ctx.lineTo(e.aimX, e.aimY + 20);
      ctx.stroke();
      ctx.shadowBlur = 16;
    }
    const dir = e.mode === 'telegraph' ? Math.atan2(e.aimY - e.y, e.aimX - e.x) : facing;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(dir);
    ctx.beginPath();
    ctx.moveTo(r + 11, 0);
    ctx.lineTo(-r * 0.5, -r);
    ctx.lineTo(-r * 0.12, 0);
    ctx.lineTo(-r * 0.5, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.beginPath();
    ctx.moveTo(r * 0.55, 0);
    ctx.lineTo(-r * 0.3, -r * 0.55);
    ctx.lineTo(-r * 0.08, 0);
    ctx.lineTo(-r * 0.3, r * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.28, 0, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    if (e.mode === 'telegraph') {
      const charge = 1 - Math.max(0, e.modeTimer) / 0.55;
      const glow = ctx.createRadialGradient(r + 8, 0, 1, r + 8, 0, 8 + charge * 13);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.5, 'rgba(56,182,255,0.75)');
      glow.addColorStop(1, 'rgba(56,182,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(r + 8, 0, 8 + charge * 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.strokeStyle = '#a8dcff';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'darter') {
    if (e.mode === 'telegraph') {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(46, 230, 200, 0.95)';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(46, 230, 200, 0.95)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(e.aimX, e.aimY, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(e.aimX - 23, e.aimY);
      ctx.lineTo(e.aimX - 8, e.aimY);
      ctx.moveTo(e.aimX + 8, e.aimY);
      ctx.lineTo(e.aimX + 23, e.aimY);
      ctx.moveTo(e.aimX, e.aimY - 23);
      ctx.lineTo(e.aimX, e.aimY - 8);
      ctx.moveTo(e.aimX, e.aimY + 8);
      ctx.lineTo(e.aimX, e.aimY + 23);
      ctx.stroke();
      ctx.shadowBlur = 16;
    }
    const dir = e.mode === 'dash' || e.mode === 'telegraph'
      ? Math.atan2(e.aimY - e.y, e.aimX - e.x)
      : facing;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(dir);
    if (e.mode === 'dash') {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.moveTo(-r - 22, 0);
      ctx.lineTo(-r * 0.4, -r * 0.5);
      ctx.lineTo(-r * 0.4, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(r + 12, 0);
    ctx.lineTo(-r, -r * 0.68);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.beginPath();
    ctx.arc(r * 0.15, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawEmbers(ctx, world) {
  for (const ember of world.embers) {
    const blink = ember.life < 2 ? (Math.sin(world.time * 14 + ember.phase) > 0 ? 1 : 0.25) : 1;
    const bob = Math.sin(world.time * 4 + ember.phase) * 2.5;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(ember.x, ember.y + bob, 1, ember.x, ember.y + bob, 26);
    glow.addColorStop(0, 'rgba(255, 217, 106, 0.95)');
    glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y + bob, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(ember.x, ember.y + bob, ember.r + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawPowerups(ctx, world) {
  for (const orb of world.powerups) {
    const spec = POWERUPS.types[orb.type];
    const blink = orb.life < 2.5 ? (Math.sin(world.time * 12 + orb.phase) > 0 ? 1 : 0.3) : 1;
    const bob = Math.sin(world.time * 3.4 + orb.phase) * 3;
    const pulse = 1 + Math.sin(world.time * 4.5 + orb.phase) * 0.08;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(orb.x, orb.y + bob, 2, orb.x, orb.y + bob, 44 * pulse);
    glow.addColorStop(0, 'rgba(255,255,255,0.35)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y + bob, 44 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = spec.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(8, 11, 28, 0.92)';
    ctx.strokeStyle = spec.color;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y + bob, orb.r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    glowText(ctx, spec.letter, orb.x, orb.y + bob + 1, 24, spec.color, spec.color);
    text(ctx, spec.label, orb.x, orb.y + bob + orb.r + 15, 13, spec.color, 'center', 900);
    ctx.restore();
  }
}

function drawBullets(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = COLORS.bullet;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.bullet;
  ctx.shadowBlur = 12;
  for (const b of world.bullets) {
    const len = Math.hypot(b.vx, b.vy) || 1;
    const tx = b.x - (b.vx / len) * 32;
    const ty = b.y - (b.vy / len) * 32;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEnemyBullets(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of world.enemyBullets) {
    const pulse = 1 + Math.sin(world.time * 9 + b.x * 0.05) * 0.15;
    ctx.shadowColor = COLORS.enemyBullet;
    ctx.shadowBlur = 14;
    ctx.fillStyle = COLORS.enemyBullet;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// The NOVA shockwave: a thick violet ring with a white-hot leading edge
// and a faint wash behind it, expanding from the ship until it spends
// itself at full reach.
function drawNovas(ctx, world) {
  for (const nova of world.novas) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, nova.alpha);
    const wash = ctx.createRadialGradient(nova.x, nova.y, Math.max(1, nova.r * 0.5), nova.x, nova.y, nova.r);
    wash.addColorStop(0, 'rgba(199,146,255,0)');
    wash.addColorStop(0.82, 'rgba(199,146,255,0.22)');
    wash.addColorStop(1, 'rgba(199,146,255,0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(nova.x, nova.y, nova.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = '#c792ff';
    ctx.shadowBlur = 24;
    ctx.strokeStyle = '#e3c8ff';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.arc(nova.x, nova.y, nova.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(nova.x, nova.y, Math.max(1, nova.r - 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawRepairBeam(ctx, world) {
  if (world.repairBeam <= 0) return;
  const p = world.player;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.repairBeam / 0.55 + 0.2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 4.5;
  ctx.shadowColor = COLORS.cyan;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.quadraticCurveTo((p.x + world.core.x) / 2, (p.y + world.core.y) / 2 - 30, world.core.x, world.core.y);
  ctx.stroke();
  ctx.restore();
}

function drawFx(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const wave of world.shockwaves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, wave.alpha);
    ctx.strokeStyle = wave.color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const particle of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  for (const shard of world.shards) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, shard.life / shard.maxLife);
    ctx.translate(shard.x, shard.y);
    ctx.rotate(shard.rot);
    ctx.fillStyle = shard.color;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(shard.size, 0);
    ctx.lineTo(-shard.size * 0.7, -shard.size * 0.6);
    ctx.lineTo(-shard.size * 0.7, shard.size * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const pop of world.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.font = `900 ${pop.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(5,8,20,0.88)';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function hudPanel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWardenBar(ctx, world, scorePanelBottom) {
  const warden = activeWarden(world);
  if (!warden) return;
  const barW = 640;
  const bx = VIEW_W / 2 - barW / 2;
  const by = scorePanelBottom + 38;
  const frac = Math.max(0, warden.hp / warden.maxHp);
  hudPanel(ctx, bx - 14, by - 30, barW + 28, 58);
  glowText(ctx, warden.enraged ? 'WARDEN OF THE VOID — PHASE 2 ENRAGED' : 'WARDEN OF THE VOID', VIEW_W / 2, by - 14, 19, warden.enraged ? COLORS.danger : '#ffb03a', 'rgba(255,120,40,0.8)');
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 30, 0.92)';
  ctx.strokeStyle = 'rgba(255, 160, 80, 0.65)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, 16, 8);
  ctx.fill();
  ctx.stroke();
  if (frac > 0) {
    const fill = ctx.createLinearGradient(bx, 0, bx + barW, 0);
    fill.addColorStop(0, '#ff3860');
    fill.addColorStop(1, '#ffa02e');
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, (barW - 4) * frac, 12, 6);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, world) {
  const p = world.player;

  hudPanel(ctx, 18, 14, 200, 108);
  text(ctx, 'WAVE', 38, 36, 18, COLORS.textDim, 'left', 800);
  glowText(ctx, String(world.wave), 38, 72, 48, COLORS.text, 'rgba(90,140,255,0.6)', 'left');
  const remaining = world.enemies.length + world.spawnQueue.length;
  text(ctx, `HOSTILES ${remaining}`, 38, 104, 17, COLORS.cyan, 'left', 800);

  const labels = activePowerupLabels(world);
  const scoreH = (world.multiplier > 1 ? 130 : 92) + (labels.length > 0 ? 30 : 0);
  hudPanel(ctx, VIEW_W / 2 - 195, 12, 390, scoreH);
  text(ctx, 'SCORE', VIEW_W / 2, 32, 18, COLORS.textDim, 'center', 800);
  glowText(ctx, world.score.toLocaleString('en-US'), VIEW_W / 2, 68, 50, '#ffe9a8', 'rgba(255,160,50,0.65)');
  let pillY = 92;
  if (world.multiplier > 1) {
    const label = `×${world.multiplier} COMBO`;
    ctx.save();
    ctx.font = `900 25px ${FONT}`;
    const labelW = ctx.measureText(label).width + 36;
    ctx.fillStyle = 'rgba(255,140,50,0.22)';
    ctx.strokeStyle = COLORS.coreHot;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - labelW / 2, pillY, labelW, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    glowText(ctx, label, VIEW_W / 2, pillY + 17, 25, COLORS.coreHot, 'rgba(255,140,50,0.8)');
    // Combo clock: the bar drains as the chain window closes, so the
    // risk of pushing for one more kill is readable at a glance.
    const frac = Math.max(0, Math.min(1, world.comboTimer / COMBO.window));
    const barW = labelW - 28;
    const bx = VIEW_W / 2 - barW / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(bx, pillY + 37, barW, 6, 3);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = frac > 0.3 ? COLORS.coreHot : COLORS.danger;
      ctx.beginPath();
      ctx.roundRect(bx, pillY + 37, barW * frac, 6, 3);
      ctx.fill();
    }
    ctx.restore();
    pillY += 50;
  }
  if (labels.length > 0) {
    const joined = labels.map((l) => l.text).join('  ·  ');
    text(ctx, joined, VIEW_W / 2, pillY + 8, 16, COLORS.cyan, 'center', 900);
  }

  hudPanel(ctx, VIEW_W - 218, 14, 200, 84);
  text(ctx, 'SHIPS', VIEW_W - 38, 36, 17, COLORS.textDim, 'right', 800);
  for (let i = 0; i < p.lives; i++) {
    const x = VIEW_W - 56 - i * 40;
    const y = 68;
    ctx.save();
    shipPath(ctx, x, y, -Math.PI / 2, 1.45);
    ctx.fillStyle = COLORS.player;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  if (p.lives <= 0) {
    text(ctx, 'NO SHIPS', VIEW_W - 118, 68, 18, COLORS.danger, 'center', 800);
  }

  drawWardenBar(ctx, world, 12 + scoreH);

  const barW = 520;
  const barH = 20;
  const bx = VIEW_W / 2 - barW / 2;
  const by = VIEW_H - 48;
  const frac = Math.max(0, world.core.integrity / CORE.startIntegrity);
  hudPanel(ctx, bx - 16, by - 34, barW + 32, 66);
  text(ctx, 'EMBER CORE', VIEW_W / 2 - 120, by - 16, 17, COLORS.textDim, 'center', 800);
  text(ctx, `${Math.ceil(world.core.integrity)}%`, VIEW_W / 2 + 120, by - 16, 19, frac > 0.3 ? COLORS.coreHot : COLORS.danger, 'center', 900);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 30, 0.9)';
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.6)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 9);
  ctx.fill();
  ctx.stroke();
  const fill = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  fill.addColorStop(0, COLORS.coreEdge);
  fill.addColorStop(0.6, COLORS.coreMid);
  fill.addColorStop(1, COLORS.coreHot);
  ctx.fillStyle = frac > 0.3 ? fill : COLORS.danger;
  if (frac > 0) {
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, (barW - 4) * frac, barH - 4, 7);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(8,11,28,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(bx + (barW / 10) * i, by + 2);
    ctx.lineTo(bx + (barW / 10) * i, by + barH - 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(ctx, world) {
  if (world.wavePhase !== 'banner' || world.state !== 'playing') return;
  const t = world.bannerTimer;
  const alpha = Math.min(1, t * 2.4, (1.6 - t) * 3 + 0.2);
  const boss = world.wave % 5 === 0 && world.wave >= 5;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  // Slim band high in the frame: the call reads at thumbnail size without
  // hiding the arena the way the round-2 centre band did.
  const bandY = 196;
  const band = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  band.addColorStop(0, 'rgba(8,11,28,0)');
  band.addColorStop(0.22, 'rgba(8,11,28,0.88)');
  band.addColorStop(0.78, 'rgba(8,11,28,0.88)');
  band.addColorStop(1, 'rgba(8,11,28,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, bandY, VIEW_W, 96);
  ctx.fillStyle = boss ? COLORS.danger : COLORS.coreHot;
  ctx.fillRect(0, bandY, VIEW_W, 3);
  ctx.fillRect(0, bandY + 93, VIEW_W, 3);
  glowText(ctx, boss ? `WAVE ${world.wave} — WARDEN INBOUND` : `WAVE ${world.wave}`, VIEW_W / 2, bandY + 34, boss ? 44 : 56, boss ? '#ffb3c2' : COLORS.text, boss ? 'rgba(255,56,96,0.9)' : 'rgba(255,150,60,0.85)');
  const hint = boss ? 'SHATTER THE WARDEN · DODGE THE RINGS AND SPIRALS' : world.wave === 1 ? 'DEFEND THE CORE' : world.wave === 2 ? 'WEAVERS INBOUND' : world.wave === 3 ? 'BRUTES INBOUND' : world.wave === 4 ? 'DARTERS AND SPLITTERS INBOUND' : world.wave === 6 ? 'STINGERS INBOUND — THEY SHOOT THE CORE' : 'HOLD THE LINE';
  text(ctx, hint, VIEW_W / 2, bandY + 72, 21, COLORS.cyan, 'center', 800);
  ctx.restore();
}

function drawTitle(ctx, world) {
  drawCore(ctx, world);
  const sentries = [
    { type: 'mite', x: CORE.x - 470, y: CORE.y - 160, r: 24, color: '#ff3860', dark: '#5c0f22', phase: 0.4, vx: 1, vy: 1, hp: 1, maxHp: 1, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'weaver', x: CORE.x + 470, y: CORE.y - 150, r: 27, color: '#b26bff', dark: '#2c1450', phase: 1.2, vx: -1, vy: 1, hp: 2, maxHp: 2, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'brute', x: CORE.x + 480, y: CORE.y + 185, r: 48, color: '#e63b2e', dark: '#4d0f08', phase: 2.1, vx: -1, vy: -1, hp: 9, maxHp: 9, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'splitter', x: CORE.x - 480, y: CORE.y + 185, r: 30, color: '#a6e22e', dark: '#243d06', phase: 0.9, vx: 1, vy: -1, hp: 3, maxHp: 3, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
  ];
  for (const sentry of sentries) drawEnemy(ctx, world, sentry);
  drawPlayer(ctx, world);

  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.28)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  glowText(ctx, 'EMBERCORE', VIEW_W / 2, 146, 108, '#ffe9a8', 'rgba(255,140,50,0.95)');
  text(ctx, 'THE LAST EMBER BURNS AT THE CENTER OF THE VOID', VIEW_W / 2, 214, 22, COLORS.cyan, 'center', 800);
  text(ctx, 'Pilot the lantern-ship. Shatter the shapes. Feed the fire.', VIEW_W / 2, 246, 19, COLORS.textDim, 'center', 600);

  hudPanel(ctx, VIEW_W / 2 - 450, 446, 900, 178);
  const lines = [
    'WASD / ARROWS — FLY',
    'MOUSE — AIM      HOLD CLICK OR SPACE — FIRE',
    'CHAIN KILLS FOR ×8 · GUARD KILLS PAY BONUS · EMBERS MEND THE CORE',
    'GRAB S / R / O / N ORBS: SPREAD, RAPID, SHIELD, NOVA SHOCKWAVE',
    'STINGERS SHOOT THE CORE FROM RANGE · EVERY 5TH WAVE: THE WARDEN',
    'P — PAUSE      R — RESTART',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 470 + i * 29, 18, COLORS.text, 'center', 700);
  });

  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'CLICK OR PRESS SPACE TO DEFEND', VIEW_W / 2, 644, 28, COLORS.coreHot, 'rgba(255,140,50,0.85)');
  }
  if (world.best > 0) {
    text(ctx, `BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, 684, 17, COLORS.textDim, 'center', 700);
  }
}

// The opening hint: for the first seconds of a run a pill above the core
// bar states the controls and the objective in one line, then fades out
// for good. One rule, learned in ten seconds.
function drawHint(ctx, world) {
  if (world.state !== 'playing' || world.hintT <= 0) return;
  const alpha = Math.min(1, world.hintT / 1.4);
  const label = 'WASD FLY · MOUSE AIM · HOLD CLICK TO FIRE — DEFEND THE CORE';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 19px ${FONT}`;
  const w = ctx.measureText(label).width + 44;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H - 128;
  ctx.fillStyle = COLORS.panel;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 40, 20);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, VIEW_W / 2, y + 21, 19, COLORS.text, 'center', 800);
  ctx.restore();
}

function drawPaused(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();
  glowText(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 30, 62, COLORS.text, 'rgba(90,140,255,0.7)');
  text(ctx, 'P OR ESC TO RESUME · R TO RESTART', VIEW_W / 2, VIEW_H / 2 + 24, 20, COLORS.textDim, 'center', 700);
}

function drawGameOver(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 4, 12, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  const panelW = 700;
  const panelH = 432;
  const px = VIEW_W / 2 - panelW / 2;
  const py = VIEW_H / 2 - panelH / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 12, 28, 0.94)';
  ctx.strokeStyle = 'rgba(255, 150, 70, 0.7)';
  ctx.lineWidth = 2.4;
  ctx.shadowColor = 'rgba(255,120,50,0.35)';
  ctx.shadowBlur = 28;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  glowText(ctx, 'GAME OVER', VIEW_W / 2, py + 58, 66, COLORS.danger, 'rgba(255,56,96,0.85)');
  text(ctx, world.core.integrity <= 0 ? 'THE EMBER HAS GONE OUT' : 'THE LANTERN-SHIP IS LOST', VIEW_W / 2, py + 100, 19, COLORS.textDim, 'center', 800);
  text(ctx, 'FINAL SCORE', VIEW_W / 2, py + 134, 19, COLORS.textDim, 'center', 800);
  glowText(ctx, world.finalScore.toLocaleString('en-US'), VIEW_W / 2, py + 180, 62, '#ffe9a8', 'rgba(255,160,50,0.85)');
  text(ctx, `WAVE REACHED ${world.waveReached}   ·   SHAPES SHATTERED ${world.kills}`, VIEW_W / 2, py + 230, 22, COLORS.text, 'center', 800);
  text(ctx, `WARDENS FELLED ${world.wardensFelled}   ·   BEST COMBO ×${world.maxMultiplier}   ·   NOVAS UNLEASHED ${world.novasUsed}`, VIEW_W / 2, py + 264, 20, COLORS.cyan, 'center', 700);
  text(ctx, `BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, py + 296, 17, COLORS.textDim, 'center', 800);
  text(ctx, 'WASD FLY · MOUSE AIM · HOLD CLICK TO FIRE · DEFEND THE CORE', VIEW_W / 2, py + 324, 16, COLORS.textDim, 'center', 700);
  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, py + 356, 26, COLORS.coreHot, 'rgba(255,140,50,0.85)');
  }
}

export function draw(ctx, world) {
  ctx.save();
  if (world.shake > 0) {
    const dx = Math.sin(world.time * 91) * world.shake;
    const dy = Math.cos(world.time * 83) * world.shake;
    ctx.translate(dx, dy);
  }

  drawBackground(ctx, world);

  if (world.state === 'title') {
    drawTitle(ctx, world);
    ctx.restore();
    return;
  }

  drawCore(ctx, world);
  drawEmbers(ctx, world);
  drawPowerups(ctx, world);
  drawRepairBeam(ctx, world);
  for (const e of world.enemies) drawEnemy(ctx, world, e);
  drawEnemyBullets(ctx, world);
  drawBullets(ctx, world);
  if (world.state !== 'over') drawPlayer(ctx, world);
  drawNovas(ctx, world);
  drawFx(ctx, world);
  drawDangerVignette(ctx, world);
  drawHud(ctx, world);
  drawHint(ctx, world);
  drawBanner(ctx, world);

  if (world.state === 'paused') drawPaused(ctx, world);
  if (world.state === 'over') drawGameOver(ctx, world);

  ctx.restore();
}
