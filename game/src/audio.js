// Every sound is synthesised with WebAudio: no audio files ship with the game.
// The context is created lazily on the first user gesture, so autoplay rules never
// block the page; in screenshot mode there is no gesture and the calls are no-ops.

/** Make the sound board. Call unlock() from a user gesture before playing. */
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  /** A short thump: a sine that falls in pitch, plus a click of noise. */
  function thump(when, freq, dur, vol) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.35), when + dur);
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  /** A burst of filtered noise, for whistles and crowd. */
  function noise(when, dur, vol, filterFreq, type) {
    if (!ctx) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(when);
  }

  /** A short chord, for the goal cheer. */
  function chord(when, dur, vol, freqs) {
    if (!ctx) return;
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(vol / freqs.length, when + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    }
  }

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  return {
    unlock,
    /** A boot kick or a hard shot. */
    kick(hard) {
      if (!ensure()) return;
      thump(now(), hard ? 200 : 160, 0.12, hard ? 0.9 : 0.55);
    },
    /** A pass: softer than a shot. */
    pass() {
      if (!ensure()) return;
      thump(now(), 150, 0.09, 0.4);
    },
    /** The ball bouncing off a post or the ground. */
    bounce() {
      if (!ensure()) return;
      thump(now(), 120, 0.05, 0.25);
    },
    /** A goal: crowd swell, whistle and a rising chord. */
    goal() {
      if (!ensure()) return;
      const t = now();
      noise(t, 1.4, 0.5, 900, 'highpass');
      chord(t + 0.05, 1.2, 0.5, [523.25, 659.25, 783.99, 1046.5]);
      thump(t, 90, 0.3, 0.7);
    },
    /** One referee blast (kick-off) or two (full time). */
    whistle(long) {
      if (!ensure()) return;
      const t = now();
      noise(t, long ? 0.9 : 0.35, 0.4, 2300);
      if (long) noise(t + 1.0, 0.9, 0.4, 2300);
    },
    /** A UI click on menus. */
    click() {
      if (!ensure()) return;
      thump(now(), 700, 0.05, 0.3);
    },
  };
}
