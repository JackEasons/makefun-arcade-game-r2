// Screenshot staging for EMBERCORE. When the page is opened with ?shot=play
// (or wave / title / over), main.js hands the world here instead of running
// the live loop: we build a deterministic mid-action scene, step the fixed
// simulation with scripted input so bullets and particles are in flight,
// then freeze on the final frame and flag window.__shotReady.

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
  for (let i = 0; i < 14; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(60, 220);
    const life = world.rng.range(0.3, 0.65);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life,
      maxLife: 0.7,
      size: world.rng.range(1.8, 3.4),
      color,
      drag: 3.2,
    });
  }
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
  for (let i = 0; i < 4; i++) {
    const d = 60 + i * 52;
    world.bullets.push({
      x: x + (dx / len) * d,
      y: y + (dy / len) * d,
      vx: (dx / len) * 760,
      vy: (dy / len) * 760,
      r: 4,
      life: 0.8,
    });
  }
}

function stagePlay(world) {
  startGame(world);
  world.wave = 3;
  world.waveReached = 3;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 8450;
  world.comboCount = 14;
  world.multiplier = 8;
  world.comboTimer = 2.3;
  world.player.lives = 3;
  world.core.integrity = 82;
  world.player.x = CORE.x - 190;
  world.player.y = CORE.y + 110;

  const mites = ringPositions(6, 330, 0.4);
  for (const at of mites) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x + 300, y: CORE.y - 190 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 330, y: CORE.y - 150 });
  spawnEnemy(world, 'brute', { x: CORE.x + 260, y: CORE.y + 170 });
  spawnEnemy(world, 'mite', { x: CORE.x + 120, y: CORE.y - 260 });
  scatterEmbers(world, [
    { x: CORE.x - 120, y: CORE.y + 60 },
    { x: CORE.x - 90, y: CORE.y + 95 },
    { x: CORE.x + 150, y: CORE.y - 80 },
    { x: CORE.x + 60, y: CORE.y + 190 },
  ]);

  stepScene(world, 55);

  // Compose the frozen frame: ship low-left of the core firing across at the
  // brute, a full ring of hostiles, spread-out score popups, embers and a
  // fresh explosion burst for mid-action energy.
  world.popups = [];
  world.bullets = [];
  spawnEnemy(world, 'mite', { x: CORE.x + 335, y: CORE.y - 30 });
  spawnEnemy(world, 'mite', { x: CORE.x - 30, y: CORE.y + 275 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 315, y: CORE.y + 150 });
  composeShip(world, CORE.x - 215, CORE.y + 95, CORE.x + 250, CORE.y + 165);
  addBurst(world, CORE.x + 150, CORE.y - 105, '#ff4d6d');
  scatterEmbers(world, [
    { x: CORE.x - 140, y: CORE.y + 150 },
    { x: CORE.x - 105, y: CORE.y + 120 },
    { x: CORE.x + 120, y: CORE.y + 210 },
  ]);
  world.score = Math.max(world.score, 8450);
  world.multiplier = 8;
  world.comboCount = 14;
  world.comboTimer = 2.2;
  world.player.lives = 3;
  world.core.integrity = 82;
  world.popups.push({ x: CORE.x + 165, y: CORE.y - 140, text: '+720', color: '#ffe9a8', size: 24, life: 0.85, maxLife: 0.9 });
  world.popups.push({ x: CORE.x - 250, y: CORE.y - 60, text: '+400', color: '#ffe9a8', size: 20, life: 0.75, maxLife: 0.9 });
  world.popups.push({ x: CORE.x + 60, y: CORE.y + 240, text: '+120', color: '#ffc44d', size: 17, life: 0.8, maxLife: 0.9 });
}

function stageWave(world) {
  startGame(world);
  world.wave = 6;
  world.waveReached = 6;
  world.wavePhase = 'fighting';
  world.spawnQueue = ['mite', 'darter', 'weaver', 'mite'];
  world.score = 24750;
  world.comboCount = 5;
  world.multiplier = 3;
  world.comboTimer = 1.7;
  world.player.lives = 2;
  world.core.integrity = 64;
  world.player.x = CORE.x + 210;
  world.player.y = CORE.y + 150;

  const mites = ringPositions(7, 350, 0.15);
  for (const at of mites) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x - 290, y: CORE.y - 200 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 340, y: CORE.y - 90 });
  spawnEnemy(world, 'brute', { x: CORE.x - 250, y: CORE.y + 180 });
  spawnEnemy(world, 'brute', { x: CORE.x + 190, y: CORE.y - 240 });
  const darter = spawnEnemy(world, 'darter', { x: CORE.x - 360, y: CORE.y + 30 });
  darter.mode = 'telegraph';
  darter.modeTimer = 0.4;
  darter.aimX = world.player.x;
  darter.aimY = world.player.y;
  spawnEnemy(world, 'darter', { x: CORE.x + 330, y: CORE.y + 210 });
  scatterEmbers(world, [
    { x: CORE.x + 90, y: CORE.y + 120 },
    { x: CORE.x - 160, y: CORE.y - 60 },
    { x: CORE.x + 40, y: CORE.y - 170 },
  ]);

  stepScene(world, 50);

  // Compose the frozen frame: ship right of the core firing up at a brute,
  // the darter telegraph aimed at the ship, popups spread apart.
  world.popups = [];
  world.bullets = [];
  composeShip(world, CORE.x + 245, CORE.y + 125, CORE.x + 195, CORE.y - 235);
  addBurst(world, CORE.x - 200, CORE.y - 90, '#c86bff');
  world.score = Math.max(world.score, 24750);
  world.multiplier = 3;
  world.comboCount = 5;
  world.comboTimer = 1.6;
  world.player.lives = 2;
  world.core.integrity = 64;
  const telegraph = world.enemies.find((e) => e.type === 'darter' && e.mode === 'telegraph')
    ?? spawnEnemy(world, 'darter', { x: CORE.x - 350, y: CORE.y + 20 });
  telegraph.mode = 'telegraph';
  telegraph.modeTimer = 0.4;
  telegraph.aimX = world.player.x;
  telegraph.aimY = world.player.y;
  world.popups.push({ x: CORE.x - 195, y: CORE.y - 165, text: '+900', color: '#ffe9a8', size: 24, life: 0.8, maxLife: 0.9 });
  world.popups.push({ x: CORE.x + 330, y: CORE.y + 40, text: '+270', color: '#ffe9a8', size: 19, life: 0.75, maxLife: 0.9 });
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
  world.wave = 10;
  world.waveReached = 10;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 51240;
  world.player.x = CORE.x - 180;
  world.player.y = CORE.y + 130;
  spawnEnemy(world, 'mite', { x: CORE.x + 280, y: CORE.y - 150 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 300, y: CORE.y - 120 });
  spawnEnemy(world, 'brute', { x: CORE.x + 240, y: CORE.y + 190 });
  stepScene(world, 40);
  world.state = 'over';
  world.finalScore = 51240;
  world.score = 51240;
  world.waveReached = 10;
  world.best = 51240;
  world.core.integrity = 0;
  world.player.lives = 0;
  world.popups = [];
  world.bullets = [];
  world.time = 0.9; // blink phase where the play-again prompt is visible
}

export function stageShot(world, shot) {
  if (shot === 'play') stagePlay(world);
  else if (shot === 'wave') stageWave(world);
  else if (shot === 'over') stageOver(world);
  else stageTitle(world);
  world.shake = 0;
  window.__shotReady = true;
}
