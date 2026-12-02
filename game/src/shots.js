// Screenshot staging for EMBERCORE. When the page is opened with ?shot=play
// (or wave / ember / over / title), main.js hands the world here instead of
// running the live loop: we build a deterministic mid-action scene, step the
// fixed simulation with scripted input so bullets and particles are in
// flight, then freeze on the final frame and flag window.__shotReady. Each
// scene is composed dense and bold so it still reads at thumbnail size:
// big silhouettes, enemies across the whole frame, explosions mid-burst,
// and the HUD panels carrying score, wave, ships and core integrity.

import { CORE, VIEW_H, VIEW_W } from './config.js';
import { spawnEnemy, startGame, update } from './world.js';

const STEP = 1 / 60;

function nearestEnemy(world) {
  const p = world.player;
  let best = null;
  let bestDist = Infinity;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

// One scripted frame: aim at the nearest enemy, hold fire, and strafe in a
// slow orbit around the core so the ship reads as mid-manoeuvre.
function scriptedFrame(world, tick) {
  const p = world.player;
  const target = nearestEnemy(world);
  const orbit = Math.sin(tick * 0.012) > 0 ? 1 : -1;
  const dx = p.x - world.core.x;
  const dy = p.y - world.core.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    mx: (-dy / len) * orbit,
    my: (dx / len) * orbit,
    aimX: target ? target.x : VIEW_W / 2,
    aimY: target ? target.y : VIEW_H / 3,
    fire: true,
  };
}

function stepScene(world, ticks) {
  for (let i = 0; i < ticks; i++) {
    update(world, scriptedFrame(world, i), STEP);
  }
  world.events.length = 0;
}

function ringPositions(count, radius, offset = 0) {
  const points = [];
  for (let i = 0; i < count; i++) {
    const a = offset + (i * Math.PI * 2) / count;
    points.push({ x: CORE.x + Math.cos(a) * radius, y: CORE.y + Math.sin(a) * radius });
  }
  return points;
}

function scatterEmbers(world, points) {
  for (const point of points) {
    world.embers.push({
      x: point.x,
      y: point.y,
      vx: 0,
      vy: 0,
      r: 6,
      life: 8,
      phase: world.rng.range(0, Math.PI * 2),
    });
  }
}

// A frozen explosion burst so the still frame keeps its mid-action energy.
function addBurst(world, x, y, color) {
  for (let i = 0; i < 24; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(50, 260);
    const life = world.rng.range(0.35, 0.7);
    world.particles.push({
      x: x + Math.cos(a) * world.rng.range(0, 26),
      y: y + Math.sin(a) * world.rng.range(0, 26),
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life,
      maxLife: 0.75,
      size: world.rng.range(2.4, 5),
      color,
      drag: 3.2,
    });
  }
  world.shockwaves.push({ x, y, r: 30, alpha: 0.8, color, grow: 240 });
}

// Freeze every staged enemy mid-portal-free so silhouettes render at full size,
// except any left with spawnT set on purpose to show the spawn rings. Also
// clears hit-flash so no enemy renders white in the still.
function settleEnemies(world) {
  for (const e of world.enemies) {
    e.spawnT = 0;
    e.hitFlash = 0;
  }
}

// Drop leftover shockwaves and particles from the stepping phase so only the
// deliberately composed bursts appear in the frozen frame.
function clearSteppingFx(world) {
  world.shockwaves = [];
  world.particles = [];
}

// Place the ship for the frozen frame and put a short bullet stream in
// flight toward a target point, so the shot reads as active combat.
function composeShip(world, x, y, targetX, targetY) {
  const p = world.player;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.angle = Math.atan2(targetY - y, targetX - x);
  p.muzzle = 0.05;
  p.trail = [];
  const dx = targetX - x;
  const dy = targetY - y;
  const len = Math.hypot(dx, dy) || 1;
  for (let i = 0; i < 6; i++) {
    const d = 52 + i * 42;
    world.bullets.push({
      x: x + (dx / len) * d,
      y: y + (dy / len) * d,
      vx: (dx / len) * 820,
      vy: (dy / len) * 820,
      r: 5,
      life: 0.8,
    });
  }
}

function stagePlay(world) {
  startGame(world);
  world.wave = 4;
  world.waveReached = 4;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 12480;
  world.comboCount = 11;
  world.multiplier = 6;
  world.comboTimer = 2.2;
  world.player.lives = 3;
  world.core.integrity = 76;
  world.player.x = CORE.x - 210;
  world.player.y = CORE.y + 105;

  for (const at of ringPositions(7, 275, 0.35)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x + 250, y: CORE.y - 200 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 300, y: CORE.y - 160 });
  spawnEnemy(world, 'brute', { x: CORE.x + 235, y: CORE.y + 150 });
  spawnEnemy(world, 'mite', { x: CORE.x + 90, y: CORE.y - 245 });
  spawnEnemy(world, 'mite', { x: CORE.x - 120, y: CORE.y - 230 });
  scatterEmbers(world, [
    { x: CORE.x - 130, y: CORE.y + 70 },
    { x: CORE.x - 95, y: CORE.y + 105 },
    { x: CORE.x + 140, y: CORE.y - 90 },
    { x: CORE.x + 70, y: CORE.y + 185 },
  ]);

  stepScene(world, 38);

  // Compose the frozen cover frame: ship low-left firing a dense stream into
  // the cracked brute, a guard-ring kill bursting above the core, hostiles
  // filling every side, and a spawn portal at the right edge.
  world.popups = [];
  world.bullets = [];
  clearSteppingFx(world);
  const brute = world.enemies.find((e) => e.type === 'brute') ?? spawnEnemy(world, 'brute', { x: CORE.x + 235, y: CORE.y + 150 });
  brute.hp = 3;
  spawnEnemy(world, 'mite', { x: CORE.x + 330, y: CORE.y - 60 });
  spawnEnemy(world, 'mite', { x: CORE.x - 60, y: CORE.y + 228 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 330, y: CORE.y + 130 });
  const portal = spawnEnemy(world, 'darter', { x: CORE.x + 450, y: CORE.y + 35 });
  portal.spawnT = 0.3;
  composeShip(world, CORE.x - 225, CORE.y + 90, brute.x, brute.y);
  addBurst(world, CORE.x + 95, CORE.y - 130, '#ff3860');
  addBurst(world, CORE.x - 280, CORE.y - 120, '#b26bff');
  scatterEmbers(world, [
    { x: CORE.x - 155, y: CORE.y + 140 },
    { x: CORE.x - 115, y: CORE.y + 115 },
    { x: CORE.x + 130, y: CORE.y + 205 },
    { x: CORE.x + 40, y: CORE.y - 170 },
  ]);
  settleEnemies(world);
  portal.spawnT = 0.3;
  world.score = 12480;
  world.multiplier = 6;
  world.maxMultiplier = 6;
  world.comboCount = 11;
  world.comboTimer = 2.2;
  world.player.lives = 3;
  world.core.integrity = 76;
  world.popups.push({ x: CORE.x + 110, y: CORE.y - 175, text: '+540', color: '#ffe9a8', size: 26, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x + 110, y: CORE.y - 140, text: 'CORE GUARD!', color: '#39e6d4', size: 18, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x - 285, y: CORE.y - 165, text: '+540', color: '#ffe9a8', size: 22, life: 0.75, maxLife: 0.9 });
  world.popups.push({ x: brute.x, y: brute.y - 52, text: '+300', color: '#ffe9a8', size: 20, life: 0.8, maxLife: 0.9 });
}

function stageWave(world) {
  startGame(world);
  world.wave = 7;
  world.waveReached = 7;
  world.wavePhase = 'fighting';
  world.spawnQueue = ['mite', 'darter', 'weaver', 'mite', 'brute'];
  world.score = 28940;
  world.comboCount = 9;
  world.multiplier = 5;
  world.comboTimer = 1.9;
  world.player.lives = 2;
  world.core.integrity = 41;
  world.player.x = CORE.x + 230;
  world.player.y = CORE.y + 145;

  for (const at of ringPositions(8, 300, 0.12)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x - 275, y: CORE.y - 185 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 330, y: CORE.y - 70 });
  spawnEnemy(world, 'brute', { x: CORE.x - 235, y: CORE.y + 175 });
  spawnEnemy(world, 'brute', { x: CORE.x + 185, y: CORE.y - 230 });
  const darter = spawnEnemy(world, 'darter', { x: CORE.x - 350, y: CORE.y + 40 });
  darter.mode = 'telegraph';
  darter.modeTimer = 0.4;
  darter.aimX = world.player.x;
  darter.aimY = world.player.y;
  spawnEnemy(world, 'darter', { x: CORE.x + 320, y: CORE.y + 205 });
  spawnEnemy(world, 'mite', { x: CORE.x - 90, y: CORE.y + 240 });
  scatterEmbers(world, [
    { x: CORE.x + 95, y: CORE.y + 115 },
    { x: CORE.x - 150, y: CORE.y - 55 },
    { x: CORE.x + 45, y: CORE.y - 160 },
    { x: CORE.x - 60, y: CORE.y + 190 },
  ]);

  stepScene(world, 36);

  // Compose the frozen frame: the WAVE 7 banner band over a packed arena,
  // ship right of the core firing up into a brute, a darter telegraph locked
  // onto the ship, and the core down to 41%.
  world.popups = [];
  world.bullets = [];
  clearSteppingFx(world);
  const brute = world.enemies.find((e) => e.type === 'brute' && e.y < CORE.y) ?? spawnEnemy(world, 'brute', { x: CORE.x + 185, y: CORE.y - 230 });
  brute.hp = 5;
  composeShip(world, CORE.x + 250, CORE.y + 120, brute.x, brute.y);
  addBurst(world, CORE.x - 215, CORE.y + 35, '#b26bff');
  addBurst(world, CORE.x + 60, CORE.y + 150, '#ff3860');
  settleEnemies(world);
  world.wavePhase = 'banner';
  world.bannerTimer = 1.35;
  world.score = 28940;
  world.multiplier = 5;
  world.maxMultiplier = 6;
  world.comboCount = 9;
  world.comboTimer = 1.9;
  world.player.lives = 2;
  world.core.integrity = 41;
  const telegraph = world.enemies.find((e) => e.type === 'darter')
    ?? spawnEnemy(world, 'darter', { x: CORE.x - 350, y: CORE.y + 30 });
  telegraph.mode = 'telegraph';
  telegraph.modeTimer = 0.4;
  telegraph.aimX = world.player.x;
  telegraph.aimY = world.player.y;
  world.popups.push({ x: CORE.x - 215, y: CORE.y - 8, text: '+450', color: '#ffe9a8', size: 24, life: 0.8, maxLife: 0.9 });
  world.popups.push({ x: CORE.x + 75, y: CORE.y + 195, text: '+250', color: '#ffe9a8', size: 21, life: 0.75, maxLife: 0.9 });
}

function stageEmber(world) {
  startGame(world);
  world.wave = 5;
  world.waveReached = 5;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 19760;
  world.comboCount = 15;
  world.multiplier = 8;
  world.comboTimer = 2.4;
  world.player.lives = 3;
  world.core.integrity = 63;
  world.player.x = CORE.x - 150;
  world.player.y = CORE.y + 130;

  for (const at of ringPositions(6, 290, 0.7)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x + 290, y: CORE.y - 150 });
  spawnEnemy(world, 'brute', { x: CORE.x + 210, y: CORE.y + 185 });
  spawnEnemy(world, 'darter', { x: CORE.x - 320, y: CORE.y - 120 });

  stepScene(world, 34);

  // Compose the frozen frame: a brute has just shattered at ×8, its embers
  // stream into the ship, and the repair beam mends the core.
  world.popups = [];
  world.bullets = [];
  world.embers = [];
  clearSteppingFx(world);
  composeShip(world, CORE.x - 165, CORE.y + 120, CORE.x + 215, CORE.y + 180);
  addBurst(world, CORE.x + 215, CORE.y + 180, '#e63b2e');
  addBurst(world, CORE.x + 215, CORE.y + 180, '#ffd76a');
  const stream = [
    { x: CORE.x + 150, y: CORE.y + 165 },
    { x: CORE.x + 85, y: CORE.y + 150 },
    { x: CORE.x + 15, y: CORE.y + 140 },
    { x: CORE.x - 55, y: CORE.y + 132 },
    { x: CORE.x - 115, y: CORE.y + 126 },
    { x: CORE.x + 250, y: CORE.y + 120 },
    { x: CORE.x + 185, y: CORE.y + 225 },
    { x: CORE.x - 210, y: CORE.y + 60 },
  ];
  scatterEmbers(world, stream);
  settleEnemies(world);
  world.repairBeam = 0.55;
  world.score = 19760;
  world.multiplier = 8;
  world.maxMultiplier = 8;
  world.comboCount = 15;
  world.comboTimer = 2.4;
  world.player.lives = 3;
  world.core.integrity = 63;
  world.popups.push({ x: CORE.x + 215, y: CORE.y + 115, text: '+2,400', color: '#ffe9a8', size: 30, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x - 165, y: CORE.y + 65, text: 'COMBO ×8!', color: '#ffe27a', size: 26, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x, y: CORE.y - 78, text: '+1 CORE', color: '#39e6d4', size: 22, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x - 60, y: CORE.y + 100, text: '+120', color: '#ffc44d', size: 18, life: 0.75, maxLife: 0.9 });
}

function stageTitle(world) {
  world.state = 'title';
  world.best = Math.max(world.best, 18450);
  stepScene(world, 30);
  world.state = 'title';
  // Park the ship left of the core, clear of the controls text, and pick a
  // moment where the blinking start prompt is on.
  world.player.x = CORE.x - 245;
  world.player.y = CORE.y + 25;
  world.player.angle = -0.35;
  world.player.trail = [];
  world.time = 0.9;
}

function stageOver(world) {
  startGame(world);
  world.wave = 11;
  world.waveReached = 11;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 63480;
  world.player.x = CORE.x - 180;
  world.player.y = CORE.y + 130;
  // Survivors ring the panel so the battlefield still reads behind it.
  spawnEnemy(world, 'mite', { x: CORE.x - 470, y: CORE.y - 230 });
  spawnEnemy(world, 'mite', { x: CORE.x + 460, y: CORE.y - 210 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 490, y: CORE.y + 60 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 485, y: CORE.y + 90 });
  spawnEnemy(world, 'brute', { x: CORE.x - 430, y: CORE.y + 240 });
  spawnEnemy(world, 'brute', { x: CORE.x + 440, y: CORE.y + 250 });
  spawnEnemy(world, 'darter', { x: CORE.x - 200, y: CORE.y - 285 });
  spawnEnemy(world, 'mite', { x: CORE.x + 210, y: CORE.y - 280 });
  stepScene(world, 30);
  clearSteppingFx(world);
  world.state = 'over';
  world.finalScore = 63480;
  world.score = 63480;
  world.waveReached = 11;
  world.best = 63480;
  world.kills = 148;
  world.maxMultiplier = 8;
  world.core.integrity = 0;
  world.player.lives = 0;
  world.popups = [];
  world.bullets = [];
  settleEnemies(world);
  addBurst(world, CORE.x - 400, CORE.y - 190, '#ff3860');
  addBurst(world, CORE.x + 410, CORE.y + 200, '#e63b2e');
  scatterEmbers(world, [
    { x: CORE.x - 460, y: CORE.y - 120 },
    { x: CORE.x + 470, y: CORE.y - 60 },
    { x: CORE.x - 300, y: CORE.y + 270 },
    { x: CORE.x + 320, y: CORE.y + 275 },
  ]);
  world.time = 0.9; // blink phase where the play-again prompt is visible
}

export function stageShot(world, shot) {
  if (shot === 'play') stagePlay(world);
  else if (shot === 'wave') stageWave(world);
  else if (shot === 'ember') stageEmber(world);
  else if (shot === 'over') stageOver(world);
  else stageTitle(world);
  world.shake = 0;
  window.__shotReady = true;
}
