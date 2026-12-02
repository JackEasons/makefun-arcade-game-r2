// Screenshot staging for EMBERCORE. When the page is opened with
// ?shot=cover (or wave / boss / over / title), main.js hands the world here
// instead of running the live loop: we build a deterministic mid-action
// scene through the game's own spawn and update functions, step the fixed
// simulation with scripted input so bullets and particles are in flight,
// then compose the frozen frame and flag window.__shotReady.
//
// Round-3 staging rules, learned from the round-2 score drop: every frame
// is packed edge to edge with oversized silhouettes, the hero ship is large
// and firing, each shot shows a different game state (peak swarm, splitter
// and darter escalation, the Warden boss duel, game over), and no banner
// band ever hides the action.

import { CORE, VIEW_H, VIEW_W } from './config.js';
import { dropPowerup } from './powerups.js';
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
  world.wardenSummons = 0;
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
      r: 9,
      life: 8,
      phase: world.rng.range(0, Math.PI * 2),
    });
  }
}

// A frozen explosion: additive sparks, rotating debris shards and a double
// shockwave, so the still frame keeps its mid-action energy.
function addBurst(world, x, y, color) {
  for (let i = 0; i < 30; i++) {
    const a = world.rng.angle();
    const v = world.rng.range(60, 320);
    const life = world.rng.range(0.35, 0.75);
    world.particles.push({
      x: x + Math.cos(a) * world.rng.range(0, 34),
      y: y + Math.sin(a) * world.rng.range(0, 34),
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life,
      maxLife: 0.8,
      size: world.rng.range(2.8, 5.6),
      color,
      drag: 3.2,
    });
  }
  for (let i = 0; i < 7; i++) {
    const a = world.rng.angle();
    const life = world.rng.range(0.45, 0.85);
    world.shards.push({
      x: x + Math.cos(a) * world.rng.range(6, 30),
      y: y + Math.sin(a) * world.rng.range(6, 30),
      vx: Math.cos(a) * world.rng.range(50, 170),
      vy: Math.sin(a) * world.rng.range(50, 170),
      rot: world.rng.angle(),
      spin: world.rng.range(-8, 8),
      size: world.rng.range(6, 12),
      life,
      maxLife: life,
      color,
    });
  }
  world.shockwaves.push({ x, y, r: 36, alpha: 0.85, color, grow: 280 });
  world.shockwaves.push({ x, y, r: 18, alpha: 0.6, color: '#ffffff', grow: 210 });
}

function settleEnemies(world) {
  for (const e of world.enemies) {
    e.spawnT = 0;
    e.hitFlash = 0;
  }
}

function clearSteppingFx(world) {
  world.shockwaves = [];
  world.particles = [];
  world.shards = [];
  world.popups = [];
  world.bullets = [];
  world.enemyBullets = [];
}

// Place the ship for the frozen frame and put bullet streams in flight
// toward a target: one stream, or three fanned streams while SPREAD runs.
function composeShip(world, x, y, targetX, targetY, spread = false) {
  const p = world.player;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.angle = Math.atan2(targetY - y, targetX - x);
  p.muzzle = 0.05;
  p.trail = [
    { x: x - Math.cos(p.angle) * 30, y: y - Math.sin(p.angle) * 30, life: 0.22 },
    { x: x - Math.cos(p.angle) * 52, y: y - Math.sin(p.angle) * 52, life: 0.12 },
  ];
  const streams = spread ? [-0.13, 0, 0.13] : [0];
  for (const offset of streams) {
    const a = p.angle + offset;
    for (let i = 0; i < 7; i++) {
      const d = 56 + i * 44;
      world.bullets.push({
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        vx: Math.cos(a) * 880,
        vy: Math.sin(a) * 880,
        r: 6,
        life: 0.8,
      });
    }
  }
}

function popup(world, x, y, text, color, size) {
  world.popups.push({ x, y, text, color, size, life: 0.85, maxLife: 0.95 });
}

function stageCover(world) {
  startGame(world);
  world.wave = 8;
  world.waveReached = 8;
  world.wavePhase = 'fighting';
  world.spawnQueue = ['mite', 'weaver', 'brute'];
  world.score = 41280;
  world.comboCount = 15;
  world.multiplier = 8;
  world.comboTimer = 2.3;
  world.player.lives = 3;
  world.core.integrity = 58;
  world.player.x = CORE.x - 260;
  world.player.y = CORE.y + 125;

  for (const at of ringPositions(10, 330, 0.3)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x + 265, y: CORE.y - 215 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 315, y: CORE.y - 175 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 390, y: CORE.y + 40 });
  spawnEnemy(world, 'brute', { x: CORE.x + 255, y: CORE.y + 155 });
  spawnEnemy(world, 'brute', { x: CORE.x - 365, y: CORE.y - 205 });
  spawnEnemy(world, 'splitter', { x: CORE.x - 370, y: CORE.y + 150 });
  spawnEnemy(world, 'darter', { x: CORE.x + 120, y: CORE.y - 265 });
  spawnEnemy(world, 'mite', { x: CORE.x + 105, y: CORE.y - 150 });
  spawnEnemy(world, 'mite', { x: CORE.x - 130, y: CORE.y - 140 });
  scatterEmbers(world, [
    { x: CORE.x - 150, y: CORE.y + 80 },
    { x: CORE.x - 110, y: CORE.y + 115 },
    { x: CORE.x + 150, y: CORE.y - 100 },
    { x: CORE.x + 80, y: CORE.y + 195 },
  ]);

  stepScene(world, 36);

  // Frozen cover: the lantern-ship big at lower-left, shield bubble up,
  // triple SPREAD streams chewing a cracked brute, a guard-ring kill
  // bursting above the core, every enemy kind on screen, power-up orbs
  // waiting at the edges.
  clearSteppingFx(world);
  const brute = world.enemies.find((e) => e.type === 'brute' && e.x > CORE.x) ?? spawnEnemy(world, 'brute', { x: CORE.x + 255, y: CORE.y + 155 });
  brute.hp = 3;
  spawnEnemy(world, 'mite', { x: CORE.x + 345, y: CORE.y - 80 });
  spawnEnemy(world, 'mite', { x: CORE.x - 70, y: CORE.y + 240 });
  spawnEnemy(world, 'splitter', { x: CORE.x + 430, y: CORE.y - 190 });
  const portal = spawnEnemy(world, 'darter', { x: CORE.x + 465, y: CORE.y + 30 });
  world.player.spreadT = 9;
  world.player.shieldT = 20;
  composeShip(world, CORE.x - 255, CORE.y + 115, brute.x, brute.y, true);
  addBurst(world, CORE.x + 100, CORE.y - 145, '#ff3860');
  addBurst(world, CORE.x - 295, CORE.y - 130, '#b26bff');
  addBurst(world, brute.x - 30, brute.y - 40, '#e63b2e');
  dropPowerup(world, CORE.x - 460, CORE.y - 55, 'rapid');
  dropPowerup(world, CORE.x + 470, CORE.y + 150, 'shield');
  scatterEmbers(world, [
    { x: CORE.x - 165, y: CORE.y + 150 },
    { x: CORE.x - 120, y: CORE.y + 125 },
    { x: CORE.x + 140, y: CORE.y + 215 },
    { x: CORE.x + 45, y: CORE.y - 180 },
    { x: CORE.x - 220, y: CORE.y + 60 },
  ]);
  settleEnemies(world);
  portal.spawnT = 0.3;
  world.score = 41280;
  world.multiplier = 8;
  world.maxMultiplier = 8;
  world.comboCount = 15;
  world.comboTimer = 2.3;
  world.player.lives = 3;
  world.core.integrity = 58;
  popup(world, CORE.x + 125, CORE.y - 150, '+720', '#ffe9a8', 30);
  popup(world, CORE.x + 125, CORE.y - 116, 'CORE GUARD!', '#39e6d4', 20);
  popup(world, brute.x, brute.y - 66, '+2,400', '#ffe9a8', 32);
  popup(world, CORE.x - 255, CORE.y + 55, 'COMBO ×8!', '#ffe27a', 28);
  popup(world, CORE.x - 295, CORE.y - 175, '+540', '#ffe9a8', 24);
}

function stageWave(world) {
  startGame(world);
  world.wave = 6;
  world.waveReached = 6;
  world.wavePhase = 'fighting';
  world.spawnQueue = ['mite', 'darter', 'splitter', 'brute'];
  world.score = 26750;
  world.comboCount = 11;
  world.multiplier = 6;
  world.comboTimer = 2.0;
  world.player.lives = 2;
  world.core.integrity = 71;
  world.player.x = CORE.x + 275;
  world.player.y = CORE.y + 155;

  for (const at of ringPositions(9, 320, 0.15)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x - 285, y: CORE.y - 195 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 340, y: CORE.y - 80 });
  spawnEnemy(world, 'brute', { x: CORE.x - 335, y: CORE.y + 155 });
  spawnEnemy(world, 'brute', { x: CORE.x + 365, y: CORE.y - 150 });
  spawnEnemy(world, 'splitter', { x: CORE.x - 150, y: CORE.y + 200 });
  const darterA = spawnEnemy(world, 'darter', { x: CORE.x - 435, y: CORE.y - 85 });
  darterA.mode = 'telegraph';
  darterA.modeTimer = 0.4;
  darterA.aimX = world.player.x;
  darterA.aimY = world.player.y;
  const darterB = spawnEnemy(world, 'darter', { x: CORE.x + 270, y: CORE.y - 258 });
  darterB.mode = 'telegraph';
  darterB.modeTimer = 0.4;
  darterB.aimX = CORE.x;
  darterB.aimY = CORE.y;
  scatterEmbers(world, [
    { x: CORE.x + 100, y: CORE.y + 120 },
    { x: CORE.x - 155, y: CORE.y - 60 },
    { x: CORE.x + 50, y: CORE.y - 170 },
    { x: CORE.x - 65, y: CORE.y + 200 },
  ]);

  stepScene(world, 34);

  // Frozen escalation: a splitter bursting into three mites at lower-left,
  // two darter telegraphs locking the ship and the core, RAPID fire chewing
  // the upper brute, no banner hiding the arena.
  clearSteppingFx(world);
  const brute = world.enemies.find((e) => e.type === 'brute' && e.y < CORE.y) ?? spawnEnemy(world, 'brute', { x: CORE.x + 365, y: CORE.y - 150 });
  brute.hp = 5;
  world.player.rapidT = 8;
  composeShip(world, CORE.x + 265, CORE.y + 140, brute.x, brute.y, false);
  // Splitter burst: three newborn mites around the green flash.
  const splitAt = { x: CORE.x - 150, y: CORE.y + 200 };
  addBurst(world, splitAt.x, splitAt.y, '#a6e22e');
  for (const [ox, oy] of [[-58, -30], [52, -42], [4, 58]]) {
    const child = spawnEnemy(world, 'mite', { x: splitAt.x + ox, y: splitAt.y + oy });
    child.spawnT = 0.1;
  }
  addBurst(world, CORE.x - 220, CORE.y + 30, '#b26bff');
  addBurst(world, brute.x - 20, brute.y + 30, '#e63b2e');
  dropPowerup(world, CORE.x - 400, CORE.y - 150, 'spread');
  scatterEmbers(world, [
    { x: CORE.x + 120, y: CORE.y + 205 },
    { x: CORE.x - 60, y: CORE.y + 250 },
    { x: CORE.x + 310, y: CORE.y - 160 },
  ]);
  settleEnemies(world);
  for (const child of world.enemies) {
    if (Math.hypot(child.x - splitAt.x, child.y - splitAt.y) < 80 && child.type === 'mite') child.spawnT = 0.1;
  }
  const telegraphs = world.enemies.filter((e) => e.type === 'darter');
  if (telegraphs.length === 0) {
    const d = spawnEnemy(world, 'darter', { x: CORE.x - 365, y: CORE.y + 30 });
    d.mode = 'telegraph';
    d.modeTimer = 0.4;
    d.aimX = world.player.x;
    d.aimY = world.player.y;
  } else {
    for (const d of telegraphs) {
      d.mode = 'telegraph';
      d.modeTimer = 0.4;
    }
    telegraphs[0].aimX = world.player.x;
    telegraphs[0].aimY = world.player.y;
    if (telegraphs[1]) {
      telegraphs[1].aimX = CORE.x;
      telegraphs[1].aimY = CORE.y;
    }
  }
  world.wavePhase = 'fighting';
  world.score = 26750;
  world.multiplier = 6;
  world.maxMultiplier = 6;
  world.comboCount = 11;
  world.comboTimer = 2.0;
  world.player.lives = 2;
  world.core.integrity = 71;
  popup(world, splitAt.x, splitAt.y - 62, 'SPLIT!', '#a6e22e', 26);
  popup(world, splitAt.x, splitAt.y - 96, '+960', '#ffe9a8', 26);
  popup(world, CORE.x - 220, CORE.y - 12, '+540', '#ffe9a8', 26);
  popup(world, brute.x, brute.y + 68, '+300', '#ffe9a8', 24);
}

function stageBoss(world) {
  startGame(world);
  world.wave = 10;
  world.waveReached = 10;
  world.wavePhase = 'fighting';
  world.spawnQueue = ['mite', 'weaver', 'mite'];
  world.score = 88400;
  world.comboCount = 13;
  world.multiplier = 7;
  world.comboTimer = 2.1;
  world.player.lives = 2;
  world.core.integrity = 44;
  world.player.x = CORE.x - 300;
  world.player.y = CORE.y + 175;

  const warden = spawnEnemy(world, 'warden');
  warden.x = CORE.x + 360;
  warden.y = CORE.y - 110;
  warden.orbitAngle = Math.atan2(warden.y - CORE.y, warden.x - CORE.x);
  for (const at of ringPositions(6, 300, 0.5)) spawnEnemy(world, 'mite', at);
  spawnEnemy(world, 'weaver', { x: CORE.x - 435, y: CORE.y - 35 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 120, y: CORE.y + 240 });
  spawnEnemy(world, 'brute', { x: CORE.x - 405, y: CORE.y - 115 });
  spawnEnemy(world, 'darter', { x: CORE.x + 450, y: CORE.y + 120 });
  scatterEmbers(world, [
    { x: CORE.x - 140, y: CORE.y + 90 },
    { x: CORE.x + 90, y: CORE.y - 150 },
    { x: CORE.x - 60, y: CORE.y + 210 },
  ]);

  stepScene(world, 30);

  // Frozen boss duel: the Warden huge at upper-right inside its own radial
  // bullet ring, an aimed fan crossing toward the shielded ship, SPREAD
  // streams answering, the Warden HP bar carrying the stakes.
  clearSteppingFx(world);
  const boss = world.enemies.find((e) => e.type === 'warden') ?? spawnEnemy(world, 'warden');
  boss.x = CORE.x + 360;
  boss.y = CORE.y - 110;
  boss.orbitAngle = Math.atan2(boss.y - CORE.y, boss.x - CORE.x);
  boss.hp = Math.round(boss.maxHp * 0.62);
  boss.enraged = false;
  world.player.spreadT = 10;
  world.player.shieldT = 18;
  composeShip(world, CORE.x - 320, CORE.y + 230, boss.x, boss.y, true);
  // Extend the streams so they visibly reach the Warden across the arena.
  for (const offset of [-0.13, 0, 0.13]) {
    const a = world.player.angle + offset;
    for (let i = 0; i < 6; i++) {
      const d = 400 + i * 46;
      world.bullets.push({
        x: world.player.x + Math.cos(a) * d,
        y: world.player.y + Math.sin(a) * d,
        vx: Math.cos(a) * 880,
        vy: Math.sin(a) * 880,
        r: 6,
        life: 0.8,
      });
    }
  }
  // Radial ring mid-flight plus an aimed fan at the ship.
  for (let i = 0; i < 12; i++) {
    const a = 0.4 + (i * Math.PI * 2) / 12;
    world.enemyBullets.push({
      x: boss.x + Math.cos(a) * 150,
      y: boss.y + Math.sin(a) * 150,
      vx: Math.cos(a) * 250,
      vy: Math.sin(a) * 250,
      r: 8,
      life: 3.5,
    });
  }
  const aim = Math.atan2(world.player.y - boss.y, world.player.x - boss.x);
  for (const [offset, dist] of [[-0.16, 300], [0, 360], [0.16, 300], [0, 470]]) {
    world.enemyBullets.push({
      x: boss.x + Math.cos(aim + offset) * dist,
      y: boss.y + Math.sin(aim + offset) * dist,
      vx: Math.cos(aim + offset) * 288,
      vy: Math.sin(aim + offset) * 288,
      r: 8,
      life: 3.5,
    });
  }
  addBurst(world, boss.x - 95, boss.y + 60, '#ff8c1a');
  addBurst(world, CORE.x - 155, CORE.y - 55, '#ff3860');
  dropPowerup(world, CORE.x - 475, CORE.y + 95, 'rapid');
  scatterEmbers(world, [
    { x: CORE.x - 180, y: CORE.y + 210 },
    { x: CORE.x + 40, y: CORE.y + 130 },
    { x: CORE.x - 90, y: CORE.y - 190 },
    { x: CORE.x + 210, y: CORE.y + 230 },
  ]);
  settleEnemies(world);
  boss.spawnT = 0;
  world.score = 88400;
  world.multiplier = 7;
  world.maxMultiplier = 8;
  world.comboCount = 13;
  world.comboTimer = 2.1;
  world.player.lives = 2;
  world.core.integrity = 44;
  popup(world, boss.x - 60, boss.y + 105, '+900', '#ffe9a8', 28);
  popup(world, CORE.x - 155, CORE.y - 100, '+630', '#ffe9a8', 26);
  popup(world, CORE.x - 155, CORE.y - 68, 'CORE GUARD!', '#39e6d4', 19);
  popup(world, world.player.x, world.player.y - 58, 'SHIELD UP', '#7dff6a', 20);
}

function stageTitle(world) {
  world.state = 'title';
  world.best = Math.max(world.best, 18450);
  stepScene(world, 30);
  world.state = 'title';
  world.player.x = CORE.x - 250;
  world.player.y = CORE.y + 25;
  world.player.angle = -0.35;
  world.player.trail = [];
  world.time = 0.9;
}

function stageOver(world) {
  startGame(world);
  world.wave = 12;
  world.waveReached = 12;
  world.wavePhase = 'fighting';
  world.spawnQueue = [];
  world.score = 96750;
  world.player.x = CORE.x - 180;
  world.player.y = CORE.y + 130;
  spawnEnemy(world, 'mite', { x: CORE.x - 480, y: CORE.y - 235 });
  spawnEnemy(world, 'mite', { x: CORE.x + 470, y: CORE.y - 215 });
  spawnEnemy(world, 'weaver', { x: CORE.x - 500, y: CORE.y + 60 });
  spawnEnemy(world, 'weaver', { x: CORE.x + 495, y: CORE.y + 90 });
  spawnEnemy(world, 'brute', { x: CORE.x - 440, y: CORE.y + 245 });
  spawnEnemy(world, 'brute', { x: CORE.x + 450, y: CORE.y + 255 });
  spawnEnemy(world, 'splitter', { x: CORE.x - 305, y: CORE.y - 255 });
  spawnEnemy(world, 'darter', { x: CORE.x + 220, y: CORE.y - 285 });
  stepScene(world, 30);
  clearSteppingFx(world);
  world.state = 'over';
  world.finalScore = 96750;
  world.score = 96750;
  world.waveReached = 12;
  world.best = 96750;
  world.kills = 186;
  world.wardensFelled = 2;
  world.maxMultiplier = 8;
  world.core.integrity = 0;
  world.player.lives = 0;
  settleEnemies(world);
  addBurst(world, CORE.x - 410, CORE.y - 195, '#ff3860');
  addBurst(world, CORE.x + 420, CORE.y + 205, '#e63b2e');
  scatterEmbers(world, [
    { x: CORE.x - 470, y: CORE.y - 120 },
    { x: CORE.x + 480, y: CORE.y - 60 },
    { x: CORE.x - 310, y: CORE.y + 275 },
    { x: CORE.x + 330, y: CORE.y + 280 },
  ]);
  world.time = 0.9; // blink phase where the play-again prompt is visible
}

export function stageShot(world, shot) {
  if (shot === 'cover' || shot === 'play') stageCover(world);
  else if (shot === 'wave' || shot === 'ember') stageWave(world);
  else if (shot === 'boss') stageBoss(world);
  else if (shot === 'over') stageOver(world);
  else stageTitle(world);
  world.shake = 0;
  window.__shotReady = true;
}
