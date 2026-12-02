// EMBERCORE sound: tiny WebAudio synths, no audio files. The context is
// created lazily on the first user gesture; every call is a safe no-op
// while the context is missing or suspended (headless screenshot runs
// never produce a gesture, and must never throw).

let ctx = null;
let master = null;
let noiseBuffer = null;

function ensureContext() {
  if (ctx !== null) return ctx;
  try {
    const AudioCtor = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.15;
    master.connect(ctx.destination);
    const length = Math.floor(ctx.sampleRate * 0.5);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
    master = null;
  }
  return ctx;
}

export function unlockAudio() {
  const audio = ensureContext();
  if (audio && audio.state === 'suspended') {
    audio.resume().catch(() => {});
  }
}

function ready() {
  return ctx !== null && master !== null && ctx.state === 'running';
}

function tone({ type = 'square', from = 440, to = null, dur = 0.12, vol = 0.5, delay = 0 }) {
  if (!ready()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t0);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise({ dur = 0.25, vol = 0.6, delay = 0, lowpass = 1200 }) {
  if (!ready() || noiseBuffer === null) return;
  const t0 = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(t0);
  source.stop(t0 + dur + 0.02);
}

export const sound = {
  shoot() {
    tone({ type: 'square', from: 880, to: 320, dur: 0.07, vol: 0.16 });
  },
  hit() {
    tone({ type: 'triangle', from: 520, to: 380, dur: 0.05, vol: 0.2 });
  },
  explosion() {
    noise({ dur: 0.28, vol: 0.55, lowpass: 900 });
    tone({ type: 'sine', from: 180, to: 45, dur: 0.3, vol: 0.5 });
  },
  pickup() {
    tone({ type: 'sine', from: 660, dur: 0.08, vol: 0.3 });
    tone({ type: 'sine', from: 990, dur: 0.12, vol: 0.3, delay: 0.06 });
  },
  coreHit() {
    tone({ type: 'sine', from: 110, to: 55, dur: 0.32, vol: 0.7 });
    noise({ dur: 0.18, vol: 0.35, lowpass: 500 });
  },
  playerHit() {
    tone({ type: 'sawtooth', from: 300, to: 90, dur: 0.25, vol: 0.45 });
    noise({ dur: 0.2, vol: 0.4, lowpass: 700 });
  },
  waveStart() {
    tone({ type: 'triangle', from: 392, dur: 0.1, vol: 0.32 });
    tone({ type: 'triangle', from: 523, dur: 0.1, vol: 0.32, delay: 0.09 });
    tone({ type: 'triangle', from: 659, dur: 0.16, vol: 0.34, delay: 0.18 });
  },
  gameOver() {
    tone({ type: 'triangle', from: 392, dur: 0.22, vol: 0.4 });
    tone({ type: 'triangle', from: 311, dur: 0.22, vol: 0.4, delay: 0.2 });
    tone({ type: 'triangle', from: 262, dur: 0.4, vol: 0.42, delay: 0.4 });
  },
  uiStart() {
    tone({ type: 'sine', from: 523, dur: 0.09, vol: 0.3 });
    tone({ type: 'sine', from: 784, dur: 0.14, vol: 0.3, delay: 0.07 });
  },
  powerup() {
    tone({ type: 'sine', from: 587, dur: 0.09, vol: 0.32 });
    tone({ type: 'sine', from: 880, dur: 0.1, vol: 0.32, delay: 0.07 });
    tone({ type: 'sine', from: 1175, dur: 0.16, vol: 0.32, delay: 0.14 });
  },
  shieldHit() {
    tone({ type: 'triangle', from: 740, to: 420, dur: 0.16, vol: 0.4 });
    noise({ dur: 0.12, vol: 0.25, lowpass: 1600 });
  },
  bossIn() {
    tone({ type: 'sawtooth', from: 98, to: 65, dur: 0.5, vol: 0.45 });
    tone({ type: 'sawtooth', from: 147, to: 98, dur: 0.5, vol: 0.3, delay: 0.08 });
  },
  bossFire() {
    tone({ type: 'square', from: 340, to: 180, dur: 0.09, vol: 0.14 });
  },
  bossDown() {
    noise({ dur: 0.6, vol: 0.65, lowpass: 700 });
    tone({ type: 'sine', from: 220, to: 40, dur: 0.55, vol: 0.55 });
    tone({ type: 'triangle', from: 523, dur: 0.14, vol: 0.3, delay: 0.3 });
    tone({ type: 'triangle', from: 784, dur: 0.2, vol: 0.3, delay: 0.42 });
  },
  nova() {
    // A rising charge snapped into a deep bloom: the shockwave breaking.
    tone({ type: 'sawtooth', from: 180, to: 720, dur: 0.12, vol: 0.22 });
    noise({ dur: 0.42, vol: 0.6, lowpass: 1400, delay: 0.08 });
    tone({ type: 'sine', from: 320, to: 38, dur: 0.48, vol: 0.6, delay: 0.08 });
    tone({ type: 'triangle', from: 1046, dur: 0.18, vol: 0.26, delay: 0.16 });
  },
  stingerFire() {
    tone({ type: 'square', from: 1240, to: 640, dur: 0.08, vol: 0.13 });
  },
};
