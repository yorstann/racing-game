// Senja Circuit — all sound is synthesized with WebAudio: no audio files.
// Engine hum (two detuned oscillators through a low-pass), tyre skid
// (filtered noise), countdown beeps and a finish fanfare arpeggio.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSrc = null;
  let skidGain = null;
  let skidFilter = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);

      // Engine: saw + square an octave up, low-passed.
      engineOsc1 = ctx.createOscillator();
      engineOsc1.type = 'sawtooth';
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc1.connect(engineFilter);
      engineOsc2.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc1.start();
      engineOsc2.start();

      // Skid: looped white noise through a band-pass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buf;
      skidSrc.loop = true;
      skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidFilter.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, when = 0, type = 'sine', vol = 0.35) {
    if (!started || !ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    /** Call from any user gesture; safe to call repeatedly. */
    unlock() {
      if (ensure() && ctx && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      return muted;
    },
    isMuted() { return muted; },
    /** speedRatio 0..1, offTrack and drifting shape the sound. */
    engine(speedRatio, drifting, offTrack) {
      if (!started || !ctx) return;
      const t = ctx.currentTime;
      const base = 55 + speedRatio * 165;
      engineOsc1.frequency.setTargetAtTime(base, t, 0.06);
      engineOsc2.frequency.setTargetAtTime(base * 2.02, t, 0.06);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 2600, t, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.11, t, 0.08);
      const skid = drifting || offTrack ? 0.10 : 0;
      skidGain.gain.setTargetAtTime(skid, t, 0.05);
      skidFilter.frequency.setTargetAtTime(drifting ? 1100 : 750, t, 0.05);
    },
    engineOff() {
      if (!started || !ctx) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
    countBeep(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 'sine', 0.4);
    },
    lapBeep() { if (ensure()) beep(660, 0.15, 0, 'triangle', 0.3); },
    bump() {
      if (!ensure()) return;
      beep(120, 0.12, 0, 'sawtooth', 0.25);
    },
    fanfare() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.13, 'triangle', 0.35));
    },
  };
}
