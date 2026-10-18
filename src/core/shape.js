import { TAU } from './math.js';

/** Number of points around the squishy's outline. */
export const SHAPE_RES = 96;

/** Parametric outlines, each returning [x, y] for t in [0, 2π). */
const CURVES = {
  heart: () => (t) => [
    16 * Math.sin(t) ** 3,
    -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 1.2,
  ],
  berry: () => (t) => {
    const c = Math.cos(t), s = Math.sin(t);
    const k = 0.92 + 0.32 * Math.max(0, s) ** 5 - 0.07 * Math.max(0, -s) ** 2;
    return [c * k * (1 - 0.12 * Math.max(0, s)), s * k];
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
  for (let i = 0; i < samples; i++) {
    const [x, y] = curve((i / samples) * TAU);
    const j = Math.round(((Math.atan2(y, x) / TAU) * n + n) % n) % n;
    r[j] = Math.max(r[j], Math.hypot(x, y));
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < n; i++) if (!r[i]) r[i] = (r[(i + n - 1) % n] + r[(i + 1) % n]) / 2;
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
