import { TAU } from './math.js';

/** Number of points around the squishy's outline. */
export const SHAPE_RES = 96;

/** Parametric outlines, each returning [x, y] for t in [0, 2π). */
const CURVES = {
  heart: () => (t) => [
    16 * Math.sin(t) ** 3,
    -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.4,
  ],
  berry: () => (t) => {
    const c = Math.cos(t), s = Math.sin(t);
    const k = 0.92 + 0.32 * Math.max(0, s) ** 5 - 0.07 * Math.max(0, -s) ** 2;
    return [c * k * (1 - 0.12 * Math.max(0, s)), s * k];
  },
  // a heap of slime: wide and flat underneath, drawn up toward the top
  mound: () => (t) => {
    const c = Math.cos(t), s = Math.sin(t), high = Math.max(0, -s);
    return [c * (1.08 - 0.20 * high ** 1.5), s < 0 ? s * 0.98 : s * 0.72];
  },
  // superellipse: n = 2 is an ellipse, higher n gets boxier
  super: ({ ax, ay, n }) => {
    const e = 2 / n;
    return (t) => {
      const c = Math.cos(t), s = Math.sin(t);
      return [ax * Math.sign(c) * Math.abs(c) ** e, ay * Math.sign(s) * Math.abs(s) ** e];
    };
  },
};

/**
 * Converts a shape definition to a radius-per-angle table (polar form),
 * normalized so the mean radius is 1. Every squishy shares this representation,
 * which is what lets the physics and renderer stay shape-agnostic.
 */
export function makeShape(def, n = SHAPE_RES) {
  const curve = (CURVES[def.kind] || CURVES.super)(def);
  const r = new Float32Array(n);
  const samples = 6000;
  // Walk the curve and fill every angle it passes. Boxy curves race along their flat sides, so
  // neighboring samples can be many angles apart: interpolate the straight line between them.
  let [px, py] = curve(0);
  for (let i = 1; i <= samples; i++) {
    const [x, y] = curve((i / samples) * TAU);
    const from = (Math.atan2(py, px) / TAU) * n;
    let to = (Math.atan2(y, x) / TAU) * n;
    if (to - from > n / 2) to -= n; else if (from - to > n / 2) to += n;
    const lo = Math.ceil(Math.min(from, to)), hi = Math.floor(Math.max(from, to));
    for (let j = lo; j <= hi; j++) {
      const a = (j / n) * TAU, c = Math.cos(a), s = Math.sin(a), dx = x - px, dy = y - py;
      const den = c * dy - s * dx;
      const hit = Math.abs(den) < 1e-12 ? Math.hypot(x, y) : (px * dy - py * dx) / den; // ray meets segment
      const k = ((j % n) + n) % n;
      r[k] = Math.max(r[k], hit);
    }
    px = x; py = y;
  }
  let mean = 0;
  for (const v of r) mean += v;
  mean /= n;
  for (let i = 0; i < n; i++) r[i] /= mean;
  return r;
}

/** Linearly interpolated value of a per-angle table at angle t. */
export function radiusAt(table, t) {
  const n = table.length;
  const fi = ((t / TAU) * n + n) % n;
  const i0 = Math.floor(fi) % n;
  const f = fi - Math.floor(fi);
  return table[i0] * (1 - f) + table[(i0 + 1) % n] * f;
}
