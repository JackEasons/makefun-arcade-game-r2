// EMBERCORE power-ups: glowing letter orbs that drop from brutes, splitters,
// the Warden and every fourteenth kill. SPREAD triples the lantern-ship's
// streams, RAPID halves its fire interval, and the EMBER SHIELD absorbs one
// hit inside a visible bubble. Round 4 adds the NOVA orb: it fires the
// moment it is grabbed, sending a shockwave out from the ship that damages
// every shape it crosses and burns away enemy bullets (the wave itself is
// simulated in world.js, which owns kills and scoring). Each orb drifts,
// magnetises to the ship and announces itself with a label popup, so the
// reward loop is readable in a still screenshot as well as in play.

import { POWERUPS } from './config.js';

const TYPE_KEYS = Object.keys(POWERUPS.types);

export function dropPowerup(world, x, y, forcedType = null) {
  const type = forcedType ?? world.rng.pick(TYPE_KEYS);
  const orb = {
    type,
    x,
    y,
    vx: world.rng.range(-30, 30),
    vy: world.rng.range(-30, 30),
    r: POWERUPS.radius,
    life: POWERUPS.life,
    phase: world.rng.range(0, Math.PI * 2),
  };
  world.powerups.push(orb);
  return orb;
}

export function maybeDropPowerup(world, enemy) {
  if (enemy.type === 'warden') {
    dropPowerup(world, enemy.x - 40, enemy.y, 'nova');
    dropPowerup(world, enemy.x + 40, enemy.y, 'shield');
    return;
  }
  if (enemy.type === 'brute' && world.rng.chance(POWERUPS.bruteDropChance)) {
    dropPowerup(world, enemy.x, enemy.y);
    return;
  }
  if (enemy.type === 'splitter' && world.rng.chance(0.3)) {
    dropPowerup(world, enemy.x, enemy.y);
    return;
  }
  if (world.kills > 0 && world.kills % POWERUPS.killStreakDrop === 0) {
    dropPowerup(world, enemy.x, enemy.y);
  }
}

export function applyPowerup(world, type) {
  const p = world.player;
  const spec = POWERUPS.types[type];
  if (type === 'spread') p.spreadT = POWERUPS.spreadTime;
  else if (type === 'rapid') p.rapidT = POWERUPS.rapidTime;
  else if (type === 'shield') p.shieldT = POWERUPS.shieldTime;
  else if (type === 'nova') {
    // The shockwave itself runs in world.js (it owns kills and scoring);
    // queue it here so the pickup and the blast land in the same step.
    world.novaPending = (world.novaPending ?? 0) + 1;
  }
  world.popups.push({ x: p.x, y: p.y - 52, text: `${spec.label}!`, color: spec.color, size: 27, life: 1.05, maxLife: 1.05 });
  world.shockwaves.push({ x: p.x, y: p.y, r: 10, alpha: 0.9, color: spec.color, grow: 300 });
  world.events.push(type === 'nova' ? 'nova' : 'powerup');
}

export function updatePowerups(world, dt) {
  const p = world.player;
  const survivors = [];
  for (const orb of world.powerups) {
    orb.life -= dt;
    if (orb.life <= 0) continue;
    const dx = p.x - orb.x;
    const dy = p.y - orb.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < POWERUPS.magnetRadius) {
      orb.vx += (dx / dist) * 900 * dt;
      orb.vy += (dy / dist) * 900 * dt;
    }
    orb.vx *= Math.exp(-1.6 * dt);
    orb.vy *= Math.exp(-1.6 * dt);
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    if (dist <= POWERUPS.collectRadius + p.r * 0.4) {
      applyPowerup(world, orb.type);
      continue;
    }
    survivors.push(orb);
  }
  world.powerups = survivors;
}

export function tickPowerupTimers(world, dt) {
  const p = world.player;
  p.spreadT = Math.max(0, p.spreadT - dt);
  p.rapidT = Math.max(0, p.rapidT - dt);
  p.shieldT = Math.max(0, p.shieldT - dt);
}

export function activePowerupLabels(world) {
  const p = world.player;
  const labels = [];
  if (p.spreadT > 0) labels.push({ text: `SPREAD ${Math.ceil(p.spreadT)}s`, color: POWERUPS.types.spread.color });
  if (p.rapidT > 0) labels.push({ text: `RAPID ${Math.ceil(p.rapidT)}s`, color: POWERUPS.types.rapid.color });
  if (p.shieldT > 0) labels.push({ text: 'SHIELD UP', color: POWERUPS.types.shield.color });
  return labels;
}
