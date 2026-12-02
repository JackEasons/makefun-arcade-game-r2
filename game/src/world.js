// EMBERCORE simulation: player lantern-ship, the Ember Core, four enemy
// types, bullets, embers, combo scoring, waves and particles. Rendering
// lives in render.js; this file only advances state. update() is called
// with a fixed dt (1/60) from main.js so play and staged shots agree.

import { BULLET, COLORS, COMBO, CORE, DARTER, EMBER, ENEMIES, PLAYER, VIEW_H, VIEW_W, WAVE, WAVE_MIX } from './config.js';
import { makeRng } from './random.js';

const BEST_KEY = 'embercore-best-score';

function loadBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw === null ? 0 : Number.parseInt(raw, 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Private mode or storage disabled: the best score just stays in memory.
  }
}

function makeStars(rng) {
  const stars = [];
  for (let i = 0; i < 150; i++) {
    stars.push({
      x: rng.range(0, VIEW_W),
      y: rng.range(0, VIEW_H),
      size: rng.range(0.6, 2.2),
      depth: rng.range(0.25, 1),
      tw: rng.range(0, Math.PI * 2),
    });
  }
  return stars;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    state: 'title', // title | playing | paused | over
    seed,
    rng,
    time: 0,
    player: freshPlayer(),
    core: { x: CORE.x, y: CORE.y, r: CORE.radius, integrity: CORE.startIntegrity, pulseTimer: 0 },
    enemies: [],
    bullets: [],
    embers: [],
    particles: [],
    popups: [],
    rings: [],
    shockwaves: [], // expanding kill rings drawn additively by the renderer
    stars: makeStars(rng),
    score: 0,
    best: loadBest(),
    finalScore: 0,
    waveReached: 0,
    multiplier: 1,
    maxMultiplier: 1,
    comboCount: 0,
    comboTimer: 0,
    emberBank: 0,
    kills: 0,
    coreFlash: 0, // seconds of red edge-flash left after the core is hit
    repairBeam: 0, // seconds the ship-to-core repair beam stays visible
    wave: 1,
    wavePhase: 'banner', // banner | fighting
    bannerTimer: 0,
    spawnQueue: [],
    spawnTimer: 0,
    shake: 0,
    events: [], // sound cues drained by main.js each frame
  };
  return world;
}

function freshPlayer() {
  return {
    x: CORE.x - 170,
    y: CORE.y + 120,
    vx: 0,
    vy: 0,
    r: PLAYER.radius,
    angle: -Math.PI / 3,
    lives: PLAYER.startLives,
    fireCd: 0,
    invuln: 0,
    muzzle: 0,
    trail: [],
  };
}

export function startGame(world) {
  world.player = freshPlayer();
  world.core.integrity = CORE.startIntegrity;
  world.core.pulseTimer = 0;
  world.enemies = [];
  world.bullets = [];
  world.embers = [];
  world.particles = [];
  world.popups = [];
  world.rings = [];
  world.shockwaves = [];
  world.score = 0;
  world.finalScore = 0;
  world.multiplier = 1;
  world.maxMultiplier = 1;
  world.comboCount = 0;
  world.comboTimer = 0;
  world.emberBank = 0;
  world.kills = 0;
  world.coreFlash = 0;
  world.repairBeam = 0;
  world.wave = 1;
  world.waveReached = 1;
  world.shake = 0;
  world.state = 'playing';
  beginWave(world, 1);
  world.events.push('uiStart');
}

function mixForWave(wave) {
  let weights = WAVE_MIX[0].weights;
  for (const row of WAVE_MIX) {
    if (wave >= row.fromWave) weights = row.weights;
  }
  return weights;
}

export function beginWave(world, wave) {
  world.wave = wave;
  world.waveReached = Math.max(world.waveReached, wave);
  const count = WAVE.baseCount + WAVE.perWave * wave;
  const weights = mixForWave(wave);
  world.spawnQueue = [];
  for (let i = 0; i < count; i++) world.spawnQueue.push(world.rng.weighted(weights));
  world.spawnTimer = 0.4;
  world.wavePhase = 'banner';
  world.bannerTimer = WAVE.bannerTime;
  world.events.push('waveStart');
}

function spawnInterval(wave) {
  return Math.max(WAVE.spawnIntervalMin, WAVE.spawnIntervalBase - WAVE.spawnIntervalStep * (wave - 1));
}

function edgeSpawnPoint(rng) {
  const edge = rng.int(0, 3);
  const margin = 30;
  if (edge === 0) return { x: rng.range(0, VIEW_W), y: -margin };
  if (edge === 1) return { x: VIEW_W + margin, y: rng.range(0, VIEW_H) };
  if (edge === 2) return { x: rng.range(0, VIEW_W), y: VIEW_H + margin };
  return { x: -margin, y: rng.range(0, VIEW_H) };
}

export function spawnEnemy(world, type, at) {
  const spec = ENEMIES[type];
  const point = at ?? edgeSpawnPoint(world.rng);
  const speedScale = 1 + (world.wave - 1) * WAVE.speedScalePerWave;
  const enemy = {
    type,
    x: point.x,
    y: point.y,
    vx: 0,
    vy: 0,
    r: spec.radius,
    hp: spec.hp,
    maxHp: spec.hp,
    speed: spec.speed * speedScale * world.rng.range(0.9, 1.1),
    score: spec.score,
    damage: spec.damage,
    color: spec.color,
    dark: spec.dark,
    phase: world.rng.range(0, Math.PI * 2),
    hitFlash: 0,
    spawnT: 0.35, // portal-in: scales up from the spawn ring, still collidable
    mode: 'stalk', // darter only: stalk | telegraph | dash | recover
    modeTimer: DARTER.stalkTime,
    dashVx: 0,
    dashVy: 0,
    aimX: 0,
    aimY: 0,
  };
  world.enemies.push(enemy);
  return enemy;
}

function burst(world, x, y, color, count, speed, size) {
  for (let i = 0; i < count; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(speed * 0.25, speed);
    const life = world.rng.range(0.25, 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life,
      maxLife: life,
      size: world.rng.range(size * 0.5, size),
      color,
      drag: 3.2,
    });
  }
}

function popup(world, x, y, text, color, size = 20) {
  world.popups.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9 });
}

function resetCombo(world) {
  world.comboCount = 0;
  world.multiplier = 1;
  world.comboTimer = 0;
}

function registerKill(world, enemy) {
  world.kills += 1;
  world.comboCount += 1;
  const previousMultiplier = world.multiplier;
  world.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(world.comboCount / COMBO.killsPerStep));
  world.maxMultiplier = Math.max(world.maxMultiplier, world.multiplier);
  world.comboTimer = COMBO.window;
  if (world.multiplier > previousMultiplier) {
    popup(world, world.player.x, world.player.y - 44, `COMBO ×${world.multiplier}!`, COLORS.coreHot, 26);
  }
  // Risk pays: a kill made while the shape is closing on the core earns the
  // core-guard bonus on top of its base score.
  const coreDist = Math.hypot(enemy.x - world.core.x, enemy.y - world.core.y);
  const guarded = coreDist <= CORE.guardRadius;
  const gained = (enemy.score + (guarded ? CORE.guardBonus : 0)) * world.multiplier;
  world.score += gained;
  popup(world, enemy.x, enemy.y - enemy.r - 8, `+${gained}`, COLORS.playerBright, enemy.type === 'brute' ? 30 : 22);
  if (guarded) {
    popup(world, enemy.x, enemy.y + enemy.r + 14, 'CORE GUARD!', COLORS.cyan, 17);
  }
  world.shockwaves.push({ x: enemy.x, y: enemy.y, r: 6, alpha: 0.85, color: enemy.color, grow: enemy.type === 'brute' ? 340 : 230 });
  const spec = ENEMIES[enemy.type];
  for (let i = 0; i < spec.embers; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(30, 110);
    world.embers.push({
      x: enemy.x,
      y: enemy.y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      r: EMBER.radius,
      life: EMBER.life,
      phase: world.rng.range(0, Math.PI * 2),
    });
  }
  burst(world, enemy.x, enemy.y, enemy.color, enemy.type === 'brute' ? 34 : 16, enemy.type === 'brute' ? 300 : 220, 4.2);
  burst(world, enemy.x, enemy.y, '#ffffff', 5, 150, 2.6);
  world.events.push('explosion');
  if (enemy.type === 'brute') world.shake = Math.max(world.shake, 6);
}

function damageCore(world, enemy) {
  world.core.integrity = Math.max(0, world.core.integrity - enemy.damage);
  burst(world, enemy.x, enemy.y, COLORS.coreEdge, 22, 260, 4.2);
  world.shockwaves.push({ x: world.core.x, y: world.core.y, r: world.core.r, alpha: 0.9, color: COLORS.danger, grow: 300 });
  popup(world, world.core.x, world.core.y - world.core.r - 22, `-${enemy.damage} CORE`, COLORS.danger, 26);
  world.coreFlash = 0.45;
  world.shake = Math.max(world.shake, 8);
  world.events.push('coreHit');
  resetCombo(world);
  if (world.core.integrity <= 0) endGame(world);
}

function damagePlayer(world, enemy) {
  const p = world.player;
  p.lives -= 1;
  p.invuln = PLAYER.invulnTime;
  const dx = p.x - enemy.x;
  const dy = p.y - enemy.y;
  const len = Math.hypot(dx, dy) || 1;
  p.vx += (dx / len) * PLAYER.knockback;
  p.vy += (dy / len) * PLAYER.knockback;
  burst(world, p.x, p.y, COLORS.player, 18, 240, 3.4);
  popup(world, p.x, p.y - 26, 'SHIP HIT!', COLORS.danger, 22);
  world.shake = Math.max(world.shake, 8);
  world.events.push('playerHit');
  resetCombo(world);
  if (p.lives <= 0) endGame(world);
}

function endGame(world) {
  if (world.state === 'over') return;
  world.state = 'over';
  world.finalScore = world.score;
  world.waveReached = world.wave;
  if (world.score > world.best) {
    world.best = world.score;
    saveBest(world.best);
  }
  burst(world, world.core.x, world.core.y, COLORS.coreMid, 55, 360, 5);
  world.shockwaves.push({ x: world.core.x, y: world.core.y, r: 10, alpha: 1, color: COLORS.coreHot, grow: 420 });
  world.shake = Math.max(world.shake, 11);
  world.events.push('gameOver');
}

function moveToward(enemy, tx, ty, speed, dt) {
  const dx = tx - enemy.x;
  const dy = ty - enemy.y;
  const len = Math.hypot(dx, dy) || 1;
  enemy.vx = (dx / len) * speed;
  enemy.vy = (dy / len) * speed;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  return len;
}

function updateEnemy(world, enemy, dt) {
  const core = world.core;
  const player = world.player;
  enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
  enemy.spawnT = Math.max(0, enemy.spawnT - dt);

  if (enemy.type === 'mite') {
    const wobble = Math.sin(world.time * 3.1 + enemy.phase) * 26;
    const dx = core.x - enemy.x;
    const dy = core.y - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    enemy.vx = (dx / len) * enemy.speed + (-dy / len) * wobble;
    enemy.vy = (dy / len) * enemy.speed + (dx / len) * wobble;
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
  } else if (enemy.type === 'weaver') {
    const dx = core.x - enemy.x;
    const dy = core.y - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    const strafe = Math.sin(world.time * 2.2 + enemy.phase) * 120;
    enemy.vx = (dx / len) * enemy.speed + (-dy / len) * strafe;
    enemy.vy = (dy / len) * enemy.speed + (dx / len) * strafe;
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
  } else if (enemy.type === 'brute') {
    moveToward(enemy, core.x, core.y, enemy.speed, dt);
  } else if (enemy.type === 'darter') {
    enemy.modeTimer -= dt;
    if (enemy.mode === 'stalk') {
      moveToward(enemy, core.x, core.y, enemy.speed * 0.55, dt);
      if (enemy.modeTimer <= 0) {
        // Dash at whichever target is closer: the ship or the core.
        const toPlayer = Math.hypot(player.x - enemy.x, player.y - enemy.y);
        const toCore = Math.hypot(core.x - enemy.x, core.y - enemy.y);
        const target = toPlayer < toCore ? player : core;
        enemy.aimX = target.x;
        enemy.aimY = target.y;
        enemy.mode = 'telegraph';
        enemy.modeTimer = DARTER.telegraphTime;
      }
    } else if (enemy.mode === 'telegraph') {
      enemy.vx = 0;
      enemy.vy = 0;
      if (enemy.modeTimer <= 0) {
        const dx = enemy.aimX - enemy.x;
        const dy = enemy.aimY - enemy.y;
        const len = Math.hypot(dx, dy) || 1;
        enemy.dashVx = (dx / len) * DARTER.dashSpeed;
        enemy.dashVy = (dy / len) * DARTER.dashSpeed;
        enemy.mode = 'dash';
        enemy.modeTimer = DARTER.dashTime;
      }
    } else if (enemy.mode === 'dash') {
      enemy.vx = enemy.dashVx;
      enemy.vy = enemy.dashVy;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (enemy.modeTimer <= 0) {
        enemy.mode = 'recover';
        enemy.modeTimer = DARTER.recoverTime;
      }
    } else {
      moveToward(enemy, core.x, core.y, enemy.speed * 0.4, dt);
      if (enemy.modeTimer <= 0) {
        enemy.mode = 'stalk';
        enemy.modeTimer = DARTER.stalkTime;
      }
    }
  }
}

function updatePlayer(world, frame, dt) {
  const p = world.player;
  p.fireCd = Math.max(0, p.fireCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.muzzle = Math.max(0, p.muzzle - dt);

  p.vx += frame.mx * PLAYER.accel * dt;
  p.vy += frame.my * PLAYER.accel * dt;
  const damp = Math.exp(-PLAYER.damping * dt);
  p.vx *= damp;
  p.vy *= damp;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > PLAYER.maxSpeed) {
    p.vx = (p.vx / speed) * PLAYER.maxSpeed;
    p.vy = (p.vy / speed) * PLAYER.maxSpeed;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(p.r + 4, Math.min(VIEW_W - p.r - 4, p.x));
  p.y = Math.max(p.r + 4, Math.min(VIEW_H - p.r - 4, p.y));

  // The core is solid: slide around it instead of overlapping.
  const cdx = p.x - world.core.x;
  const cdy = p.y - world.core.y;
  const cdist = Math.hypot(cdx, cdy);
  const minDist = world.core.r + p.r + 2;
  if (cdist < minDist && cdist > 0) {
    p.x = world.core.x + (cdx / cdist) * minDist;
    p.y = world.core.y + (cdy / cdist) * minDist;
  }

  p.angle = Math.atan2(frame.aimY - p.y, frame.aimX - p.x);

  // Engine trail: remember recent positions for the renderer.
  p.trail.push({ x: p.x, y: p.y, life: 0.28 });
  if (p.trail.length > 18) p.trail.shift();
  for (const t of p.trail) t.life -= dt;
  p.trail = p.trail.filter((t) => t.life > 0);

  if (frame.fire && p.fireCd <= 0) {
    p.fireCd = PLAYER.fireInterval;
    p.muzzle = 0.05;
    const a = p.angle + world.rng.range(-BULLET.spread, BULLET.spread);
    world.bullets.push({
      x: p.x + Math.cos(p.angle) * (p.r + 4),
      y: p.y + Math.sin(p.angle) * (p.r + 4),
      vx: Math.cos(a) * BULLET.speed + p.vx * 0.25,
      vy: Math.sin(a) * BULLET.speed + p.vy * 0.25,
      r: BULLET.radius,
      life: BULLET.life,
    });
    world.events.push('shoot');
  }
}

function updateBullets(world, dt) {
  const survivors = [];
  for (const b of world.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < -20 || b.x > VIEW_W + 20 || b.y < -20 || b.y > VIEW_H + 20) continue;
    let consumed = false;
    for (const e of world.enemies) {
      if (e.hp <= 0) continue;
      const d = Math.hypot(e.x - b.x, e.y - b.y);
      if (d <= e.r + b.r) {
        e.hp -= 1;
        e.hitFlash = 0.09;
        burst(world, b.x, b.y, COLORS.bullet, 3, 120, 2.2);
        world.events.push('hit');
        consumed = true;
        if (e.hp <= 0) registerKill(world, e);
        break;
      }
    }
    if (!consumed) survivors.push(b);
  }
  world.bullets = survivors;
  world.enemies = world.enemies.filter((e) => e.hp > 0);
}

function updateEmbers(world, dt) {
  const p = world.player;
  const survivors = [];
  for (const ember of world.embers) {
    ember.life -= dt;
    if (ember.life <= 0) continue;
    const dx = p.x - ember.x;
    const dy = p.y - ember.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < EMBER.magnetRadius) {
      ember.vx += (dx / dist) * EMBER.magnetAccel * dt;
      ember.vy += (dy / dist) * EMBER.magnetAccel * dt;
    }
    ember.vx *= Math.exp(-2.2 * dt);
    ember.vy *= Math.exp(-2.2 * dt);
    ember.x += ember.vx * dt;
    ember.y += ember.vy * dt;
    if (dist <= EMBER.collectRadius + p.r * 0.4) {
      const gained = EMBER.score * world.multiplier;
      world.score += gained;
      world.comboTimer = Math.min(COMBO.window, world.comboTimer + COMBO.emberTimeBonus);
      world.emberBank += 1;
      popup(world, ember.x, ember.y - 10, `+${gained}`, COLORS.ember, 15);
      if (world.emberBank >= EMBER.bankForRepair) {
        world.emberBank = 0;
        if (world.core.integrity < CORE.startIntegrity) {
          world.core.integrity = Math.min(CORE.startIntegrity, world.core.integrity + 1);
          world.repairBeam = 0.55;
          popup(world, world.core.x, world.core.y - world.core.r - 24, '+1 CORE', COLORS.cyan, 21);
        }
      }
      burst(world, ember.x, ember.y, COLORS.ember, 4, 90, 2.4);
      world.events.push('pickup');
      continue;
    }
    survivors.push(ember);
  }
  world.embers = survivors;
}

function updateFx(world, dt) {
  for (const particle of world.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    const damp = Math.exp(-particle.drag * dt);
    particle.vx *= damp;
    particle.vy *= damp;
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  for (const pop of world.popups) {
    pop.life -= dt;
    pop.y -= 42 * dt;
  }
  world.popups = world.popups.filter((p) => p.life > 0);

  world.core.pulseTimer -= dt;
  if (world.core.pulseTimer <= 0) {
    world.core.pulseTimer = CORE.pulseEvery;
    world.rings.push({ r: world.core.r + 4, alpha: 0.5 });
  }
  for (const ring of world.rings) {
    ring.r += 90 * dt;
    ring.alpha -= dt * 0.55;
  }
  world.rings = world.rings.filter((r) => r.alpha > 0);

  for (const wave of world.shockwaves) {
    wave.r += wave.grow * dt;
    wave.alpha -= dt * 2.4;
  }
  world.shockwaves = world.shockwaves.filter((w) => w.alpha > 0);
  world.coreFlash = Math.max(0, world.coreFlash - dt);
  world.repairBeam = Math.max(0, world.repairBeam - dt);

  for (const star of world.stars) {
    star.y += 6 * star.depth * dt;
    star.x -= 3 * star.depth * dt;
    if (star.y > VIEW_H + 2) star.y = -2;
    if (star.x < -2) star.x = VIEW_W + 2;
  }

  world.shake = Math.max(0, world.shake - dt * 26);
}

export function update(world, frame, dt) {
  world.time += dt;

  if (world.state === 'title' || world.state === 'over') {
    updateFx(world, dt);
    // Keep leftover enemies drifting on the game-over screen for atmosphere.
    if (world.state === 'over') {
      for (const e of world.enemies) updateEnemy(world, e, dt * 0.35);
    }
    return;
  }
  if (world.state !== 'playing') return;

  // Wave flow: banner, then spawning until the queue drains.
  if (world.wavePhase === 'banner') {
    world.bannerTimer -= dt;
    if (world.bannerTimer <= 0) world.wavePhase = 'fighting';
  } else if (world.spawnQueue.length > 0) {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      world.spawnTimer = spawnInterval(world.wave);
      spawnEnemy(world, world.spawnQueue.shift());
    }
  }

  updatePlayer(world, frame, dt);
  for (const e of world.enemies) updateEnemy(world, e, dt);
  updateBullets(world, dt);
  updateEmbers(world, dt);

  // Contacts: enemies that reach the core or the ship.
  const stillAlive = [];
  for (const e of world.enemies) {
    const coreDist = Math.hypot(e.x - world.core.x, e.y - world.core.y);
    if (coreDist <= world.core.r + e.r * 0.8) {
      damageCore(world, e);
      continue;
    }
    const p = world.player;
    const playerDist = Math.hypot(e.x - p.x, e.y - p.y);
    if (playerDist <= e.r + p.r && p.invuln <= 0) {
      damagePlayer(world, e);
      continue;
    }
    stillAlive.push(e);
  }
  world.enemies = stillAlive;
  if (world.state !== 'playing') {
    updateFx(world, dt);
    return;
  }

  // Combo decay.
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) resetCombo(world);
  }

  // Wave cleared?
  if (world.wavePhase === 'fighting' && world.spawnQueue.length === 0 && world.enemies.length === 0) {
    const bonus = WAVE.clearBonusPerWave * world.wave;
    world.score += bonus;
    popup(world, VIEW_W / 2, VIEW_H / 2 - 100, `WAVE ${world.wave} CLEAR  +${bonus}`, COLORS.cyan, 30);
    world.shockwaves.push({ x: world.core.x, y: world.core.y, r: world.core.r + 6, alpha: 0.8, color: COLORS.cyan, grow: 260 });
    beginWave(world, world.wave + 1);
  }

  updateFx(world, dt);
}
