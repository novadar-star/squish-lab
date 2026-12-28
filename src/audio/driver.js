import { clamp } from '../core/math.js';
import { JUICE } from '../config/fillings.js';
import * as voices from './voices.js';

/**
 * Turns squeezing into sound, every frame.
 *
 * Each contact's "work" (how fast it presses in, lets go, or drags) is accumulated;
 * crunch grains fire whenever the accumulator crosses 1, so faster, harder squeezing
 * produces denser crunches. Continuous layers follow the same work signal.
 */
export class SoundDriver {
  constructor(engine, squishy, { onCrunch = () => {} } = {}) {
    this.engine = engine;
    this.squishy = squishy;
    this.onCrunch = onCrunch;
    this.work = 0;
    this.acc = { crunch: 0, skin: 0, bubble: 0 };
    this.beatTimer = 0;

    squishy.on('press', () => {
      if (squishy.filling.crunch) this.acc.crunch += 0.7; // first contact always cracks
      if (squishy.type.snd.layer === 'beat') this.beatTimer = 0.25;
      if (engine.ready) voices.onPress(engine, squishy);
    });
    squishy.on('release', (c) => { if (engine.ready) voices.onRelease(engine, squishy, c.depth); });
  }

  reset() { this.acc = { crunch: 0, skin: 0, bubble: 0 }; }


  update(dt) {
    const sq = this.squishy, { filling: f, type, wear } = sq, snd = type.snd;
    let raw = 0, rising = 0, dragging = 0, best = -1;
    for (const c of sq.contacts.values()) {
      const dDepth = (c.depth - c.prev) / dt;
      c.prev = c.depth;
      const drag = c.held ? (c.speed / Math.max(sq.R, 1)) * c.depth : 0;
      // only fingers make crunch: dents rising back on their own stay quiet (except the foam's sigh)
      const w = c.held ? Math.max(0, dDepth) * 0.7 + Math.abs(dDepth) * 0.3 + drag * 0.45 : 0;
      c.work += (w - c.work) * Math.min(1, dt * 18);
      raw += w;
      dragging += drag;
      if (!c.held) rising += Math.max(0, -dDepth);
      if (c.work > best) { best = c.work; sq.active = c; }
    }
    this.work += (raw - this.work) * Math.min(1, dt * 18);
    const work = this.work, step = work * dt, held = sq.anyHeld;
    if (!this.engine.ready) return;
    const e = this.engine, t = e.now;

    // continuous layers
    const wobble = 1 + 0.28 * Math.sin(t * 23) + 0.12 * Math.sin(t * 61);
    e.squelch.filter.frequency.setTargetAtTime(Math.max(60, f.sqF * (0.7 + 0.5 * Math.min(work, 2)) * wobble), t, 0.015);
    e.squelch.filter.Q.setTargetAtTime(f.sqQ, t, 0.05);
    e.squelch.gain.gain.setTargetAtTime(f.sq * snd.sqMul * Math.min(work, 2.2) * 0.9 * (held ? 1 : 0.4), t, 0.025);

    if (snd.squeak) {
      const k = clamp(dragging * 0.6 + work * 0.2, 0, 1);
      const freq = (snd.squeak[0] + (snd.squeak[1] - snd.squeak[0]) * k) * e.pitch;
      e.squeak.osc.frequency.setTargetAtTime(freq * (1 + 0.03 * Math.sin(t * 31)), t, 0.02);
      e.squeak.filter.frequency.setTargetAtTime(freq * 2, t, 0.02);
      e.squeak.gain.gain.setTargetAtTime(held ? clamp(dragging * 0.05, 0, 0.07) : 0, t, 0.03);
    } else {
      e.squeak.gain.gain.setTargetAtTime(0, t, 0.03);
    }
    e.air.gain.gain.setTargetAtTime(snd.layer === 'sigh' ? clamp(rising * 0.09, 0, 0.14) : 0, t, 0.06);

    // filling crunch
    if (f.crunch && !(sq.shell && !sq.shell.left)) { // no wax left, nothing left to crack
      this.acc.crunch += step * f.crunch * (0.25 + 0.75 * wear.coat) * 9;
      for (let guard = 0; this.acc.crunch >= 1 && guard < 12; guard++) {
        this.acc.crunch -= 1 + Math.random() * 0.6;
        const intensity = Math.min(1, 0.35 + work * 0.45) * (0.35 + 0.65 * wear.coat);
        voices.crack(e, sq, intensity);
        this.#crunched(intensity, true);
        if (f.tex === 'wax' && Math.random() < 0.35) sq.addCrack(); // a few visible cracks, not a tangle
        wear.coat = sq.shell ? 0.45 + 0.55 * sq.shell.left : Math.max(f.minCoat, wear.coat - f.wear * (1 + Math.min(work, 1)));
      }
    }

    // body surface crunch (crust, glaze, seeds)
    if (snd.skin) {
      const s = snd.skin;
      this.acc.skin += step * s.rate * (0.3 + 0.7 * wear.skin) * 9;
      for (let guard = 0; this.acc.skin >= 1 && guard < 8; guard++) {
        this.acc.skin -= 1 + Math.random() * 0.6;
        const intensity = Math.min(1, 0.3 + work * 0.4) * (0.3 + 0.7 * wear.skin);
        e.burst(intensity, s);
        this.#crunched(intensity * 0.6);
        if (s.wear) wear.skin = Math.max(s.min, wear.skin - s.wear * (1 + Math.min(work, 1)));
      }
    }

    // bubbles from wet fillings and juicy bodies
    const juicy = snd.layer === 'juice';
    const recipe = f.bf ? f : juicy ? JUICE : null;
    const rate = (f.bub || 0) + (juicy ? 4 : 0);
    if (recipe && rate) {
      this.acc.bubble += step * rate * 9;
      for (let guard = 0; this.acc.bubble >= 1 && guard < 8; guard++) {
        this.acc.bubble -= 1 + Math.random();
        voices.bubble(e, recipe, Math.min(1, 0.4 + work * 0.4));
      }
    }

    // the heart beats faster the harder you squeeze
    if (snd.layer === 'beat' && held) {
      this.beatTimer -= dt;
      if (this.beatTimer <= 0) {
        const d = Math.min(1, sq.totalDepth);
        voices.heartbeat(e, 0.6 + 0.4 * d);
        this.beatTimer = 0.95 - 0.45 * d;
      }
    }
  }

  /** @param coat true when it was the filling that cracked, not the crust or the glaze */
  #crunched(intensity, coat = false) {
    this.onCrunch(intensity, coat);
  }
}
