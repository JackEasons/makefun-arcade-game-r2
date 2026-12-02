// EMBERCORE tuning constants: canvas, palette, speeds, enemy stats, scoring.
// Everything gameplay-related that a designer would tweak lives here so the
// simulation in world.js stays readable.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const COLORS = {
  bgDeep: '#0a0e24',
  bgMid: '#141a3d',
  bgGlow: '#241a4d',
  grid: 'rgba(120, 160, 255, 0.13)',
  star: '#e8f2ff',
  nebulaA: 'rgba(64, 90, 220, 0.16)',
  nebulaB: 'rgba(150, 60, 220, 0.13)',
  nebulaC: 'rgba(20, 180, 190, 0.10)',
  coreHot: '#ffe27a',
  coreMid: '#ffa02e',
  coreEdge: '#ff5e2a',
  player: '#ffb03a',
  playerBright: '#fff3c4',
  playerFlame: '#ff7a2a',
  playerAccent: '#39e6d4',
  bullet: '#ffe27a',
  ember: '#ffc44d',
  cyan: '#39e6d4',
  text: '#ffffff',
  textDim: '#b9c9ee',
  danger: '#ff3860',
  panel: 'rgba(8, 11, 28, 0.82)',
  panelEdge: 'rgba(255, 200, 120, 0.5)',
};

export const PLAYER = {
  radius: 16,
  accel: 2600,
  maxSpeed: 380,
  damping: 6.5, // per-second velocity decay factor (exponential)
  startLives: 3,
  fireInterval: 0.12,
  invulnTime: 1.6,
  knockback: 260,
};

export const BULLET = {
  speed: 820,
  radius: 5,
  life: 0.95,
  spread: 0.016, // radians of aim jitter, keeps streams from looking laser-straight
};

export const CORE = {
  x: VIEW_W / 2,
  y: VIEW_H / 2,
  radius: 38,
  startIntegrity: 100,
  pulseEvery: 1.7,
  guardRadius: 170, // kills this close to the core earn the core-guard bonus
  guardBonus: 40, // extra points (before multiplier) for a guard kill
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
  mite: { hp: 1, speed: 118, radius: 15, score: 50, damage: 4, color: '#ff3860', dark: '#5c0f22', embers: 1 },
  weaver: { hp: 2, speed: 96, radius: 17, score: 90, damage: 6, color: '#b26bff', dark: '#2c1450', embers: 1 },
  brute: { hp: 8, speed: 46, radius: 32, score: 300, damage: 14, color: '#e63b2e', dark: '#4d0f08', embers: 3 },
  darter: { hp: 2, speed: 82, radius: 16, score: 140, damage: 8, color: '#2ee6c8', dark: '#07332b', embers: 2 },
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
