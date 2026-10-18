import { TAU, rnd } from '../core/math.js';
import { FIXED } from '../config/palette.js';

/**
 * Surface details generated once, in polar coordinates (t = angle, r = 0..1 of the
 * outline) so they ride along with the deformation instead of sliding across it.
 */
const make = (count, fn) => Array.from({ length: count }, fn);
const disc = (max = 1) => Math.sqrt(Math.random()) * max; // uniform over a disc

export const TEXTURES = {
  beads: make(170, () => ({ t: Math.random() * TAU, r: disc(0.9), s: rnd(0.028, 0.055), d: rnd(-14, 14) })),
  sugar: make(260, () => ({ t: Math.random() * TAU, r: disc(0.93), s: rnd(0.005, 0.013), tw: Math.random() * TAU })),
  jellyBubbles: make(14, () => ({ t: Math.random() * TAU, r: disc(0.75), s: rnd(0.015, 0.05) })),
  flour: make(90, () => ({ t: Math.random() * TAU, r: disc(0.95), s: rnd(0.006, 0.016) })),
  sprinkles: make(46, () => ({
    t: Math.random() * TAU, r: rnd(0.48, 0.8), a: Math.random() * Math.PI,
    c: FIXED.sprinkles[Math.floor(Math.random() * FIXED.sprinkles.length)],
  })),
  sesame: make(14, () => [rnd(-0.6, 0.6), rnd(-0.72, -0.3), rnd(-0.6, 0.6)]),
  // strawberry seeds sit on a staggered grid (in units of R)
  seeds: (() => {
    const out = [];
    for (let y = -0.55; y < 0.85; y += 0.2) {
      for (let x = -0.8; x < 0.85; x += 0.22) {
        out.push([x + (Math.round(y * 5) % 2 ? 0.11 : 0) + rnd(-0.03, 0.03), y + rnd(-0.03, 0.03)]);
      }
    }
    return out;
  })(),
};
