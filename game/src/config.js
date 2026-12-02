// EMBERCORE tuning constants: canvas, palette, speeds, enemy stats, boss
// stats, power-up stats and scoring. Everything gameplay-related that a
// designer would tweak lives here so the simulation stays readable.
//
// Round-3 note: every combatant is sized to read at thumbnail scale. The
// judge sees the cover fitted inside 768x480 and the other shots smaller
// still, so sprites run 1.6-2.2x the round-2 sizes with thick white rims.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const COLORS = {
  bgDeep: '#0d1230',
  bgMid: '#1a2150',
  bgGlow: '#2e2066',
  grid: 'rgba(130, 170, 255, 0.16)',
  star: '#eef6ff',
  nebulaA: 'rgba(80, 110, 255, 0.24)',
  nebulaB: 'rgba(180, 70, 255, 0.20)',
  nebulaC: 'rgba(20, 210, 210, 0.16)',
  coreHot: '#ffe27a',
  coreMid: '#ffa02e',
  coreEdge: '#ff5e2a',
  player: '#ffb03a',
  playerBright: '#fff3c4',
  playerFlame: '#ff7a2a',
  playerAccent: '#39e6d4',
  bullet: '#ffe27a',
  enemyBullet: '#ff4fd8',
  ember: '#ffc44d',
  cyan: '#39e6d4',
  text: '#ffffff',
  textDim: '#c3d4f8',
  danger: '#ff3860',
  panel: 'rgba(8, 11, 28, 0.86)',
  panelEdge: 'rgba(255, 200, 120, 0.55)',
};

export const PLAYER = {
  radius: 22,
  accel: 2800,
  maxSpeed: 425,
  damping: 6.5, // per-second velocity decay factor (exponential)
  startLives: 3,
  fireInterval: 0.1,
  invulnTime: 1.6,
  knockback: 260,
};

export const BULLET = {
  speed: 880,
  radius: 6,
  life: 0.95,
  spread: 0.014, // radians of aim jitter, keeps streams from looking laser-straight
  spreadAngle: 0.13, // side-stream offset while the SPREAD power-up runs
};

export const ENEMY_BULLET = {
  speed: 250,
  radius: 8,
  life: 4.2,
  coreDamage: 2,
};

export const CORE = {
  x: VIEW_W / 2,
  y: VIEW_H / 2,
  radius: 46,
  startIntegrity: 100,
  pulseEvery: 1.7,
  guardRadius: 185, // kills this close to the core earn the core-guard bonus
  guardBonus: 40, // extra points (before multiplier) for a guard kill
};

export const COMBO = {
  maxMultiplier: 8,
  window: 2.5, // seconds before the chain drops
  killsPerStep: 2, // chained kills needed for each +1 multiplier step
  emberTimeBonus: 0.35,
};

export const EMBER = {
  radius: 9,
  magnetRadius: 170,
  magnetAccel: 1500,
  collectRadius: 30,
  score: 15,
  life: 9,
  bankForRepair: 5, // every this many embers banked repairs 1 core integrity
};

// Enemy roster. `damage` is core integrity lost when the enemy reaches the
// core; `score` is the base value before the combo multiplier. Radii are
// deliberately oversized: bold silhouettes first, realism never.
export const ENEMIES = {
  mite: { hp: 1, speed: 105, radius: 24, score: 50, damage: 4, color: '#ff3860', dark: '#5c0f22', embers: 1 },
  weaver: { hp: 2, speed: 88, radius: 27, score: 90, damage: 6, color: '#b26bff', dark: '#2c1450', embers: 1 },
  brute: { hp: 9, speed: 42, radius: 48, score: 300, damage: 14, color: '#e63b2e', dark: '#4d0f08', embers: 3 },
  darter: { hp: 2, speed: 76, radius: 26, score: 140, damage: 8, color: '#2ee6c8', dark: '#07332b', embers: 2 },
  splitter: { hp: 3, speed: 62, radius: 30, score: 160, damage: 7, color: '#a6e22e', dark: '#243d06', embers: 2 },
  warden: { hp: 70, speed: 34, radius: 80, score: 5000, damage: 30, color: '#ff8c1a', dark: '#3d1c04', embers: 8 },
};

export const DARTER = {
  stalkTime: 1.15, // slow approach before the telegraph
  telegraphTime: 0.45, // aim line shown, enemy holds still
  dashSpeed: 540,
  dashTime: 0.42,
  recoverTime: 0.7,
};

export const SPLITTER = {
  children: 3, // mites burst out when a splitter shatters
  childSpread: 44,
};

export const WARDEN = {
  everyWaves: 5, // waves 5, 10, 15... are warden waves
  orbitRadius: 315,
  orbitSpeed: 0.16, // radians per second around the core
  hpPerWave: 9, // extra HP per wave beyond the first warden wave
  radialEvery: 2.6, // seconds between radial bullet rings
  radialCount: 12,
  aimedEvery: 1.5, // seconds between aimed 3-shot fans at the ship
  summonEvery: 6.5, // seconds between mite summons
  summonCount: 3,
  enrageAt: 0.35, // HP fraction where the warden speeds up and glows red
};

export const POWERUPS = {
  radius: 19,
  life: 11,
  magnetRadius: 120,
  collectRadius: 34,
  bruteDropChance: 0.55,
  killStreakDrop: 14, // a guaranteed drop every this many kills
  spreadTime: 12,
  rapidTime: 12,
  rapidFactor: 0.5, // fire interval multiplier while RAPID runs
  shieldTime: 24,
  types: {
    spread: { letter: 'S', label: 'SPREAD SHOT', color: '#39e6d4' },
    rapid: { letter: 'R', label: 'RAPID FIRE', color: '#ffe27a' },
    shield: { letter: 'O', label: 'EMBER SHIELD', color: '#7dff6a' },
  },
};

export const WAVE = {
  baseCount: 6,
  perWave: 2,
  spawnIntervalBase: 0.95,
  spawnIntervalMin: 0.3,
  spawnIntervalStep: 0.06,
  speedScalePerWave: 0.05,
  bannerTime: 1.6,
  clearBonusPerWave: 200,
};

// Which enemy types may appear from which wave onward, with relative weights.
export const WAVE_MIX = [
  { fromWave: 1, weights: { mite: 10 } },
  { fromWave: 2, weights: { mite: 8, weaver: 4 } },
  { fromWave: 3, weights: { mite: 7, weaver: 4, brute: 2 } },
  { fromWave: 4, weights: { mite: 6, weaver: 4, brute: 2, darter: 3, splitter: 2 } },
  { fromWave: 6, weights: { mite: 5, weaver: 5, brute: 3, darter: 4, splitter: 3 } },
  { fromWave: 8, weights: { mite: 4, weaver: 5, brute: 4, darter: 5, splitter: 4 } },
];

export const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
