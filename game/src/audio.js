// STARFALL — Deep Survey: WebAudio sound effects, synthesized in code.
// No audio files, no network. The context is created on the first user
// gesture (browsers block audio before interaction), and every effect is a
// short oscillator/noise envelope. Mute is a plain gain switch.

export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function blip(freq, dur, type = 'sine', vol = 0.2, slideTo = null) {
    const c = ensure();
    if (!c || !master) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq) {
    const c = ensure();
    if (!c || !master) return;
    const t = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }

  return {
    /** Call from any user gesture so later sounds are allowed. */
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
    },
    setMuted(m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() { return muted; },
    click() { blip(660, 0.07, 'triangle', 0.12); },
    pickup() { blip(880, 0.09, 'sine', 0.18); setTimeout(() => blip(1320, 0.12, 'sine', 0.15), 70); },
    land() { noiseBurst(0.25, 0.25, 300); blip(140, 0.2, 'sine', 0.2, 70); },
    takeoff() { noiseBurst(0.4, 0.2, 900); blip(220, 0.35, 'sawtooth', 0.08, 660); },
    hit() { noiseBurst(0.18, 0.3, 500); blip(110, 0.18, 'square', 0.14, 55); },
    dock() { blip(523, 0.12, 'sine', 0.16); setTimeout(() => blip(784, 0.18, 'sine', 0.16), 110); },
    surveyed() { [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.16, 'sine', 0.16), i * 100)); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.18), i * 130)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sawtooth', 0.1), i * 160)); },
    /** Looping engine hum while thrusting; call every frame with on/off. */
    thrust(on) {
      const c = ensure();
      if (!c || !master) return;
      if (on && !thrustNodes) {
        const len = c.sampleRate;
        const buf = c.createBuffer(1, len, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource();
        src.buffer = buf; src.loop = true;
        const f = c.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = 420;
        const g = c.createGain();
        g.gain.value = 0.0;
        g.gain.linearRampToValueAtTime(0.07, c.currentTime + 0.1);
        src.connect(f); f.connect(g); g.connect(master);
        src.start();
        thrustNodes = { src, g };
      } else if (!on && thrustNodes) {
        const { src, g } = thrustNodes;
        thrustNodes = null;
        g.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.12);
        setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } }, 200);
      }
    },
  };
}
