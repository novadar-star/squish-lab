/**
 * A character's face over time: what it shows at rest, while squished, right after a squish,
 * plus its quirks. Pure logic (time in seconds is passed in), so it's unit-tested;
 * render/expression.js draws whatever `update` returns.
 *
 * Whenever a quirk happens, Mood records an event (`takeEvents`): the quirk id from the roster.
 * The page voices it, plays any body motion, and marks it as seen in the collection.
 *
 * With no character it reproduces the plain face: open eyes that squint, a smile that opens.
 */
const HARD = 0.75;           // depth that counts as a hard squish
const PRESSED = 0.35;
const PULLED = 0.10;         // two fingers have clearly stretched or squeezed it
const DOZE_AFTER = 8;        // seconds alone before Pip falls asleep
const GAZE_AFTER = 3;        // seconds alone before Bao's drifting gaze counts as seen
const DREAM_AFTER = 15;      // seconds alone before Bao daydreams
const PEEK_AFTER = 6;        // seconds alone before Pom peeks
const PEEK_FOR = 1.4;
const FIDGET_EVERY = [6, 10];// seconds between Sprinkle's wriggles while left alone
const FIDGET_FOR = 0.7;
const WARM_AFTER = 12;       // squishes before Crusty softens
const GIDDY_SQUISHES = 10;   // this many squishes…
const GIDDY_WINDOW = 4;      // …within this many seconds make Wobble giddy
const GIDDY_FOR = 2.5;
const FOLLOW_SEEN = 0.6;     // seconds of eyes-following before it counts as seen
const BLINK_EVERY = [3, 6];  // seconds between blinks
const BLINK_FOR = 0.13;

const PLAIN = {
  idle: { eyes: 'open', mouth: 'smile' },
  press: { eyes: 'squint', mouth: 'smile' },
  hard: { eyes: 'squint', mouth: 'o' },
  release: null,
};

/** Events a character emits the instant a press lands. */
const ON_PRESS = { sprinkle: 'tongue', berrice: 'gasp', pom: 'blush', pat: 'oh' };

const lerp = (a, b, k) => a + (b - a) * k;

export class Mood {
  /**
   * @param character  roster entry, or null for a plain squishy
   * @param random     injectable for tests
   * @param still      reduced motion: no blinking, wandering or drifting eyes (quirks still happen)
   */
  constructor(character, { random = Math.random, still = false } = {}) {
    this.character = character;
    this.id = character?.id ?? null;
    this.def = character ?? PLAIN;
    this.random = random;
    this.still = still;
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
    this.events = [];
    this.alone = new Set();      // once-per-idle-stretch events already emitted (gaze, dream, peek)
    this.peekUntil = 0;
    this.nextFidget = 0;
    this.fidgetUntil = 0;
    this.presses = [];           // recent press times (Wobble)
    this.giddyUntil = 0;
    this.followFor = 0;
    this.followSeen = false;
    // smoothed values so eyes and lids glide instead of snapping
    this.lid = this.def.idle.lid ?? 0;
    this.look = [...(this.def.idle.look ?? [0, 0])];
    this.blush = this.def.idle.blush ?? 1;
  }

  #emit(id) { if (this.id) this.events.push(id); }

  /** Quirk ids that happened since the last call. */
  takeEvents() { const e = this.events; this.events = []; return e; }

  press(t, x = 0) {
    this.squishes++;
    this.lastTouch = t;
    this.touchSide = Math.sign(x) || this.touchSide;
    this.peak = 0;
    this.reaction = null;
    this.alone.clear();
    this.peekUntil = 0;
    this.fidgetUntil = 0;
    this.nextFidget = 0;
    if (this.asleep) { this.asleep = false; this.wokeUntil = t + 0.9; this.#emit('startle'); }
    const on = ON_PRESS[this.id];
    if (on) this.#emit(on);
    if (this.id === 'crusty') this.#emit(this.squishes === WARM_AFTER ? 'warm' : this.squishes < WARM_AFTER ? 'frown' : 'purr');
    if (this.id === 'wobble') {
      this.presses = [...this.presses.filter((p) => t - p < GIDDY_WINDOW), t];
      if (this.presses.length >= GIDDY_SQUISHES && t >= this.giddyUntil) {
        this.giddyUntil = t + GIDDY_FOR;
        this.presses = [];
        this.#emit('giddy');
      }
    }
  }

  /** @param stillHeld true when another finger is still pressing */
  release(t, stillHeld = false) {
    this.lastTouch = t;
    if (stillHeld) return;
    const hard = this.peak >= HARD && this.def.afterHard;
    const after = hard ? this.def.afterHard : this.def.release;
    if (after) this.reaction = { expr: after[0], until: t + after[1] / 1000 };
    this.bounce = this.def.quirk === 'bounce';
    this.peak = 0;
    const id = this.id;
    if (hard) this.#emit('faint');
    if (id === 'pip') this.#emit('shut');
    if (id === 'bao') this.#emit('starry');
    if (id === 'sprinkle') this.#emit('wink');
    if (id === 'wobble') this.#emit('bounce');
    if (id === 'pom' && this.touchSide) this.#emit('away');
  }

  /** True once after a release for characters that bounce; the caller jiggles the body. */
  takeBounce() { const b = this.bounce; this.bounce = false; return !!b; }

  /** Wobble is giddy right now (the page bounces it harder). */
  giddy(t) { return t < this.giddyUntil; }

  /**
   * @param t       seconds
   * @param dt      seconds since the last update
   * @param depth   how squished it is right now, 0..1
   * @param pointer [x, y] in units of R relative to the face, or null (for `follow`)
   * @param stretch pulled long (+) or pushed together (-) by two fingers, about -0.4..0.4
   * @returns       { eyes, mouth, lid, tilt, look, blush }
   */
  update(t, dt, depth, pointer = null, stretch = 0) {
    const d = this.def;
    this.peak = Math.max(this.peak, depth);
    let expr;
    if (stretch > PULLED) expr = { eyes: 'wide', mouth: 'o' };
    else if (stretch < -PULLED) expr = { eyes: 'squint', mouth: d.press?.mouth ?? 'smile', blush: 1.5 };
    else if (depth > HARD && d.hard) expr = d.hard;
    else if (depth > PRESSED) expr = d.press;
    else if (this.reaction && t < this.reaction.until) expr = this.reaction.expr;
    else { this.reaction = null; expr = this.#idle(t); }
    if (t < this.giddyUntil && depth <= PRESSED) expr = { eyes: 'sparkle', mouth: 'grin', blush: 1.5 };

    // smoothing toward the target (instant with reduced motion)
    const k = this.still ? 1 : 1 - Math.exp(-dt * 10);
    let look = expr.look ?? [0, 0];
    if (d.quirk === 'follow' && pointer && depth <= PRESSED) {
      look = clampLook(pointer);
      this.followFor += dt;
      if (!this.followSeen && this.followFor >= FOLLOW_SEEN) { this.followSeen = true; this.#emit('follow'); }
    }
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

  /** Emits `id` once per stretch of being left alone. */
  #onceAlone(id) {
    if (this.alone.has(id)) return;
    this.alone.add(id);
    this.#emit(id);
  }

  #idle(t) {
    const d = this.def;
    const alone = t - this.lastTouch;
    switch (this.id) {
      case 'pip':
        if (t < this.wokeUntil) return { eyes: 'wide', mouth: 'o' };
        if (!this.asleep && alone > DOZE_AFTER) { this.asleep = true; this.#emit('doze'); }
        return this.asleep ? { eyes: 'closed', mouth: 'tiny' } : d.idle;
      case 'crusty':
        return this.squishes >= WARM_AFTER ? { eyes: 'open', lid: 0.25, mouth: 'smile', blush: 1.3 } : d.idle;
      case 'sprinkle': {
        if (!this.nextFidget) this.nextFidget = this.lastTouch + this.#between(FIDGET_EVERY);
        if (t >= this.nextFidget) {
          this.fidgetUntil = t + FIDGET_FOR;
          this.nextFidget = t + this.#between(FIDGET_EVERY);
          this.#emit('fidget');
        }
        if (t < this.fidgetUntil) return { eyes: ['happy', 'open'], mouth: 'tongue', look: [-0.6, 0] };
        if (this.still) return d.idle;
        if (t >= this.nextGlance) { this.glanceSide = -this.glanceSide; this.nextGlance = t + this.#between([2, 4]); }
        return { ...d.idle, look: [0.6 * this.glanceSide, 0] };
      }
      case 'bao':
        if (alone > DREAM_AFTER) { this.#onceAlone('dream'); return { eyes: 'closed', mouth: 'smile', look: [0, -0.4], blush: 1.3 }; }
        if (alone > GAZE_AFTER) this.#onceAlone('gaze');
        if (this.still) return d.idle;
        return { ...d.idle, look: [Math.sin(t * 0.35) * 0.6, -0.5 + Math.sin(t * 0.23) * 0.2] };
      case 'pom':
        if (alone > PEEK_AFTER && !this.alone.has('peek')) { this.#onceAlone('peek'); this.peekUntil = t + PEEK_FOR; }
        if (t < this.peekUntil) return { eyes: 'open', mouth: 'tiny', look: [0, -0.1], blush: 1.7 };
        return d.idle;
      default:
        return d.idle;
    }
  }

  #between([a, b]) { return a + this.random() * (b - a); }

  /** How Crusty is feeling: 0 grumpy … 1 won over. */
  get warmth() { return Math.min(1, this.squishes / WARM_AFTER); }
}

export function clampLook([x, y]) {
  const len = Math.hypot(x, y);
  return len > 1 ? [x / len, y / len] : [x, y];
}
