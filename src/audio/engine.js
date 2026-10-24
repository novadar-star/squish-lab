import { rnd } from '../core/math.js';
import { preferMediaPlayback } from './unlock.js';

/**
 * Owns the Web Audio graph and the low-level sound primitives.
 *
 *   sources ─► bus ─► body resonance (peaking) ─► body tone (lowpass) ─► master ─► compressor ─► out
 *                                                         └─► small room reverb ─┘
 *
 * Continuous layers (squelch, squeak, air) run all the time at zero gain and are
 * opened up by the SoundDriver every frame. One-shot sounds are built per event.
 * The context is created lazily on the first user gesture, as browsers require.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.muted = false;
    this.bodyTone = null;
    this.pitch = 1;      // smaller squishies sound higher (see setBody)
  }

  get ready() { return !!this.ctx; }
  get now() { return this.ctx.currentTime; }

  /** Creates or resumes the context. Call from inside a user gesture. */
  ensure() {
    try {
      preferMediaPlayback(); // plays even with an iPhone's silent switch on
      if (!this.ctx) this.#build();
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch { /* audio unavailable */ }
    return this.ready;
  }

  /**
   * A copy of the final mix for recording clips, plus a level meter for the clip's sound strip.
   * Built once, on demand; null when audio isn't available.
   */
  tap() {
    if (!this.ensure()) return null;
    if (!this.recordTap) {
      try {
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 1024;
        this.out.connect(analyser);
        let stream = null;
        if (this.ctx.createMediaStreamDestination) {
          const dest = this.ctx.createMediaStreamDestination();
          this.out.connect(dest);
          stream = dest.stream;
        }
        this.recordTap = { stream, analyser, buf: new Float32Array(analyser.fftSize) };
      } catch { return null; }
    }
    return this.recordTap;
  }

  /** Loudness of the mix right now, 0..1 (RMS, scaled up so a firm crunch reaches about 1). */
  level() {
    const t = this.recordTap;
    if (!t) return 0;
    t.analyser.getFloatTimeDomainData(t.buf);
    let sum = 0;
    for (const v of t.buf) sum += v * v;
    return Math.min(1, Math.sqrt(sum / t.buf.length) * 5);
  }

  setVolume(v) {
    this.volume = v;
    this.#applyGain();
  }

  /** Mutes everything, squish sounds and button clicks alike, with a short fade (no click on the cut). */
  setMuted(muted) {
    this.muted = muted;
    this.#applyGain();
  }

  #applyGain() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * this.volume, this.now, 0.03);
  }

  /**
   * Re-voices everything through a squishy's body (see config/squishies.js `snd`),
   * and pitches every sound by its size: half the size is about 1.5x higher.
   */
  setBody(type) {
    this.bodyTone = type.snd;
    this.pitch = (type.size ?? 1) ** -0.6;
    const snd = type.snd;
    if (!this.ctx) return;
    const t = this.now;
    this.bodyPeak.frequency.setTargetAtTime(snd.pf * this.pitch, t, 0.03);
    this.bodyPeak.Q.setTargetAtTime(snd.pq, t, 0.03);
    this.bodyPeak.gain.setTargetAtTime(snd.pg, t, 0.03);
    this.bodyLow.frequency.setTargetAtTime(snd.lp, t, 0.03);
  }

  #build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume * this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4;
    comp.attack.value = 0.002; comp.release.value = 0.12;
    this.master.connect(comp).connect(ctx.destination);
    this.out = comp;

    this.bus = ctx.createGain();
    this.bodyPeak = ctx.createBiquadFilter(); this.bodyPeak.type = 'peaking';
    this.bodyLow = ctx.createBiquadFilter(); this.bodyLow.type = 'lowpass'; this.bodyLow.Q.value = 0.5;
    this.bus.connect(this.bodyPeak).connect(this.bodyLow).connect(this.master);

    const room = ctx.createConvolver();
    room.buffer = this.#impulse(0.35);
    const wet = ctx.createGain(); wet.gain.value = 0.16;
    this.bodyLow.connect(room).connect(wet).connect(this.master);

    this.noise = this.#whiteNoise(2);
    const brown = this.#brownNoise(2);

    // continuous squelch: brown noise through a moving bandpass
    this.squelch = this.#layer(brown, 'bandpass');
    // rubbery stretch / squeak: a triangle voice through a bandpass
    const osc = ctx.createOscillator(); osc.type = 'triangle';
    const squeakFilter = ctx.createBiquadFilter(); squeakFilter.type = 'bandpass'; squeakFilter.Q.value = 4;
    const squeakGain = ctx.createGain(); squeakGain.gain.value = 0;
    osc.connect(squeakFilter).connect(squeakGain).connect(this.bus); osc.start();
    this.squeak = { osc, filter: squeakFilter, gain: squeakGain };
    // air: foam breathing back in as a slow-rise body recovers
    this.air = this.#layer(this.noise, 'highpass');
    this.air.filter.frequency.value = 1100;

    if (this.bodyTone) {
      const t = ctx.currentTime, snd = this.bodyTone;
      this.bodyPeak.frequency.setValueAtTime(snd.pf * this.pitch, t);
      this.bodyPeak.Q.setValueAtTime(snd.pq, t);
      this.bodyPeak.gain.setValueAtTime(snd.pg, t);
      this.bodyLow.frequency.setValueAtTime(snd.lp, t);
    }
    // phones suspend audio in the background; pick it back up when the page returns
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
    });
  }

  #layer(buffer, filterType) {
    const src = this.ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    const filter = this.ctx.createBiquadFilter(); filter.type = filterType;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.bus); src.start();
    return { filter, gain };
  }

  #whiteNoise(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  #brownNoise(seconds) {
    const len = this.ctx.sampleRate * seconds;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0, peak = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last;
      peak = Math.max(peak, Math.abs(last));
    }
    for (let i = 0; i < len; i++) d[i] /= peak;
    return buf;
  }

  #impulse(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    return buf;
  }

  // ---- primitives ----

  /** One crunch grain: a few milliseconds of bandpassed noise. */
  grain(t, amp, spec) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = rnd(0.8, 1.4);
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass';
    filter.frequency.value = Math.min(16000, rnd(spec.fr[0], spec.fr[1]) * this.pitch);
    filter.Q.value = rnd(spec.q[0], spec.q[1]);
    const gain = ctx.createGain();
    const dur = rnd(spec.dur[0], spec.dur[1]);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(amp * spec.cg, t + 0.0008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.bus);
    src.start(t, Math.random() * 1.8, dur + 0.02);
  }

  /** A cluster of grains that decays, which reads as one "crack". */
  burst(intensity, spec, t0 = this.now) {
    let t = t0;
    const count = Math.round(rnd(spec.cl[0], spec.cl[1] + 0.99));
    for (let k = 0; k < count; k++) {
      this.grain(t, intensity * 0.8 ** k * rnd(0.5, 1), spec);
      t += rnd(0.3, 1.6) * spec.gap;
    }
  }

  /** A pitched blip with a pitch glide, used for bubbles, knocks, squeaks and the heartbeat. */
  tone(t, f0, f1, amp, dur, type = 'sine') {
    f0 *= this.pitch;
    f1 *= this.pitch;
    const ctx = this.ctx;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(amp, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.bus);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  /**
   * A character's little vocal: a pitched glide with optional vibrato, straight to the master
   * (not re-voiced by the squishy's body, not pitched by its size), so it reads as a voice.
   */
  voice(t, f0, f1, amp, dur, { type = 'sine', vib = 0, vibDepth = 0, attack = 0.01 } = {}) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * 0.8);
    if (vib) {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = vib; depth.gain.value = vibDepth;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(amp, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  /** Breath: a filtered noise sweep (gasps, yawns, a grumpy "hmph"). Also straight to the master. */
  breath(t, f0, f1, amp, dur, q = 1.2) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, t);
    filter.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(amp, t + dur * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random(), dur + 0.05);
  }

  /** A soft UI click that bypasses the body filters. */
  click(high) {
    if (!this.ensure()) return;
    const t = this.now, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(high ? 1900 : 1300, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + 0.03);
  }
}
