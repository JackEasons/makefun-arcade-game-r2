// The screenshot scenes behind ?shot=title|play|wave|over. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by an autopilot that aims
// at the nearest shape (leading it a little), keeps its distance, guards the core's side and
// gathers embers, so the frame is what a real game looks like and the same seed always gives
// the same frame. The over scene's pilot reacts ever more slowly as the waves rise, the way a
// tired player does, so the run ends the way real runs end.
import { CORE, FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 7;
const PLAY_SECONDS = 26;
const WAVE_SECONDS = 78;
const OVER_LIMIT_SECONDS = 900;

function nearestEnemy(state) {
  const { ship } = state;
  let best = null;
  let bestDist = Infinity;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    // Guard the core first: a shape close to the core outranks one close to the ship.
    const coreDist = Math.hypot(CORE.x - enemy.x, CORE.y - enemy.y);
    const shipDist = Math.hypot(ship.x - enemy.x, ship.y - enemy.y);
    const threat = Math.min(coreDist * 0.85, shipDist);
    if (threat < bestDist) {
      bestDist = threat;
      best = enemy;
    }
  }
  return best;
}

function nearestEmber(state) {
  const { ship } = state;
  let best = null;
  let bestDist = Infinity;
  for (const ember of state.embers) {
    if (!ember.active) continue;
    const dist = Math.hypot(ship.x - ember.x, ship.y - ember.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = ember;
    }
  }
  return best;
}

/** One autopilot decision: thrust toward a guarding orbit, aim led at the target, fire. */
function autopilot(state, skill) {
  const { ship } = state;
  const target = nearestEnemy(state);
  const ember = nearestEmber(state);

  // Aim: lead the target by its velocity over the bolt's flight time.
  let aimX = CORE.x;
  let aimY = CORE.y - 160;
  if (target !== null) {
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
    const flight = dist / 880;
    aimX = target.x + target.vx * flight * skill;
    aimY = target.y + target.vy * flight * skill;
  }

  // Move: hold a guarding ring around the core, biased toward the target's side; keep clear
  // of shapes that are close; detour for a near ember when nothing threatens.
  let wantX = CORE.x;
  let wantY = CORE.y + 170;
  if (target !== null) {
    const angle = Math.atan2(target.y - CORE.y, target.x - CORE.x);
    wantX = CORE.x + Math.cos(angle) * 175;
    wantY = CORE.y + Math.sin(angle) * 175;
  } else if (ember !== null) {
    wantX = ember.x;
    wantY = ember.y;
  }
  let moveX = wantX - ship.x;
  let moveY = wantY - ship.y;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    const dx = ship.x - enemy.x;
    const dy = ship.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const danger = 95 + enemy.radius;
    if (dist < danger && dist > 0.01) {
      const push = ((danger - dist) / danger) * 260 * skill;
      moveX += (dx / dist) * push;
      moveY += (dy / dist) * push;
    }
  }
  moveX = Math.max(-1, Math.min(1, moveX / 60));
  moveY = Math.max(-1, Math.min(1, moveY / 60));

  return { moveX, moveY, aimX, aimY, firing: target !== null };
}

/**
 * Set `world` to the named scene (title, play, wave or over; any other name is title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'over') {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) {
      world.step(STEP, { moveX: 0, moveY: 0, aimX: CORE.x, aimY: CORE.y - 100, firing: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }

  const limit = name === 'over' ? OVER_LIMIT_SECONDS : name === 'wave' ? WAVE_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    // The over pilot's reactions dull as the waves climb; the others fly at full skill.
    const skill = name === 'over' ? Math.max(0.25, 1 - world.state.wave * 0.07) : 1;
    const events = world.step(STEP, autopilot(world.state, skill), false);
    if (events & EVENT_OVER) break;
  }

  // The action scenes keep playing until the frame is busy — shapes converged on the core,
  // bolts in the air, the ship clear of the crystal, mid-wave — so the still shows the
  // fight at its height, not the lull after it.
  if (name !== 'over' && !world.state.over) {
    const wantNear = name === 'wave' ? 8 : 6;
    for (let index = 0; index < 40 / STEP; index += 1) {
      const state = world.state;
      let near = 0;
      let bolts = 0;
      let heavy = 0;
      for (const enemy of state.enemies) {
        if (!enemy.active) continue;
        if (Math.hypot(CORE.x - enemy.x, CORE.y - enemy.y) < 440) near += 1;
        if (enemy.kind === 'brute' || enemy.kind === 'weaver') heavy += 1;
      }
      for (const bolt of state.bolts) if (bolt.active) bolts += 1;
      const shipClear = Math.hypot(CORE.x - state.ship.x, CORE.y - state.ship.y) > 95;
      if (state.phase === 'spawning' && near >= wantNear && bolts >= 2 && heavy >= 1 && shipClear) break;
      const events = world.step(STEP, autopilot(state, 1), false);
      if (events & EVENT_OVER) break;
    }
  }

  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
