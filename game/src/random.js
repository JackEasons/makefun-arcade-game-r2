// Seeded randomness for EMBERCORE. One mulberry32 stream drives spawning,
// particles and jitter, so a given ?seed= always produces the same run —
// that is what makes the staged screenshots reproducible.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(p) {
      return next() < p;
    },
    angle() {
      return next() * Math.PI * 2;
    },
    // Weighted pick from an object like { mite: 6, weaver: 4 }.
    weighted(weights) {
      let total = 0;
      for (const key of Object.keys(weights)) total += weights[key];
      let roll = next() * total;
      for (const key of Object.keys(weights)) {
        roll -= weights[key];
        if (roll <= 0) return key;
      }
      return Object.keys(weights)[0];
    },
  };
}

export function seedFromUrl(fallback = 7) {
  try {
    const raw = new URLSearchParams(window.location.search).get('seed');
    if (raw === null) return fallback;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function shotFromUrl() {
  try {
    return new URLSearchParams(window.location.search).get('shot');
  } catch {
    return null;
  }
}
