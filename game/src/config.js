// EMBERCORE tuning constants: canvas, palette, speeds, enemy stats, scoring.
// Everything gameplay-related that a designer would tweak lives here so the
// simulation in world.js stays readable.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const COLORS = {
  bgDeep: '#070a16',
  bgMid: '#0d1226',
  bgGlow: '#1a1430',
  grid: 'rgba(90, 120, 200, 0.07)',
  star: '#cfe4ff',
  coreHot: '#ffd76a',
  coreMid: '#ff9a3c',
  coreEdge: '#ff5e2a',
  player: '#ffb03a',
  playerBright: '#ffe9a8',
  playerFlame: '#ff7a2a',
  bullet: '#ffe27a',
  ember: '#ffc44d',
  cyan: '#39e6d4',
  text: '#f4f7ff',
  textDim: '#9fb2d8',
  danger: '#ff4d6d',
};

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 360,
  damping: 6.5, // per-second velocity decay factor (exponential)
  startLives: 3,
  fireInterval: 0.13,
  invulnTime: 1.6,
  knockback: 260,
};

export const BULLET = {
  speed: 760,
  radius: 4,
  life: 0.95,
  spread: 0.018, // radians of aim jitter, keeps streams from looking laser-straight
};

export const CORE = {
  x: VIEW_W / 2,
  y: VIEW_H / 2,
  radius: 34,
  startIntegrity: 100,
  pulseEvery: 1.7,
};

export const COMBO = {
  maxMultiplier: 8,
  window: 2.5, // seconds before the chain drops
  killsPerStep: 2, // chained kills needed for each +1 multiplier step
  emberTimeBonus: 0.35,
};

export const EMBER = {
  radius: 6,
  magnetRadius: 150,
  magnetAccel: 1400,
  collectRadius: 24,
  score: 15,
  life: 9,
  bankForRepair: 5, // every this many embers banked repairs 1 core integrity
};

// Enemy roster. `damage` is core integrity lost when the enemy reaches the
// core; `score` is the base value before the combo multiplier.
export const ENEMIES = {
  mite: { hp: 1, speed: 118, radius: 12, score: 50, damage: 4, color: '#ff4d6d', embers: 1 },
  weaver: { hp: 2, speed: 96, radius: 14, score: 90, damage: 6, color: '#c86bff', embers: 1 },
  brute: { hp: 8, speed: 46, radius: 27, score: 300, damage: 14, color: '#ff7a45', embers: 3 },
  darter: { hp: 2, speed: 82, radius: 13, score: 140, damage: 8, color: '#39e6d4', embers: 2 },
};

export const DARTER = {
  stalkTime: 1.15, // slow approach before the telegraph
  telegraphTime: 0.45, // aim line shown, enemy holds still
  dashSpeed: 520,
  dashTime: 0.42,
  recoverTime: 0.7,
};

export const WAVE = {
  baseCount: 5,
  perWave: 2,
  spawnIntervalBase: 1.05,
  spawnIntervalMin: 0.32,
  spawnIntervalStep: 0.07,
  speedScalePerWave: 0.06,
  bannerTime: 1.9,
  clearBonusPerWave: 200,
};

// Which enemy types may appear from which wave onward, with relative weights.
export const WAVE_MIX = [
  { fromWave: 1, weights: { mite: 10 } },
  { fromWave: 2, weights: { mite: 8, weaver: 4 } },
  { fromWave: 3, weights: { mite: 7, weaver: 4, brute: 2 } },
  { fromWave: 4, weights: { mite: 6, weaver: 4, brute: 2, darter: 3 } },
  { fromWave: 6, weights: { mite: 5, weaver: 5, brute: 3, darter: 4 } },
];

export const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
