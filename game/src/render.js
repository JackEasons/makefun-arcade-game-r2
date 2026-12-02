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
  grad.addColorStop(1, '#070a1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Slow nebula clouds so the arena never reads as empty black in a still.
  const drift = world.time * 4;
  nebulaBlob(ctx, 240 + Math.sin(drift * 0.11) * 24, 150, 330, COLORS.nebulaA);
  nebulaBlob(ctx, 1040 + Math.cos(drift * 0.09) * 24, 560, 360, COLORS.nebulaB);
  nebulaBlob(ctx, 1080, 140, 260, COLORS.nebulaC);
  nebulaBlob(ctx, 180, 590, 280, COLORS.nebulaB);

  const halo = ctx.createRadialGradient(CORE.x, CORE.y, 40, CORE.x, CORE.y, 540);
  halo.addColorStop(0, 'rgba(255, 150, 50, 0.2)');
  halo.addColorStop(0.5, 'rgba(140, 80, 200, 0.07)');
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

  // Arena rings: the guard ring marks where core-guard kills pay double.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 200, 120, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, CORE.guardRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(120, 160, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(CORE.x, CORE.y, 330, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  for (const star of world.stars) {
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + star.tw);
    ctx.globalAlpha = 0.4 + 0.6 * tw * star.depth;
    ctx.fillStyle = COLORS.star;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Vignette to pull the eye to the middle of the arena.
  const vig = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.98);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawDangerVignette(ctx, world) {
  // Red edge pulse when the core is critical or was just hit.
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
    glowText(ctx, 'CORE CRITICAL', VIEW_W / 2, VIEW_H - 92, 24, COLORS.danger, 'rgba(255,56,96,0.85)');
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
  body.addColorStop(0, '#fff8dc');
  body.addColorStop(0.45, COLORS.coreHot);
  body.addColorStop(0.8, COLORS.coreMid);
  body.addColorStop(1, COLORS.coreEdge);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Flame tongues licking off the orb so the core reads as fire, not a ball.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const a = world.time * 1.6 + (i * Math.PI * 2) / 7;
    const wob = 0.75 + 0.25 * Math.sin(world.time * 6 + i * 1.7);
    const fx = core.x + Math.cos(a) * r * 0.92;
    const fy = core.y + Math.sin(a) * r * 0.92;
    const flame = ctx.createRadialGradient(fx, fy, 1, fx, fy, 22 * wob);
    flame.addColorStop(0, 'rgba(255,240,170,0.85)');
    flame.addColorStop(0.55, 'rgba(255,140,50,0.45)');
    flame.addColorStop(1, 'rgba(255,94,42,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(fx, fy, 22 * wob, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Rotating containment segments around the orb.
  ctx.save();
  ctx.strokeStyle = COLORS.coreHot;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,160,50,0.8)';
  ctx.shadowBlur = 10;
  const spin = world.time * 0.9;
  for (let i = 0; i < 3; i++) {
    const start = spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(core.x, core.y, r + 15, start, start + 1.25);
    ctx.stroke();
  }
  ctx.restore();

  // Integrity arc: full circle at 100, shrinking and reddening as it drops.
  const frac = Math.max(0, core.integrity / CORE.startIntegrity);
  ctx.save();
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 27, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = frac > 0.45 ? COLORS.coreHot : COLORS.danger;
  ctx.beginPath();
  ctx.arc(core.x, core.y, r + 27, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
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
    ctx.globalAlpha = Math.max(0, t.life / 0.28) * 0.45;
    ctx.fillStyle = COLORS.playerFlame;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Aim guide: a short dashed tick toward the mouse so aim reads instantly.
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 226, 122, 0.7)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.angle) * 26, p.y + Math.sin(p.angle) * 26);
  ctx.lineTo(p.x + Math.cos(p.angle) * 66, p.y + Math.sin(p.angle) * 66);
  ctx.stroke();
  ctx.restore();

  const flicker = 0.78 + Math.sin(world.time * 31) * 0.22;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.scale(1.35, 1.35);
  // Lantern flame behind the hull.
  const flame = ctx.createRadialGradient(-13, 0, 1, -13, 0, 19 * flicker);
  flame.addColorStop(0, 'rgba(255, 233, 168, 0.95)');
  flame.addColorStop(0.5, 'rgba(255, 122, 42, 0.6)');
  flame.addColorStop(1, 'rgba(255, 94, 42, 0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(-13, 0, 19 * flicker, 0, Math.PI * 2);
  ctx.fill();

  // Swept wings with cyan tips: the ship must never read as a second core.
  ctx.fillStyle = '#c65a1e';
  ctx.beginPath();
  ctx.moveTo(-2, -4);
  ctx.lineTo(-14, -15);
  ctx.lineTo(-8, -3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(-14, 15);
  ctx.lineTo(-8, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.playerAccent;
  ctx.beginPath();
  ctx.arc(-13, -14, 2.4, 0, Math.PI * 2);
  ctx.arc(-13, 14, 2.4, 0, Math.PI * 2);
  ctx.fill();

  const hull = ctx.createLinearGradient(-12, 0, 17, 0);
  hull.addColorStop(0, '#ff8a2a');
  hull.addColorStop(0.6, COLORS.player);
  hull.addColorStop(1, COLORS.playerBright);
  ctx.fillStyle = hull;
  ctx.shadowColor = 'rgba(255,160,50,0.85)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.quadraticCurveTo(5, -10, -12, -9);
  ctx.quadraticCurveTo(-6, 0, -12, 9);
  ctx.quadraticCurveTo(5, 10, 18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Cockpit stripe and lantern heart.
  ctx.strokeStyle = COLORS.playerAccent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(2, 0);
  ctx.stroke();
  ctx.fillStyle = '#fff8dc';
  ctx.beginPath();
  ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
  ctx.fill();

  if (p.muzzle > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flash = ctx.createRadialGradient(22, 0, 1, 22, 0, 13);
    flash.addColorStop(0, 'rgba(255,250,220,1)');
    flash.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(22, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  if (p.invuln > 0) {
    ctx.save();
    ctx.globalAlpha = 0.4 + 0.3 * Math.sin(world.time * 22);
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 10, 0, Math.PI * 2);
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
  const spawnScale = e.spawnT > 0 ? 1 - (e.spawnT / 0.35) * 0.55 : 1;
  const r = e.r * spawnScale;

  // Spawn portal: a shrinking ring telegraphs every arrival.
  if (e.spawnT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.spawnT / 0.35 + 0.25);
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8 + e.spawnT * 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Threat ring: shapes inside the guard ring pulse so the nearest danger
  // is always the first thing the eye finds.
  const coreDist = Math.hypot(e.x - world.core.x, e.y - world.core.y);
  if (coreDist <= CORE.guardRadius && world.state === 'playing') {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(world.time * 7 + e.phase);
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = e.color;
  ctx.shadowBlur = 14;
  ctx.fillStyle = flash ? '#ffffff' : e.color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';

  if (e.type === 'mite') {
    // Spiked triangle with a dark eye: fast, fragile, unmistakable.
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(facing);
    ctx.beginPath();
    ctx.moveTo(r + 4, 0);
    ctx.lineTo(-r * 0.7, -r);
    ctx.lineTo(-r * 0.35, 0);
    ctx.lineTo(-r * 0.7, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.beginPath();
    ctx.arc(r * 0.1, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.18, 0, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (e.type === 'weaver') {
    // Spinning diamond with an inner ring: the sine-strafer.
    polygon(ctx, e.x, e.y, r, 4, world.time * 2.4 + e.phase);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    polygon(ctx, e.x, e.y, r * 0.55, 4, -world.time * 2.4 + e.phase);
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(e.x, e.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'brute') {
    // Armoured hexagon: outer plates, dark core, crack lines as HP falls.
    polygon(ctx, e.x, e.y, r, 6, world.time * 0.7 + e.phase);
    ctx.fill();
    ctx.stroke();
    polygon(ctx, e.x, e.y, r * 0.58, 6, -world.time * 0.7 + e.phase);
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = flash ? '#ffffff' : '#ffd76a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (e.hp <= e.maxHp * 0.5) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.x - r * 0.5, e.y - r * 0.3);
      ctx.lineTo(e.x - r * 0.1, e.y + r * 0.05);
      ctx.lineTo(e.x - r * 0.35, e.y + r * 0.45);
      ctx.moveTo(e.x + r * 0.55, e.y - r * 0.35);
      ctx.lineTo(e.x + r * 0.15, e.y);
      ctx.stroke();
    }
    // HP arc around the brute.
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 9, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  } else if (e.type === 'darter') {
    if (e.mode === 'telegraph') {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(46, 230, 200, 0.9)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.aimX, e.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      // Target reticle where the dash will land.
      ctx.strokeStyle = 'rgba(46, 230, 200, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(e.aimX, e.aimY, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(e.aimX - 19, e.aimY);
      ctx.lineTo(e.aimX - 7, e.aimY);
      ctx.moveTo(e.aimX + 7, e.aimY);
      ctx.lineTo(e.aimX + 19, e.aimY);
      ctx.moveTo(e.aimX, e.aimY - 19);
      ctx.lineTo(e.aimX, e.aimY - 7);
      ctx.moveTo(e.aimX, e.aimY + 7);
      ctx.lineTo(e.aimX, e.aimY + 19);
      ctx.stroke();
      ctx.shadowBlur = 14;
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
      ctx.moveTo(-r - 16, 0);
      ctx.lineTo(-r * 0.4, -r * 0.5);
      ctx.lineTo(-r * 0.4, r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(r + 9, 0);
    ctx.lineTo(-r, -r * 0.68);
    ctx.lineTo(-r * 0.4, 0);
    ctx.lineTo(-r, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = flash ? '#ffffff' : e.dark;
    ctx.beginPath();
    ctx.arc(r * 0.15, 0, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawEmbers(ctx, world) {
  for (const ember of world.embers) {
    const blink = ember.life < 2 ? (Math.sin(world.time * 14 + ember.phase) > 0 ? 1 : 0.25) : 1;
    const bob = Math.sin(world.time * 4 + ember.phase) * 2;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(ember.x, ember.y + bob, 1, ember.x, ember.y + bob, 20);
    glow.addColorStop(0, 'rgba(255, 217, 106, 0.95)');
    glow.addColorStop(1, 'rgba(255, 160, 50, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y + bob, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(ember.x, ember.y + bob, ember.r + 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
}

function drawBullets(ctx, world) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = COLORS.bullet;
  ctx.lineCap = 'round';
  ctx.shadowColor = COLORS.bullet;
  ctx.shadowBlur = 10;
  for (const b of world.bullets) {
    const len = Math.hypot(b.vx, b.vy) || 1;
    const tx = b.x - (b.vx / len) * 24;
    const ty = b.y - (b.vy / len) * 24;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRepairBeam(ctx, world) {
  if (world.repairBeam <= 0) return;
  const p = world.player;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.repairBeam / 0.55 + 0.2);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 3.5;
  ctx.shadowColor = COLORS.cyan;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.quadraticCurveTo((p.x + world.core.x) / 2, (p.y + world.core.y) / 2 - 26, world.core.x, world.core.y);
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
    ctx.lineWidth = 4;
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
  for (const pop of world.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.6);
    ctx.font = `900 ${pop.size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(5,8,20,0.85)';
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

function drawHud(ctx, world) {
  const p = world.player;

  // Wave panel, top-left.
  hudPanel(ctx, 18, 14, 196, 108);
  text(ctx, 'WAVE', 38, 36, 18, COLORS.textDim, 'left', 800);
  glowText(ctx, String(world.wave), 38, 72, 46, COLORS.text, 'rgba(90,140,255,0.6)', 'left');
  const remaining = world.enemies.length + world.spawnQueue.length;
  text(ctx, `HOSTILES ${remaining}`, 38, 104, 17, COLORS.cyan, 'left', 800);

  // Score panel, top-center: score, combo pill and combo timer bar.
  hudPanel(ctx, VIEW_W / 2 - 190, 12, 380, world.multiplier > 1 ? 118 : 92);
  text(ctx, 'SCORE', VIEW_W / 2, 32, 18, COLORS.textDim, 'center', 800);
  glowText(ctx, world.score.toLocaleString('en-US'), VIEW_W / 2, 66, 46, '#ffe9a8', 'rgba(255,160,50,0.65)');
  if (world.multiplier > 1) {
    const label = `×${world.multiplier} COMBO`;
    ctx.save();
    ctx.font = `900 24px ${FONT}`;
    const labelW = ctx.measureText(label).width + 34;
    ctx.fillStyle = 'rgba(255,140,50,0.22)';
    ctx.strokeStyle = COLORS.coreHot;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - labelW / 2, 88, labelW, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    glowText(ctx, label, VIEW_W / 2, 105, 24, COLORS.coreHot, 'rgba(255,140,50,0.8)');
  }

  // Lives as ship pips in a panel, top-right corner.
  hudPanel(ctx, VIEW_W - 214, 14, 196, 84);
  text(ctx, 'SHIPS', VIEW_W - 38, 36, 17, COLORS.textDim, 'right', 800);
  for (let i = 0; i < p.lives; i++) {
    const x = VIEW_W - 54 - i * 38;
    const y = 68;
    ctx.save();
    shipPath(ctx, x, y, -Math.PI / 2, 1.3);
    ctx.fillStyle = COLORS.player;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }
  if (p.lives <= 0) {
    text(ctx, 'NO SHIPS', VIEW_W - 116, 68, 18, COLORS.danger, 'center', 800);
  }

  // Core integrity bar, bottom-center, segmented every 10%.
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
  const alpha = Math.min(1, t * 2.2, (1.9 - t) * 3 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  // Full-width band so the wave call reads even in the smallest thumbnail.
  const band = ctx.createLinearGradient(0, 0, VIEW_W, 0);
  band.addColorStop(0, 'rgba(8,11,28,0)');
  band.addColorStop(0.22, 'rgba(8,11,28,0.88)');
  band.addColorStop(0.78, 'rgba(8,11,28,0.88)');
  band.addColorStop(1, 'rgba(8,11,28,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, VIEW_H / 2 - 196, VIEW_W, 118);
  ctx.fillStyle = COLORS.coreHot;
  ctx.fillRect(0, VIEW_H / 2 - 196, VIEW_W, 3);
  ctx.fillRect(0, VIEW_H / 2 - 81, VIEW_W, 3);
  glowText(ctx, `WAVE ${world.wave}`, VIEW_W / 2, VIEW_H / 2 - 152, 62, COLORS.text, 'rgba(255,150,60,0.85)');
  const hint = world.wave === 1 ? 'DEFEND THE CORE' : world.wave === 2 ? 'WEAVERS INBOUND' : world.wave === 3 ? 'BRUTES INBOUND' : world.wave === 4 ? 'DARTERS INBOUND' : 'HOLD THE LINE';
  text(ctx, hint, VIEW_W / 2, VIEW_H / 2 - 104, 23, COLORS.cyan, 'center', 800);
  ctx.restore();
}

function drawTitle(ctx, world) {
  // Attract scene: the core ringed by the four shape kinds it must survive,
  // embers drifting, the lantern-ship on guard.
  drawCore(ctx, world);
  const sentries = [
    { type: 'mite', x: CORE.x - 450, y: CORE.y - 150, r: 15, color: '#ff3860', dark: '#5c0f22', phase: 0.4, vx: 1, vy: 1, hp: 1, maxHp: 1, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'weaver', x: CORE.x + 450, y: CORE.y - 140, r: 17, color: '#b26bff', dark: '#2c1450', phase: 1.2, vx: -1, vy: 1, hp: 2, maxHp: 2, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'brute', x: CORE.x + 465, y: CORE.y + 175, r: 32, color: '#e63b2e', dark: '#4d0f08', phase: 2.1, vx: -1, vy: -1, hp: 8, maxHp: 8, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
    { type: 'darter', x: CORE.x - 465, y: CORE.y + 175, r: 16, color: '#2ee6c8', dark: '#07332b', phase: 0.9, vx: 1, vy: -1, hp: 2, maxHp: 2, hitFlash: 0, spawnT: 0, mode: 'stalk', aimX: 0, aimY: 0 },
  ];
  for (const sentry of sentries) drawEnemy(ctx, world, sentry);
  drawPlayer(ctx, world);

  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.28)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  glowText(ctx, 'EMBERCORE', VIEW_W / 2, 150, 104, '#ffe9a8', 'rgba(255,140,50,0.95)');
  text(ctx, 'THE LAST EMBER BURNS AT THE CENTER OF THE VOID', VIEW_W / 2, 216, 22, COLORS.cyan, 'center', 800);
  text(ctx, 'Pilot the lantern-ship. Shatter the shapes. Feed the fire.', VIEW_W / 2, 248, 19, COLORS.textDim, 'center', 600);

  hudPanel(ctx, VIEW_W / 2 - 430, 452, 860, 140);
  const lines = [
    'WASD / ARROWS — FLY',
    'MOUSE — AIM      HOLD CLICK OR SPACE — FIRE',
    'CHAIN KILLS FOR ×8 · GUARD KILLS PAY BONUS · EMBERS MEND THE CORE',
    'P — PAUSE      R — RESTART',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 478 + i * 31, 19, COLORS.text, 'center', 700);
  });

  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'CLICK OR PRESS SPACE TO DEFEND', VIEW_W / 2, 640, 28, COLORS.coreHot, 'rgba(255,140,50,0.85)');
  }
  if (world.best > 0) {
    text(ctx, `BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, 682, 17, COLORS.textDim, 'center', 700);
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
  ctx.fillStyle = 'rgba(6, 4, 12, 0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.restore();

  const panelW = 660;
  const panelH = 404;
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

  glowText(ctx, 'GAME OVER', VIEW_W / 2, py + 62, 64, COLORS.danger, 'rgba(255,56,96,0.85)');
  text(ctx, world.core.integrity <= 0 ? 'THE EMBER HAS GONE OUT' : 'THE LANTERN-SHIP IS LOST', VIEW_W / 2, py + 104, 19, COLORS.textDim, 'center', 800);
  text(ctx, 'FINAL SCORE', VIEW_W / 2, py + 140, 19, COLORS.textDim, 'center', 800);
  glowText(ctx, world.finalScore.toLocaleString('en-US'), VIEW_W / 2, py + 186, 60, '#ffe9a8', 'rgba(255,160,50,0.85)');
  text(ctx, `WAVE REACHED ${world.waveReached}   ·   SHAPES SHATTERED ${world.kills}`, VIEW_W / 2, py + 238, 22, COLORS.text, 'center', 800);
  text(ctx, `BEST COMBO ×${world.maxMultiplier}   ·   BEST ${world.best.toLocaleString('en-US')}`, VIEW_W / 2, py + 272, 20, COLORS.cyan, 'center', 700);
  if (Math.sin(world.time * 3.2) > -0.25) {
    glowText(ctx, 'PRESS R OR CLICK TO PLAY AGAIN', VIEW_W / 2, py + 336, 25, COLORS.coreHot, 'rgba(255,140,50,0.85)');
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
  drawRepairBeam(ctx, world);
  for (const e of world.enemies) drawEnemy(ctx, world, e);
  drawBullets(ctx, world);
  if (world.state !== 'over') drawPlayer(ctx, world);
  drawFx(ctx, world);
  drawDangerVignette(ctx, world);
  drawHud(ctx, world);
  drawBanner(ctx, world);

  if (world.state === 'paused') drawPaused(ctx, world);
  if (world.state === 'over') drawGameOver(ctx, world);

  ctx.restore();
}
