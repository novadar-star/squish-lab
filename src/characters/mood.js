/**
 * A character's face over time: what it shows at rest, while squished, right after a squish,
 * plus its one quirk. Pure logic (time in seconds is passed in), so it's unit-tested;
 * render/expression.js draws whatever `update` returns.
 *
 * With no character it reproduces the plain face: open eyes that squint, a smile that opens.
 */
const HARD = 0.75;           // depth that counts as a hard squish
const PRESSED = 0.35;
const DOZE_AFTER = 8;        // seconds alone before Pip falls asleep
const WARM_AFTER = 12;       // squishes before Crusty softens
const BLINK_EVERY = [3, 6];  // seconds between blinks
const BLINK_FOR = 0.13;

const PLAIN = {
  idle: { eyes: 'open', mouth: 'smile' },
  press: { eyes: 'squint', mouth: 'smile' },
  hard: { eyes: 'squint', mouth: 'o' },
  release: null,
};

const lerp = (a, b, k) => a + (b - a) * k;

export class Mood {
  /**
   * @param character  roster entry, or null for a plain squishy
   * @param random     injectable for tests
   */
  constructor(character, { random = Math.random, still = false } = {}) {
    this.character = character;
    this.def = character ?? PLAIN;
    this.random = random;
    this.still = still;          // reduced motion: no blinking, wandering or drifting
    this.reaction = null;        // { expr, until }
    this.peak = 0;               // deepest point of the current squish
    this.squishes = 0;           // this visit
    this.lastTouch = 0;          // time of the last press or release
    this.touchSide = 0;          // -1 left, 1 right: where the last press landed
    this.asleep = false;
    this.wokeUntil = 0;
    this.nextBlink = 0;
    this.blinkUntil = 0;
    this.glanceSide = 1;
    this.nextGlance = 0;
    // smoothed values so eyes and lids glide instead of snapping
    this.lid = this.def.idle.lid ?? 0;
    this.look = [...(this.def.idle.look ?? [0, 0])];
    this.blush = this.def.idle.blush ?? 1;
  }

  press(t, x = 0) {
    this.squishes++;
    this.lastTouch = t;
    this.touchSide = Math.sign(x) || this.touchSide;
    this.peak = 0;
    this.reaction = null;
    if (this.asleep) { this.asleep = false; this.wokeUntil = t + 0.9; }
  }

  /** @param stillHeld true when another finger is still pressing */
  release(t, stillHeld = false) {
    this.lastTouch = t;
    if (stillHeld) return;
    const after = this.peak >= HARD && this.def.afterHard ? this.def.afterHard : this.def.release;
    if (after) this.reaction = { expr: after[0], until: t + after[1] / 1000 };
    this.bounce = this.def.quirk === 'bounce';
    this.peak = 0;
  }

  /** True once after a release for characters that bounce; the caller jiggles the body. */
  takeBounce() { const b = this.bounce; this.bounce = false; return !!b; }

  /**
   * @param t       seconds
   * @param dt      seconds since the last update
   * @param depth   how squished it is right now, 0..1
   * @param pointer [x, y] in units of R relative to the face, or null (for `follow`)
   * @returns       { eyes, mouth, lid, tilt, look, blush }
   */
  update(t, dt, depth, pointer = null) {
    const d = this.def;
    this.peak = Math.max(this.peak, depth);
    let expr;
    if (depth > HARD && d.hard) expr = d.hard;
    else if (depth > PRESSED) expr = d.press;
    else if (this.reaction && t < this.reaction.until) expr = this.reaction.expr;
    else { this.reaction = null; expr = this.#idle(t); }

    // smoothing toward the target (instant with reduced motion)
    const k = this.still ? 1 : 1 - Math.exp(-dt * 10);
    let look = expr.look ?? [0, 0];
    if (d.quirk === 'follow' && pointer && depth <= PRESSED) look = clampLook(pointer);
    if (d.quirk === 'shy' && this.reaction && this.touchSide) look = [-this.touchSide * 0.8, 0.3];
    this.look = this.look.map((v, i) => lerp(v, look[i], k));
    this.lid = lerp(this.lid, expr.lid ?? 0, k);
    this.blush = lerp(this.blush, expr.blush ?? 1, k);

    // blinking (open eyes only, never during a squish)
    let lid = this.lid;
    if (!this.still && depth <= PRESSED) {
      if (!this.nextBlink) this.nextBlink = t + this.#between(BLINK_EVERY);
      if (t >= this.nextBlink) { this.blinkUntil = t + BLINK_FOR; this.nextBlink = t + this.#between(BLINK_EVERY); }
      if (t < this.blinkUntil) lid = 1;
    }
    return { eyes: expr.eyes, mouth: expr.mouth, lid, tilt: expr.tilt ?? 0, look: this.look, blush: this.blush };
  }

  #idle(t) {
    const d = this.def;
    switch (d.quirk) {
      case 'doze':
        if (t < this.wokeUntil) return { eyes: 'wide', mouth: 'o' };
        if (!this.still && t - this.lastTouch > DOZE_AFTER) this.asleep = true;
        return this.asleep ? { eyes: 'closed', mouth: 'tiny' } : d.idle;
      case 'warm':
        return this.squishes >= WARM_AFTER ? { eyes: 'open', lid: 0.25, mouth: 'smile', blush: 1.3 } : d.idle;
      case 'glance':
        if (this.still) return d.idle;
        if (t >= this.nextGlance) { this.glanceSide = -this.glanceSide; this.nextGlance = t + this.#between([2, 4]); }
        return { ...d.idle, look: [0.6 * this.glanceSide, 0] };
      case 'drift':
        if (this.still) return d.idle;
        return { ...d.idle, look: [Math.sin(t * 0.35) * 0.6, -0.5 + Math.sin(t * 0.23) * 0.2] };
      default:
        return d.idle;
    }
  }

  #between([a, b]) { return a + this.random() * (b - a); }

  /** How Crusty is feeling: 0 grumpy … 1 won over. For the profile. */
  get warmth() { return Math.min(1, this.squishes / WARM_AFTER); }
}

export function clampLook([x, y]) {
  const len = Math.hypot(x, y);
  return len > 1 ? [x / len, y / len] : [x, y];
}
