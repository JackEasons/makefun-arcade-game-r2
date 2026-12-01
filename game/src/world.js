// The game's rules and state, with no drawing and no browser in it: the lantern-ship, the
// Ember Core it defends, waves of void-shapes, bolts, embers, particles and the combo
// multiplier. step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sound, announcements) without the world knowing about screens. All
// randomness comes from the seeded generator handed in, so a seed always plays the same game.
import { COMBO, CORE, EMBER, ENEMIES, FIELD, LIVES, PALETTE, POOLS, SHIP, WAVE } from './config.js';
import { range } from './random.js';

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_EMBER = 4;
export const EVENT_CORE_HIT = 8;
export const EVENT_SHIP_HIT = 16;
export const EVENT_WAVE = 32;
export const EVENT_WAVE_CLEAR = 64;
export const EVENT_OVER = 128;

const KIND_NAMES = Object.keys(ENEMIES);
const TAU = Math.PI * 2;

function pool(count, make) {
  const items = [];
  for (let index = 0; index < count; index += 1) items.push(make());
  return items;
}

function free(items) {
  for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
  return null;
}

export function createWorld(random) {
  const ship = { x: CORE.x, y: CORE.y + 150, vx: 0, vy: 0, angle: -Math.PI / 2, invulnerable: 0, fireTimer: 0, thrusting: false };
  const core = { integrity: CORE.integrity, hitFlash: 0, pulse: 0 };
  const enemies = pool(POOLS.enemies, () => ({
    active: false, kind: 'mite', x: 0, y: 0, vx: 0, vy: 0, hp: 1, maxHp: 1, radius: 10,
    phase: 0, hitFlash: 0, mode: 'seek', modeTimer: 0, dashX: 0, dashY: 0, spin: 0,
  }));
  const bolts = pool(POOLS.bolts, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const embers = pool(POOLS.embers, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0 }));
  const particles = pool(POOLS.particles, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', drag: 0,
  }));
  const popups = pool(POOLS.popups, () => ({ active: false, x: 0, y: 0, life: 0, text: '', color: '#fff', size: 20 }));

  const state = {
    ship, core, enemies, bolts, embers, particles, popups,
    score: 0, lives: LIVES, wave: 0, kills: 0, elapsed: 0,
    combo: 0, comboTimer: 0, multiplier: 1,
    phase: 'banner', phaseTimer: 0, budget: 0, spawnTimer: 0,
    shake: 0, banner: { text: '', sub: '', timer: 0 }, over: false, coreDown: false,
  };

  function burst(x, y, color, count, speed, size, life) {
    for (let index = 0; index < count; index += 1) {
      const p = free(particles);
      if (p === null) return;
      const angle = random() * TAU;
      const velocity = speed * (0.25 + random() * 0.75);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * velocity;
      p.vy = Math.sin(angle) * velocity;
      p.maxLife = life * (0.5 + random() * 0.8);
      p.life = p.maxLife;
      p.size = size * (0.6 + random() * 0.9);
      p.color = color;
      p.drag = 2.2;
    }
  }

  function popup(x, y, text, color, size) {
    const item = free(popups);
    if (item === null) return;
    item.active = true;
    item.x = x; item.y = y;
    item.life = 0.95;
    item.text = text;
    item.color = color;
    item.size = size;
  }

  function setBanner(text, sub, seconds) {
    state.banner.text = text;
    state.banner.sub = sub;
    state.banner.timer = seconds;
  }

  function startWave(wave) {
    state.wave = wave;
    state.budget = WAVE.baseBudget + WAVE.budgetPerWave * (wave - 1);
    state.phase = 'banner';
    state.phaseTimer = 1.5;
    state.spawnTimer = 0.4;
    setBanner(`WAVE ${wave}`, wave === 1 ? 'Defend the Ember Core' : '', 1.5);
  }

  function reset() {
    ship.x = CORE.x; ship.y = CORE.y + 150; ship.vx = 0; ship.vy = 0;
    ship.angle = -Math.PI / 2; ship.invulnerable = 0; ship.fireTimer = 0;
    core.integrity = CORE.integrity; core.hitFlash = 0;
    for (const list of [enemies, bolts, embers, particles, popups]) {
      for (const item of list) item.active = false;
    }
    state.score = 0;
    state.lives = LIVES;
    state.kills = 0;
    state.elapsed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.shake = 0;
    state.over = false;
    state.coreDown = false;
    startWave(1);
  }

  function pickKind() {
    // Weighted mix that leans harder as waves rise; kinds join at their fromWave.
    const wave = state.wave;
    let total = 0;
    const weights = [];
    for (const name of KIND_NAMES) {
      const spec = ENEMIES[name];
      let weight = 0;
      if (wave >= spec.fromWave) {
        if (name === 'mite') weight = 10;
        else if (name === 'weaver') weight = 3 + wave * 0.4;
        else if (name === 'brute') weight = 1 + wave * 0.35;
        else if (name === 'darter') weight = 1.5 + wave * 0.3;
      }
      weights.push(weight);
      total += weight;
    }
    let roll = random() * total;
    for (let index = 0; index < KIND_NAMES.length; index += 1) {
      roll -= weights[index];
      if (roll <= 0) return KIND_NAMES[index];
    }
    return 'mite';
  }

  function spawnEnemy(kind, x, y) {
    const enemy = free(enemies);
    if (enemy === null) return;
    const spec = ENEMIES[kind];
    enemy.active = true;
    enemy.kind = kind;
    enemy.x = x; enemy.y = y;
    enemy.vx = 0; enemy.vy = 0;
    enemy.hp = spec.hp;
    enemy.maxHp = spec.hp;
    enemy.radius = spec.radius;
    enemy.phase = random() * TAU;
    enemy.hitFlash = 0;
    enemy.mode = 'seek';
    enemy.modeTimer = 0;
    enemy.spin = range(random, -1.6, 1.6);
  }

  function spawnAtEdge() {
    const margin = 24;
    const side = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = range(random, margin, FIELD.width - margin); y = FIELD.hudHeight + 6; }
    else if (side === 1) { x = range(random, margin, FIELD.width - margin); y = FIELD.height - 6; }
    else if (side === 2) { x = 6; y = range(random, FIELD.hudHeight + margin, FIELD.height - margin); }
    else { x = FIELD.width - 6; y = range(random, FIELD.hudHeight + margin, FIELD.height - margin); }
    spawnEnemy(pickKind(), x, y);
  }

  function addCombo() {
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.maxMultiplier, 1 + Math.floor(state.combo / COMBO.perStep));
  }

  function dropEmber(x, y) {
    const ember = free(embers);
    if (ember === null) return;
    ember.active = true;
    ember.x = x; ember.y = y;
    const angle = random() * TAU;
    ember.vx = Math.cos(angle) * EMBER.drift;
    ember.vy = Math.sin(angle) * EMBER.drift;
    ember.life = EMBER.life;
  }

  function killEnemy(enemy, events) {
    const spec = ENEMIES[enemy.kind];
    enemy.active = false;
    state.kills += 1;
    addCombo();
    const points = spec.score * state.multiplier;
    state.score += points;
    popup(enemy.x, enemy.y - enemy.radius, `+${points}`, PALETTE.ember, enemy.kind === 'brute' ? 26 : 19);
    burst(enemy.x, enemy.y, PALETTE[enemy.kind], enemy.kind === 'brute' ? 34 : 14, 260, 3.4, 0.55);
    if (enemy.kind === 'brute') {
      for (let index = 0; index < 3; index += 1) {
        spawnEnemy('mite', enemy.x + range(random, -16, 16), enemy.y + range(random, -16, 16));
      }
      dropEmber(enemy.x, enemy.y);
      dropEmber(enemy.x + 14, enemy.y);
      dropEmber(enemy.x - 14, enemy.y);
      state.shake = Math.min(10, state.shake + 3);
    } else if (random() < 0.72) {
      dropEmber(enemy.x, enemy.y);
    }
    return events | EVENT_KILL;
  }

  function hitShip(enemy, events) {
    enemy.active = false;
    burst(ship.x, ship.y, PALETTE.ship, 30, 320, 3.6, 0.7);
    burst(enemy.x, enemy.y, PALETTE[enemy.kind], 12, 240, 3, 0.5);
    state.lives -= 1;
    state.combo = 0;
    state.comboTimer = 0;
    state.multiplier = 1;
    state.shake = Math.min(16, state.shake + 9);
    events |= EVENT_SHIP_HIT;
    if (state.lives <= 0) {
      state.over = true;
      return events | EVENT_OVER;
    }
    ship.invulnerable = SHIP.invulnerable;
    const dx = ship.x - enemy.x;
    const dy = ship.y - enemy.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    ship.vx += (dx / dist) * 300;
    ship.vy += (dy / dist) * 300;
    return events;
  }

  function hitCore(enemy, events) {
    const spec = ENEMIES[enemy.kind];
    enemy.active = false;
    core.integrity = Math.max(0, core.integrity - spec.coreDamage);
    core.hitFlash = 0.35;
    state.shake = Math.min(14, state.shake + 6);
    burst(CORE.x, CORE.y, PALETTE.core, 18, 280, 3.4, 0.5);
    burst(enemy.x, enemy.y, PALETTE[enemy.kind], 10, 220, 3, 0.45);
    popup(CORE.x, CORE.y - CORE.radius - 18, `CORE -${spec.coreDamage}`, PALETTE.danger, 20);
    events |= EVENT_CORE_HIT;
    if (core.integrity <= 0) {
      state.coreDown = true;
      state.over = true;
      burst(CORE.x, CORE.y, PALETTE.coreHot, 90, 420, 4.5, 1.1);
      return events | EVENT_OVER;
    }
    return events;
  }

  function fireBolt(control) {
    const bolt = free(bolts);
    if (bolt === null) return false;
    const dx = control.aimX - ship.x;
    const dy = control.aimY - ship.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const spread = range(random, -0.02, 0.02);
    const cos = Math.cos(spread);
    const sin = Math.sin(spread);
    const ux = dx / dist;
    const uy = dy / dist;
    bolt.active = true;
    bolt.x = ship.x + ux * (SHIP.radius + 4);
    bolt.y = ship.y + uy * (SHIP.radius + 4);
    bolt.vx = (ux * cos - uy * sin) * SHIP.boltSpeed + ship.vx * 0.25;
    bolt.vy = (ux * sin + uy * cos) * SHIP.boltSpeed + ship.vy * 0.25;
    bolt.life = SHIP.boltLife;
    return true;
  }

  function steerEnemy(enemy, dt) {
    const spec = ENEMIES[enemy.kind];
    const speedScale = 1 + (state.wave - 1) * WAVE.speedPerWave;
    const toCoreX = CORE.x - enemy.x;
    const toCoreY = CORE.y - enemy.y;
    const coreDist = Math.max(1, Math.hypot(toCoreX, toCoreY));
    let wantX = (toCoreX / coreDist) * spec.speed * speedScale;
    let wantY = (toCoreY / coreDist) * spec.speed * speedScale;

    if (enemy.kind === 'weaver') {
      const sway = Math.sin(state.elapsed * 3.1 + enemy.phase) * 120;
      wantX += (-toCoreY / coreDist) * sway;
      wantY += (toCoreX / coreDist) * sway;
    } else if (enemy.kind === 'darter') {
      const toShipX = ship.x - enemy.x;
      const toShipY = ship.y - enemy.y;
      const shipDist = Math.max(1, Math.hypot(toShipX, toShipY));
      enemy.modeTimer -= dt;
      if (enemy.mode === 'seek') {
        wantX = (toShipX / shipDist) * spec.speed * speedScale;
        wantY = (toShipY / shipDist) * spec.speed * speedScale;
        if (shipDist < 300) { enemy.mode = 'aim'; enemy.modeTimer = 0.45; }
      } else if (enemy.mode === 'aim') {
        wantX = 0; wantY = 0;
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'dash';
          enemy.modeTimer = 0.42;
          enemy.dashX = (toShipX / shipDist) * 560;
          enemy.dashY = (toShipY / shipDist) * 560;
        }
      } else if (enemy.mode === 'dash') {
        wantX = enemy.dashX;
        wantY = enemy.dashY;
        if (enemy.modeTimer <= 0) { enemy.mode = 'recover'; enemy.modeTimer = 1.1; }
      } else if (enemy.modeTimer <= 0) {
        enemy.mode = 'seek';
      }
    }

    const blend = enemy.kind === 'darter' && enemy.mode === 'dash' ? 1 : Math.min(1, dt * 3.2);
    enemy.vx += (wantX - enemy.vx) * blend;
    enemy.vy += (wantY - enemy.vy) * blend;
    enemy.x += enemy.vx * dt;
    enemy.y += enemy.vy * dt;
    if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
  }

  function separateEnemies() {
    for (let i = 0; i < enemies.length; i += 1) {
      const a = enemies[i];
      if (!a.active) continue;
      for (let j = i + 1; j < enemies.length; j += 1) {
        const b = enemies[j];
        if (!b.active) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.radius + b.radius) * 0.82;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0.01 && distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          const push = ((minDist - dist) / dist) * 0.5;
          a.x -= dx * push; a.y -= dy * push;
          b.x += dx * push; b.y += dy * push;
        }
      }
    }
  }

  function aliveEnemies() {
    let count = 0;
    for (const enemy of enemies) if (enemy.active) count += 1;
    return count;
  }

  /**
   * One fixed step. `control` is { moveX, moveY, aimX, aimY, firing }. With `harmless` set
   * (the title screen's backdrop) shapes drift to the core and burst without harming it, and
   * the ship stays away.
   */
  function step(dt, control, harmless) {
    let events = 0;
    state.elapsed += dt;
    core.pulse += dt;
    if (core.hitFlash > 0) core.hitFlash = Math.max(0, core.hitFlash - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    if (state.banner.timer > 0) state.banner.timer = Math.max(0, state.banner.timer - dt);

    if (harmless) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnAtEdge();
        state.spawnTimer = 0.9;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        steerEnemy(enemy, dt);
        if (Math.hypot(CORE.x - enemy.x, CORE.y - enemy.y) < CORE.radius + enemy.radius * 0.5) {
          enemy.active = false;
          burst(enemy.x, enemy.y, PALETTE[enemy.kind], 8, 160, 2.6, 0.5);
        }
      }
      updateFx(dt);
      return events;
    }

    if (state.over) {
      updateFx(dt);
      return events;
    }

    // Combo decay.
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }

    // Ship movement: thrust, drag, clamp inside the arena below the HUD.
    const thrustLength = Math.hypot(control.moveX, control.moveY);
    ship.thrusting = thrustLength > 0;
    if (thrustLength > 0) {
      ship.vx += (control.moveX / thrustLength) * SHIP.accel * dt;
      ship.vy += (control.moveY / thrustLength) * SHIP.accel * dt;
    }
    const dragFactor = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= dragFactor;
    ship.vy *= dragFactor;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.max(SHIP.radius, Math.min(FIELD.width - SHIP.radius, ship.x));
    ship.y = Math.max(FIELD.hudHeight + SHIP.radius, Math.min(FIELD.height - SHIP.radius, ship.y));
    ship.angle = Math.atan2(control.aimY - ship.y, control.aimX - ship.x);
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
    if (ship.thrusting && random() < 0.75) {
      const back = ship.angle + Math.PI + range(random, -0.4, 0.4);
      const p = free(particles);
      if (p !== null) {
        p.active = true;
        p.x = ship.x - Math.cos(ship.angle) * SHIP.radius;
        p.y = ship.y - Math.sin(ship.angle) * SHIP.radius;
        p.vx = Math.cos(back) * 90;
        p.vy = Math.sin(back) * 90;
        p.maxLife = 0.32;
        p.life = p.maxLife;
        p.size = 2.6;
        p.color = PALETTE.ship;
        p.drag = 3;
      }
    }

    // Firing.
    ship.fireTimer -= dt;
    if (control.firing && ship.fireTimer <= 0) {
      if (fireBolt(control)) events |= EVENT_SHOOT;
      ship.fireTimer = SHIP.fireInterval;
    }

    // Wave flow.
    if (state.phase === 'banner') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) state.phase = 'spawning';
    } else if (state.phase === 'spawning') {
      if (state.budget > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          spawnAtEdge();
          state.budget -= 1;
          const interval = Math.max(WAVE.minInterval, WAVE.spawnInterval * WAVE.intervalScale ** (state.wave - 1));
          state.spawnTimer += interval * range(random, 0.7, 1.3);
        }
      } else if (aliveEnemies() === 0) {
        const bonus = WAVE.clearBonusPerWave * state.wave + Math.round(core.integrity);
        state.score += bonus;
        setBanner('WAVE CLEARED', `+${bonus}`, WAVE.lullSeconds);
        state.phase = 'lull';
        state.phaseTimer = WAVE.lullSeconds;
        events |= EVENT_WAVE_CLEAR;
      }
    } else if (state.phase === 'lull') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        startWave(state.wave + 1);
        events |= EVENT_WAVE;
      }
    }

    // Enemies.
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      steerEnemy(enemy, dt);
    }
    separateEnemies();

    // Bolts vs enemies.
    for (const bolt of bolts) {
      if (!bolt.active) continue;
      bolt.x += bolt.vx * dt;
      bolt.y += bolt.vy * dt;
      bolt.life -= dt;
      if (bolt.life <= 0 || bolt.x < -20 || bolt.x > FIELD.width + 20 || bolt.y < FIELD.hudHeight - 20 || bolt.y > FIELD.height + 20) {
        bolt.active = false;
        continue;
      }
      for (const enemy of enemies) {
        if (!enemy.active) continue;
        const dx = enemy.x - bolt.x;
        const dy = enemy.y - bolt.y;
        const reach = enemy.radius + 4;
        if (dx * dx + dy * dy <= reach * reach) {
          bolt.active = false;
          enemy.hp -= 1;
          enemy.hitFlash = 0.09;
          enemy.vx += bolt.vx * 0.06;
          enemy.vy += bolt.vy * 0.06;
          if (enemy.hp <= 0) events = killEnemy(enemy, events);
          else burst(bolt.x, bolt.y, PALETTE[enemy.kind], 3, 150, 2.2, 0.3);
          break;
        }
      }
    }

    // Enemies vs ship and core.
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      const coreDist = Math.hypot(CORE.x - enemy.x, CORE.y - enemy.y);
      if (coreDist < CORE.radius + enemy.radius * 0.55) {
        events = hitCore(enemy, events);
        if (state.over) break;
        continue;
      }
      if (ship.invulnerable === 0) {
        const shipDist = Math.hypot(ship.x - enemy.x, ship.y - enemy.y);
        if (shipDist < SHIP.radius + enemy.radius * 0.8) {
          events = hitShip(enemy, events);
          if (state.over) break;
        }
      }
    }

    // Embers.
    for (const ember of embers) {
      if (!ember.active) continue;
      ember.life -= dt;
      if (ember.life <= 0) {
        ember.active = false;
        continue;
      }
      const dx = ship.x - ember.x;
      const dy = ship.y - ember.y;
      const dist = Math.hypot(dx, dy);
      if (dist < EMBER.magnet) {
        ember.vx += (dx / Math.max(1, dist)) * 900 * dt;
        ember.vy += (dy / Math.max(1, dist)) * 900 * dt;
      }
      ember.vx *= Math.max(0, 1 - 1.6 * dt);
      ember.vy *= Math.max(0, 1 - 1.6 * dt);
      ember.x += ember.vx * dt;
      ember.y += ember.vy * dt;
      if (dist < SHIP.radius + EMBER.radius + 5) {
        ember.active = false;
        addCombo();
        const points = COMBO.emberScore * state.multiplier;
        state.score += points;
        popup(ember.x, ember.y - 10, `+${points}`, PALETTE.ember, 16);
        burst(ember.x, ember.y, PALETTE.ember, 5, 120, 2.2, 0.35);
        events |= EVENT_EMBER;
      }
    }

    updateFx(dt);
    return events;
  }

  function updateFx(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const dragFactor = Math.max(0, 1 - p.drag * dt);
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const item of popups) {
      if (!item.active) continue;
      item.life -= dt;
      item.y -= 42 * dt;
      if (item.life <= 0) item.active = false;
    }
  }

  reset();
  return { state, reset, step };
}
