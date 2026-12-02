// EMBERCORE boot + main loop. Fixed-timestep simulation (60 Hz steps with
// an accumulator) keeps play identical across refresh rates; rendering
// happens once per animation frame. With ?shot=... in the URL the loop is
// replaced by the deterministic staging in shots.js.

import { VIEW_H, VIEW_W } from './config.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { seedFromUrl, shotFromUrl } from './random.js';
import { stageShot } from './shots.js';
import { sound, unlockAudio } from './sound.js';
import { createWorld, startGame, update } from './world.js';

const STEP = 1 / 60;
const MAX_STEPS = 5;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = createWorld(seedFromUrl(7));
const input = createInput(canvas, VIEW_W, VIEW_H);

// Debug handle for automated play-tests: lets a headless driver verify the
// ship moves, fires, takes damage and restarts without pixel-guessing.
window.__EMBERCORE__ = { world, startGame };

function drainEvents() {
  for (const event of world.events) {
    if (event === 'shoot') sound.shoot();
    else if (event === 'hit') sound.hit();
    else if (event === 'explosion') sound.explosion();
    else if (event === 'pickup') sound.pickup();
    else if (event === 'coreHit') sound.coreHit();
    else if (event === 'playerHit') sound.playerHit();
    else if (event === 'waveStart') sound.waveStart();
    else if (event === 'gameOver') sound.gameOver();
    else if (event === 'uiStart') sound.uiStart();
    else if (event === 'powerup') sound.powerup();
    else if (event === 'shieldHit') sound.shieldHit();
    else if (event === 'bossIn') sound.bossIn();
    else if (event === 'bossFire') sound.bossFire();
    else if (event === 'bossDown') sound.bossDown();
    else if (event === 'nova') sound.nova();
    else if (event === 'stingerFire') sound.stingerFire();
  }
  world.events.length = 0;
}

let previousState = world.state;

function handleTransitions() {
  if (input.state.anyGesture) unlockAudio();

  // Entering game over must swallow the click that was held down to fire:
  // without this flush, a mouse player's stale click restarts the game in
  // the same frame the core dies and the final score is never seen.
  if (world.state === 'over' && previousState !== 'over') {
    input.flushPresses();
  }
  previousState = world.state;

  if (world.state === 'title') {
    if (input.consumeClick() || input.consumePress('Space', 'Enter')) {
      startGame(world);
      input.flushPresses();
    }
    return;
  }

  if (world.state === 'over') {
    if (input.consumeClick() || input.consumePress('KeyR', 'Space', 'Enter')) {
      startGame(world);
      input.flushPresses();
    }
    return;
  }

  if (world.state === 'playing') {
    if (input.consumePress('KeyP', 'Escape')) {
      world.state = 'paused';
      input.flushPresses();
    } else if (input.consumePress('KeyR')) {
      startGame(world);
      input.flushPresses();
    }
    return;
  }

  if (world.state === 'paused') {
    if (input.consumePress('KeyP', 'Escape')) {
      world.state = 'playing';
      input.flushPresses();
    } else if (input.consumePress('KeyR')) {
      startGame(world);
      input.flushPresses();
    }
  }
}

const shot = shotFromUrl();
if (shot !== null) {
  stageShot(world, shot);
  draw(ctx, world);
  // Draw once more on the next frame so the screenshot never races paint.
  requestAnimationFrame(() => draw(ctx, world));
} else {
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    handleTransitions();

    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      update(world, input.frame(), STEP);
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === MAX_STEPS) accumulator = 0;

    drainEvents();
    draw(ctx, world);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
