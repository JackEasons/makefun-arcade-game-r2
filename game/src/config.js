// EMBERCORE — every tuning number and colour in one place. The arena is a fixed 1280x720
// logical field; the renderer scales it to the window, so no rule depends on the screen size.

export const FIELD = { width: 1280, height: 720, hudHeight: 84 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The Ember Core sits just below centre: the thing every wave is trying to reach. */
export const CORE = { x: 640, y: 396, radius: 30, integrity: 100 };

export const SHIP = {
  radius: 13,
  accel: 2600,
  drag: 3.4,
  maxSpeed: 430,
  invulnerable: 2.0,
  fireInterval: 0.13,
  boltSpeed: 880,
  boltLife: 0.85,
};

export const LIVES = 3;

/** Enemy kinds. `fromWave` is the first wave that fields the kind; `coreDamage` is what one
 *  reaching the core costs it; `score` is the base points before the multiplier. */
export const ENEMIES = {
  mite: { radius: 13, hp: 1, speed: 118, score: 10, coreDamage: 4, fromWave: 1 },
  weaver: { radius: 16, hp: 2, speed: 96, score: 25, coreDamage: 7, fromWave: 2 },
  brute: { radius: 34, hp: 9, speed: 52, score: 60, coreDamage: 15, fromWave: 3 },
  darter: { radius: 14, hp: 2, speed: 84, score: 40, coreDamage: 5, fromWave: 4 },
};

/** Wave shape: a budget of enemies to spawn, the gap between spawns, and how the mix leans. */
export const WAVE = {
  baseBudget: 12,
  budgetPerWave: 5,
  spawnInterval: 0.72,
  intervalScale: 0.92,
  minInterval: 0.26,
  speedPerWave: 0.045,
  lullSeconds: 2.2,
  clearBonusPerWave: 100,
};

export const COMBO = {
  window: 2.6,
  perStep: 6,
  maxMultiplier: 8,
  emberScore: 5,
};

export const EMBER = { radius: 6, life: 6.5, drift: 26, magnet: 120 };

export const POOLS = { enemies: 140, bolts: 160, embers: 160, particles: 700, popups: 40 };

export const PALETTE = {
  backdrop: '#05070f',
  deep: '#0a0e22',
  nebula: '#16204d',
  grid: '#1b2450',
  ship: '#5ee7ff',
  shipCore: '#e8fbff',
  bolt: '#aef4ff',
  core: '#ffb84d',
  coreHot: '#ffe9b0',
  coreRing: '#ff8a3d',
  mite: '#ff5d8f',
  weaver: '#c792ff',
  brute: '#ff7043',
  darter: '#ffd54f',
  ember: '#ffd166',
  text: '#f4f7ff',
  muted: '#93a0c4',
  danger: '#ff5468',
  panel: 'rgba(10, 14, 34, 0.88)',
  panelEdge: '#ffb84d',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'embercore.best';
