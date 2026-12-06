// Tiny synthesised sound effects (WebAudio oscillators, no audio files):
// a chime for a survey, a blip for mining, a thud for damage, a coin arpeggio
// for a sale. Created lazily on first use so headless runs stay silent.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    try {
      if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(freq, dur, type, gain, when = 0) {
    const ac = ensure();
    if (!ac) return;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, ac.currentTime + when);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(ac.currentTime + when);
    osc.stop(ac.currentTime + when + dur);
  }

  return {
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    scan() { tone(660, 0.18, 'sine', 0.12); tone(990, 0.22, 'sine', 0.1, 0.09); },
    mine() { tone(520, 0.1, 'triangle', 0.14); tone(780, 0.12, 'triangle', 0.1, 0.06); },
    hit() { tone(110, 0.25, 'sawtooth', 0.16); },
    buy() { tone(523, 0.1, 'sine', 0.12); tone(659, 0.1, 'sine', 0.12, 0.08); tone(784, 0.16, 'sine', 0.12, 0.16); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.12, i * 0.12)); },
  };
}
