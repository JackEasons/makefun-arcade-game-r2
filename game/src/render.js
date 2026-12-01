// EMBERCORE renderer: every sprite is drawn in code on a 1280x720 canvas.
// Bold geometric shapes, high contrast, and a HUD that stays legible when
// the screenshot is shrunk to a thumbnail: score top-center, wave top-left,
// ship pips top-right, combo under the score, core bar along the bottom.

import { COLORS, CORE, FONT, VIEW_H, VIEW_W } from './config.js';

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

function drawBackground(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, COLORS.bgMid);
  grad.addColorStop(0.55, COLORS.bgDeep);
  grad.addColorStop(1, '#05070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const halo = ctx.createRadialGradient(CORE.x, CORE.y, 40, CORE.x, CORE.y, 520);
  halo.addColorStop(0, 'rgba(255, 140, 50, 0.13)');
  halo.addColorStop(0.5, 'rgba(120, 70, 180, 0.05)');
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

  for (const star of world.stars) {
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + star.tw);
    ctx.globalAlpha = 0.35 + 0.55 * tw * star.depth;
    ctx.fillStyle = COLORS.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Vignette to pull the eye to the middle of the arena.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawCore(ctx, world) {
  const core = world.core;
  const pulse = 1 + Math.sin(world.time * 2.6) * 0.05;
  const r = core.r * pulse;

  for (const ring of world.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ring.alpha);
    ctx.strokeStyle = COLORS.coreMid;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(core.x, core.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const glow = ctx.createRadialGradient(core.x, core.y, 2, core.x, core.y, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 140, 50, 0.22)');
  glow.addColorStop(1, 'rgba(255, 94, 42, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r * 2.6, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(core.x - r * 0.3, core.y - r * 0.3, r * 0.15, core.x, core.y, r);
  body.addColorStop(0, '#fff3c4');
  body.addColorStop(0.45, COLORS.coreHot);
  body.addColorStop(0.8, COLORS.coreMid);
  body.addColorStop(1, COLORS.coreEdge);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r, 0, Math.PI * 2);
  ctx.fill();

  // Rotating containment segments around the orb.
  ctx.save();
  ctx.strokeStyle = COLORS.coreHot;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const spin = world.time * 0.9;
  for (let i = 0; i < 3; i++) {
    const start = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(core.x, core.y, r + 13, start, start + 1.25);
    ctx.stroke();
  }
  ctx.restore();

  // Integrity arc: full circle at 100, shrinking and reddening as it drops.
  const frac = Math.max(0, core.integrity / CORE.startIntegrity);
  ctx.save();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = frac > 0.45 ? COLORS.coreHot : COLORS.danger;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 24, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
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

function drawPlayer(ctx, world) {
  const p = world.player;

  for (const t of p.trail) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, t.life / 0.28) * 0.35;
    ctx.fillStyle = COLORS.playerFlame;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Aim guide: a short dashed tick toward the mouse so aim reads instantly.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 226, 122, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.angle) * 20, p.y + Math.sin(p.angle) * 20);
  ctx.lineTo(p.x + Math.cos(p.angle) * 52, p.y + Math.sin(p.angle) * 52);
  ctx.stroke();
  ctx.restore();

  const flicker = 0.75 + Math.sin(world.time * 31) * 0.25;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // Lantern flame behind the hull.
  const flame = ctx.createRadialGradient(-12, 0, 1, -12, 0, 16 * flicker);
  flame.addColorStop(0, 'rgba(255, 233, 168, 0.9)');
  flame.addColorStop(0.5, 'rgba(255, 122, 42, 0.55)');
  flame.addColorStop(1, 'rgba(255, 94, 42, 0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(-12, 0, 16 * flicker, 0, Math.PI * 2);
  ctx.fill();

  const hull = ctx.createLinearGradient(-12, 0, 16, 0);
  hull.addColorStop(0, '#ff8a2a');
  hull.addColorStop(0.6, COLORS.player);
  hull.addColorStop(1, COLORS.playerBright);
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(17, 0);
  ctx.quadraticCurveTo(4, -10, -12, -9);
  ctx.quadraticCurveTo(-6, 0, -12, 9);
  ctx.quadraticCurveTo(4, 10, 17, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Lantern heart.
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(1, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();

  if (p.muzzle > 0) {
    ctx.fillStyle = 'rgba(255, 240, 170, 0.95)';
    ctx.beginPath();
    ctx.arc(21, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (p.invuln > 0) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.3 * Math.sin(world.time * 22);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2);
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

function drawEnemy(ctx, world, e) {
  const facing = Math.atan2(e.vy, e.vx);
  const flash = e.hitFlash > 0;
  ctx.save();
  ctx.shadowColor = e.color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = flash ? '#ffffff' : e.color;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.6;

  if (e.type === 'mite') {
    polygon(ctx, e.x, e.y, e.r, 3, facing);
    ctx.fill();
    ctx.stroke();
  } else if (e.type === 'weaver') {
    polygon(ctx, e.x, e.y, e.r, 4, world.time * 2.4 + e.phase);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1b0f2e';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 4.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'brute') {
    polygon(ctx, e.x, e.y, e.r, 6, world.time * 0.7 + e.phase);
    ctx.fill();
    ctx.stroke();
    polygon(ctx, e.x, e.y, e.r * 0.55, 6, -world.time * 0.7 + e.phase);
    ctx.fillStyle = flash ? '#ffffff' : '#8a2c12';
    ctx.fill();
    // HP arc above the brute.
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'darter') {
    if (e.mode === 'telegraph') {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(57, 230, 212, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 10;
    }
    const dir = e.mode === 'dash' || e.mode === 'telegraph'
      ? Math.atan2(e.aimY - e.y, e.aimX - e.x)
      : facing;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(dir);
    ctx.beginPath();
    ctx.moveTo(e.r + 7, 0);
    ctx.lineTo(-e.r, -e.r * 0.62);
    ctx.lineTo(-e.r * 0.45, 0);
    ctx.lineTo(-e.r, e.r * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawEmbers(ctx, world) {
  for (const ember of world.embers) {
    const blink = ember.life < 2 ? (Math.sin(world.time * 14 + ember.phase) > 0 ? 1 : 0.25) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    const glow = ctx.createRadialGradient(ember.x, ember.y, 1, ember.x, ember.y, 16);
    glow.addColorStop(0, 'rgba(255, 217, 106, 0.85)');
    glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(ember.x, ember.y, ember.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBullets(ctx, world) {
  ctx.save();
  ctx.strokeStyle = COLORS.bullet;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.bullet;
  ctx.shadowBlur = 8;
  for (const b of world.bullets) {
    const len = Math.hypot(b.vx, b.vy) || 1;
    const tx = b.x - (b.vx / len) * 16;
    const ty = b.y - (b.vy / len) * 16;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFx(ctx, world) {
  for (const particle of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const pop of world.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    text(ctx, pop.text, pop.x, pop.y, pop.size, pop.color);
    ctx.restore();
  }
}

function drawHud(ctx, world) {
  const p = world.player;

  // Wave, top-left.
  text(ctx, 'WAVE', 34, 30, 17, COLORS.textDim, 'left', 800);
  glowText(ctx, String(world.wave), 34, 66, 44, COLORS.text, 'rgba(90,140,255,0.6)', 'left');
  const remaining = world.enemies.length + world.spawnQueue.length;
  text(ctx, `HOSTILES ${remaining}`, 34, 102, 16, COLORS.cyan, 'left', 700);

  // Score, top-center.
  text(ctx, 'SCORE', VIEW_W / 2, 26, 17, COLORS.textDim, 'center', 800);
  glowText(ctx, world.score.toLocaleString('en-US'), VIEW_W / 2, 60, 42, '#ffe9a8', 'rgba(255,160,50,0.65)');
  if (world.multiplier > 1) {
    glowText(ctx, `×${world.multiplier} COMBO`, VIEW_W / 2, 96, 24, COLORS.coreHot, 'rgba(255,140,50,0.8)');
    const barW = 180;
    const frac = Math.max(0, world.comboTimer / 2.5);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(VIEW_W / 2 - barW / 2, 112, barW, 6);
    ctx.fillStyle = COLORS.coreMid;
    ctx.fillRect(VIEW_W / 2 - barW / 2, 112, barW * frac, 6);
    ctx.restore();
  }

  // Lives as ship pips, top-right corner.
  text(ctx, 'SHIPS', VIEW_W - 34, 28, 16, COLORS.textDim, 'right', 800);
  for (let i = 0; i < p.lives; i++) {
    const x = VIEW_W - 46 - i * 34;
    const y = 62;
    ctx.save();
    shipPath(ctx, x, y, -Math.PI / 2, 1.15);
    ctx.fillStyle = COLORS.player;
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Core integrity bar, bottom-center.
  const barW = 440;
  const barH = 15;
  const bx = VIEW_W / 2 - barW / 2;
  const by = VIEW_H - 44;
  const frac = Math.max(0, world.core.integrity / CORE.startIntegrity);
  text(ctx, 'EMBER CORE', VIEW_W / 2, by - 18, 16, COLORS.textDim, 'center', 800);
  ctx.save();
  ctx.fillStyle = 'rgba(10, 14, 30, 0.85)';
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW, barH, 7);
  ctx.fill();
  ctx.stroke();
  const fill = ctx.createLinearGradient(bx, 0, bx + barW, 0);
  fill.addColorStop(0, COLORS.coreEdge);
  fill.addColorStop(0.6, COLORS.coreMid);
  fill.addColorStop(1, COLORS.coreHot);
  ctx.fillStyle = frac > 0.3 ? fill : COLORS.danger;
  if (frac > 0) {
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, (barW - 4) * frac, barH - 4, 5);
    ctx.fill();
  }
  ctx.restore();
  text(ctx, `${Math.ceil(world.core.integrity)}%`, VIEW_W / 2, by + barH / 2 + 1, 13, '#140d02', 'center', 900);
}

function drawBanner(ctx, world) {
  if (world.wavePhase !== 'banner' || world.state !== 'playing') return;
  const t = world.bannerTimer;
  const alpha = Math.min(1, t * 2.2, (1.9 - t) * 3 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  glowText(ctx, `WAVE ${world.wave}`, VIEW_W / 2, VIEW_H / 2 - 150, 58, COLORS.text, 'rgba(255,150,60,0.8)');
  const hint = world.wave === 1 ? 'DEFEND THE CORE' : world.wave === 2 ? 'WEAVERS INBOUND' : world.wave === 3 ? 'BRUTES INBOUND' : world.wave === 4 ? 'DARTERS INBOUND' : 'HOLD THE LINE';
  text(ctx, hint, VIEW_W / 2, VIEW_H / 2 - 104, 21, COLORS.cyan, 'center', 800);
  ctx.restore();
}

function drawTitle(ctx, world) {
  // Decorative sentries drifting on the title screen.
  drawCore(ctx, world);
  drawPlayer(ctx, world);

  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.35)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  glowText(ctx, 'EMBERCORE', VIEW_W / 2, 170, 96, '#ffe9a8', 'rgba(255,140,50,0.95)');
  text(ctx, 'THE LAST EMBER BURNS AT THE CENTER OF THE VOID', VIEW_W / 2, 232, 21, COLORS.cyan, 'center', 800);
  text(ctx, 'Pilot the lantern-ship. Shatter the shapes. Feed the fire.', VIEW_W / 2, 264, 19, COLORS.textDim, 'center', 600);

  const lines = [
    'WASD / ARROWS — FLY',
    'MOUSE — AIM      HOLD CLICK OR SPACE — FIRE',
    'CHAIN KILLS FOR ×8 · GATHER EMBERS TO MEND THE CORE',
    'P — PAUSE      R — RESTART',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 470 + i * 32, 19, COLORS.text, 'center', 700);
  });

  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'CLICK OR PRESS SPACE TO DEFEND', VIEW_W / 2, 640, 27, COLORS.coreHot, 'rgba(255,140,50,0.85)');
  }
  if (world.best > 0) {
    text(ctx, `BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, 680, 17, COLORS.textDim, 'center', 700);
  }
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
  ctx.fillStyle = 'rgba(6, 4, 12, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  const panelW = 620;
  const panelH = 360;
  const px = VIEW_W / 2 - panelW / 2;
  const py = VIEW_H / 2 - panelH / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 12, 28, 0.92)';
  ctx.strokeStyle = 'rgba(255, 150, 70, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  glowText(ctx, 'GAME OVER', VIEW_W / 2, py + 64, 62, COLORS.danger, 'rgba(255,77,109,0.8)');
  text(ctx, 'FINAL SCORE', VIEW_W / 2, py + 122, 19, COLORS.textDim, 'center', 800);
  glowText(ctx, world.finalScore.toLocaleString('en-US'), VIEW_W / 2, py + 168, 58, '#ffe9a8', 'rgba(255,160,50,0.85)');
  text(ctx, `WAVE REACHED ${world.waveReached}`, VIEW_W / 2, py + 222, 23, COLORS.text, 'center', 800);
  text(ctx, `BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, py + 256, 20, COLORS.cyan, 'center', 700);
  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, py + 312, 24, COLORS.coreHot, 'rgba(255,140,50,0.85)');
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
  for (const e of world.enemies) drawEnemy(ctx, world, e);
  drawBullets(ctx, world);
  if (world.state !== 'over') drawPlayer(ctx, world);
  drawFx(ctx, world);
  drawHud(ctx, world);
  drawBanner(ctx, world);

  if (world.state === 'paused') drawPaused(ctx, world);
  if (world.state === 'over') drawGameOver(ctx, world);

  ctx.restore();
}
