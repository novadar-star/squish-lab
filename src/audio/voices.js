import { rnd } from '../core/math.js';

/**
 * Named sounds built from the engine's primitives. Each takes the engine first
 * and reads the current squishy/filling from the arguments, never from globals.
 */

export function thump(engine, type, t, amp) {
  const f = type.snd.thumpF;
  engine.tone(t, rnd(110, 150) * f, 52 * f, amp, 0.09);
}

/** The filling's crack: a grain cluster plus a little weight underneath. */
export function crack(engine, { filling, type }, intensity, t0 = engine.now) {
  if (!filling.fr) return;
  engine.burst(intensity, filling, t0);
  if (filling.thump) thump(engine, type, t0, intensity * filling.thump);
}

/** A rising-pitch bubble, the classic wet "plip". */
export function bubble(engine, recipe, intensity) {
  if (!recipe?.bf) return;
  const t = engine.now + rnd(0, 0.02);
  const f = rnd(recipe.bf[0], recipe.bf[1]);
  engine.tone(t, f, f * recipe.bRise, 0.35 * intensity, rnd(recipe.bd[0], recipe.bd[1]));
}

/** Hollow wooden knock for the dice cube. */
export function knock(engine, intensity) {
  const t = engine.now;
  engine.burst(intensity * 0.8, { fr: [900, 1500], q: [6, 10], dur: [0.03, 0.06], cl: [1, 1], gap: 0.01, cg: 4 }, t);
  engine.tone(t, rnd(640, 760), rnd(560, 620), 0.35 * intensity, 0.07);
}

/** Toy squeak chirp for squeaky bodies. */
export function chirp(engine, type, intensity) {
  const [lo, hi] = type.snd.squeak;
  engine.tone(engine.now, lo * 1.1, hi * 1.3, 0.16 * intensity, 0.12, 'triangle');
}

/** Lub-dub. */
export function heartbeat(engine, intensity) {
  const t = engine.now;
  engine.tone(t, 72, 48, 0.55 * intensity, 0.13);
  engine.tone(t + 0.2, 64, 44, 0.38 * intensity, 0.15);
}

/** Everything that happens the instant a press lands. */
export function onPress(engine, { type }) {
  if (type.snd.layer === 'knock') knock(engine, 0.8);
  if (type.snd.layer === 'squeak') chirp(engine, type, 0.9);
}

/** Everything that happens as a press lets go. */
export function onRelease(engine, squishy, depth) {
  const { filling, type, wear } = squishy;
  const t = engine.now;
  if (filling.pop && depth > 0.25) {
    engine.tone(t, rnd(160, 240), rnd(520, 700), 0.5 * filling.pop * depth, 0.07);
    for (let i = 0; i < 3; i++) setTimeout(() => bubble(engine, filling, 0.5), rnd(20, 160));
  }
  if (type.snd.layer === 'knock' && depth > 0.15) setTimeout(() => knock(engine, 0.45 * depth), rnd(40, 70));
  if (type.snd.layer === 'squeak' && depth > 0.3) chirp(engine, type, 0.5 * depth);
  // a crunchy coat keeps settling for a moment after you let go
  if (filling.settle && wear.coat > filling.minCoat + 0.02) {
    const count = Math.round(3 + 4 * wear.coat * filling.settle);
    for (let i = 0; i < count; i++) crack(engine, squishy, rnd(0.08, 0.25) * wear.coat, t + rnd(0.04, 0.45));
  }
}
