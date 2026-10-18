export const TAU = Math.PI * 2;

/** Uniform random number in [a, b). */
export const rnd = (a, b) => a + Math.random() * (b - a);

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
