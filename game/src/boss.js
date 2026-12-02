// EMBERCORE boss: the Warden of the Void. Every fifth wave a giant
// eight-sided siege engine takes up an orbit around the Ember Core, rings
// the arena with radial bullet bursts, fans aimed shots at the lantern-ship
// and summons mites. It is a normal enemy record with type 'warden' plus
// boss timers, so bullets, scoring and rendering treat it uniformly; this
// module owns its spawning and its attack patterns.

import { CORE, ENEMY_BULLET, WARDEN } from './config.js';

export function isBossWave(wave) {
  return wave >= WARDEN.everyWaves && wave % WARDEN.everyWaves === 0;
}

export function wardenHpForWave(wave) {
  return 70 + Math.max(0, wave - WARDEN.everyWaves) * WARDEN.hpPerWave;
}

export function spawnWarden(world) {
  const angle = world.rng.range(0, Math.PI * 2);
  const warden = {
    type: 'warden',
    x: CORE.x + Math.cos(angle) * WARDEN.orbitRadius,
    y: CORE.y + Math.sin(angle) * WARDEN.orbitRadius,
    vx: 0,
    vy: 0,
    r: 80,
    hp: wardenHpForWave(world.wave),
    maxHp: wardenHpForWave(world.wave),
    speed: 34,
    score: 5000,
    damage: 30,
    color: '#ff8c1a',
    dark: '#3d1c04',
    phase: world.rng.range(0, Math.PI * 2),
    hitFlash: 0,
    spawnT: 0.6,
    mode: 'orbit',
    modeTimer: 0,
    dashVx: 0,
    dashVy: 0,
    aimX: 0,
    aimY: 0,
    orbitAngle: angle,
    orbitDir: world.rng.chance(0.5) ? 1 : -1,
    radialTimer: 1.6,
    aimedTimer: 2.2,
    summonTimer: 4.0,
    enraged: false,
  };
  world.enemies.push(warden);
  world.warden = warden;
  world.events.push('bossIn');
  return warden;
}

export function activeWarden(world) {
  return world.enemies.find((e) => e.type === 'warden' && e.hp > 0) ?? null;
}

function fireEnemyBullet(world, x, y, angle, speedScale = 1) {
  world.enemyBullets.push({
    x,
    y,
    vx: Math.cos(angle) * ENEMY_BULLET.speed * speedScale,
    vy: Math.sin(angle) * ENEMY_BULLET.speed * speedScale,
    r: ENEMY_BULLET.radius,
    life: ENEMY_BULLET.life,
  });
}

export function wardenRadialBurst(world, warden) {
  const count = warden.enraged ? WARDEN.radialCount + 6 : WARDEN.radialCount;
  const offset = world.rng.range(0, Math.PI * 2);
  for (let i = 0; i < count; i++) {
    const a = offset + (i * Math.PI * 2) / count;
    fireEnemyBullet(world, warden.x + Math.cos(a) * (warden.r + 6), warden.y + Math.sin(a) * (warden.r + 6), a);
  }
  world.events.push('bossFire');
}

export function wardenAimedFan(world, warden) {
  const p = world.player;
  const base = Math.atan2(p.y - warden.y, p.x - warden.x);
  for (const offset of [-0.16, 0, 0.16]) {
    fireEnemyBullet(world, warden.x + Math.cos(base) * (warden.r + 6), warden.y + Math.sin(base) * (warden.r + 6), base + offset, 1.15);
  }
  world.events.push('bossFire');
}

export function updateWarden(world, warden, dt) {
  warden.hitFlash = Math.max(0, warden.hitFlash - dt);
  warden.spawnT = Math.max(0, warden.spawnT - dt);
  const hpFrac = warden.hp / warden.maxHp;
  if (!warden.enraged && hpFrac <= WARDEN.enrageAt) {
    warden.enraged = true;
    world.popups.push({ x: warden.x, y: warden.y - warden.r - 26, text: 'WARDEN ENRAGED!', color: '#ff3860', size: 28, life: 1.1, maxLife: 1.1 });
    world.shake = Math.max(world.shake, 7);
    world.events.push('bossIn');
  }
  const pace = warden.enraged ? 1.55 : 1;
  warden.orbitAngle += WARDEN.orbitSpeed * warden.orbitDir * pace * dt;
  const breathe = Math.sin(world.time * 0.7 + warden.phase) * 26;
  const radius = WARDEN.orbitRadius + breathe;
  const targetX = CORE.x + Math.cos(warden.orbitAngle) * radius;
  const targetY = CORE.y + Math.sin(warden.orbitAngle) * radius;
  warden.vx = (targetX - warden.x) * 2.2;
  warden.vy = (targetY - warden.y) * 2.2;
  warden.x += warden.vx * dt;
  warden.y += warden.vy * dt;
  if (warden.spawnT > 0) return;
  warden.radialTimer -= dt * pace;
  if (warden.radialTimer <= 0) {
    warden.radialTimer = WARDEN.radialEvery;
    wardenRadialBurst(world, warden);
  }
  warden.aimedTimer -= dt * pace;
  if (warden.aimedTimer <= 0) {
    warden.aimedTimer = WARDEN.aimedEvery;
    wardenAimedFan(world, warden);
  }
  warden.summonTimer -= dt;
  if (warden.summonTimer <= 0) {
    warden.summonTimer = WARDEN.summonEvery;
    world.wardenSummons = (world.wardenSummons ?? 0) + WARDEN.summonCount;
  }
}

export function updateEnemyBullets(world, dt, onPlayerHit, onCoreHit) {
  const survivors = [];
  const p = world.player;
  for (const b of world.enemyBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -30 || b.x > 1310 || b.y < -30 || b.y > 750) continue;
    const coreDist = Math.hypot(b.x - world.core.x, b.y - world.core.y);
    if (coreDist <= world.core.r + b.r) {
      onCoreHit(world, b);
      continue;
    }
    const playerDist = Math.hypot(b.x - p.x, b.y - p.y);
    if (playerDist <= p.r + b.r && p.invuln <= 0) {
      onPlayerHit(world, b);
      continue;
    }
    survivors.push(b);
  }
  world.enemyBullets = survivors;
}
