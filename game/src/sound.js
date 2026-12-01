// Synthesized sound: every effect is a short WebAudio voice, no audio files. The context is
// created on the first user gesture (browsers refuse sound before one); until then, and while
// muted, every call is a no-op. Shot scenes never create it.

export function createSound() {
  let context = null;
  let master = null;
  let muted = false;
  let lastShoot = 0;

  function ensure() {
    if (context !== null) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = 0.32;
    master.connect(context.destination);
    return true;
  }

  function tone(freq, endFreq, seconds, type, volume, delay = 0) {
    if (context === null || muted) return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  function noise(seconds, volume, filterFreq, delay = 0) {
    if (context === null || muted) return;
    const start = context.currentTime + delay;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(start);
  }

  return {
    /** Call on a user gesture: creates (or resumes) the audio context. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    shoot() {
      if (context === null || muted) return;
      const now = context.currentTime;
      if (now - lastShoot < 0.05) return;
      lastShoot = now;
      tone(880, 320, 0.07, 'square', 0.1);
    },
    kill() {
      noise(0.14, 0.22, 2400);
      tone(300, 70, 0.16, 'triangle', 0.2);
    },
    ember() {
      tone(990, 1560, 0.09, 'sine', 0.14);
    },
    coreHit() {
      tone(120, 45, 0.28, 'sawtooth', 0.3);
      noise(0.2, 0.2, 700);
    },
    shipHit() {
      tone(520, 60, 0.5, 'sawtooth', 0.3);
      noise(0.35, 0.28, 1200);
    },
    wave() {
      tone(440, 440, 0.12, 'triangle', 0.2);
      tone(660, 660, 0.16, 'triangle', 0.2, 0.11);
    },
    waveClear() {
      tone(523, 523, 0.11, 'triangle', 0.2);
      tone(659, 659, 0.11, 'triangle', 0.2, 0.1);
      tone(784, 784, 0.2, 'triangle', 0.22, 0.2);
    },
    gameOver() {
      tone(392, 392, 0.22, 'triangle', 0.24);
      tone(311, 311, 0.22, 'triangle', 0.24, 0.2);
      tone(262, 130, 0.55, 'triangle', 0.26, 0.4);
    },
  };
}
