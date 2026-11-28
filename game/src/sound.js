// Tiny WebAudio bleeps: no files, no network. Each effect is one oscillator burst so the
// game stays offline and the finalist review hears something without an asset pipeline.
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + duration);
    gain.gain.setValueAtTime(volume || 0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    toggleMute() {
      muted = !muted;
      return muted;
    },
    dash() {
      tone(320, 0.12, 'triangle', 0.06, 620);
    },
    hop() {
      tone(420, 0.1, 'sine', 0.06, 700);
    },
    peck() {
      tone(880, 0.06, 'square', 0.04, 660);
    },
    golden() {
      tone(660, 0.1, 'sine', 0.07, 990);
      setTimeout(() => tone(990, 0.14, 'sine', 0.07, 1320), 90);
    },
    spotted() {
      tone(196, 0.28, 'sawtooth', 0.09, 98);
    },
    closeCall() {
      tone(523, 0.12, 'sine', 0.08, 784);
      setTimeout(() => tone(784, 0.18, 'sine', 0.08, 1046), 110);
    },
    caught() {
      tone(220, 0.4, 'sawtooth', 0.1, 55);
    },
    gate() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'sine', 0.08), i * 110));
    },
    roast() {
      tone(110, 0.7, 'sawtooth', 0.1, 55);
    },
  };
}
