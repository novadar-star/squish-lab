/**
 * Squishy bodies: shape, how they move, and how their body colors the sound.
 *
 * shape   – see core/shape.js (`super` = superellipse, `heart`, `berry`)
 * rise    – how fast the squishy recovers after release (low = slow-rise foam)
 * k, z    – stiffness / damping multipliers applied on top of the filling's
 * deco    – which surface decoration renderer/decorations.js draws
 * hole    – optional hole radius as a fraction of R (donut)
 * face    – where the optional cute face sits, or null to disable it
 * size    – how big it is relative to the stage; smaller bodies also sound higher-pitched
 * finish  – surface shine, multiplied with the filling's gloss (powdery mochi < icing)
 * soft    – how deep a finger sinks in, multiplied with the filling's softness
 * crown   – extra height drawn above the outline (strawberry leaves), in units of R
 * snd     – the body's sound:
 *   lp            tone cutoff (Hz), duller bodies get lower values
 *   pf, pq, pg    body resonance (peaking filter freq, Q, gain dB)
 *   sqMul         multiplier on the filling's squelch layer
 *   layer         signature voice: stretch | squeak | sigh | juice | knock | beat
 *   squeak        [low, high] Hz range for stretch/squeak voices
 *   skin          the surface's own crunch (crust, glaze, seeds), independent of the filling
 */
export const SQUISHIES = {
  mochi: {
    name: 'Mochi', desc: 'stretchy squeak', color: '#f7c6d4',
    size: 0.92, finish: 0.5, soft: 1.1,
    shape: { kind: 'super', ax: 1.08, ay: 0.94, n: 2 },
    rise: 14, k: 0.8, z: 0.7, deco: 'flour', face: { y: -0.02, s: 1 },
    snd: { lp: 6500, pf: 300, pq: 1.2, pg: 4, sqMul: 1, layer: 'stretch', squeak: [380, 720] },
  },
  butter: {
    name: 'Butter block', desc: 'airy sigh', color: '#fbe39a',
    size: 1.0, finish: 0.55, soft: 1.0,
    shape: { kind: 'super', ax: 1.5, ay: 0.8, n: 5 },
    rise: 2.2, k: 1.05, z: 1.4, deco: 'butter', face: { y: -0.3, s: 0.8 },
    snd: { lp: 3000, pf: 170, pq: 1, pg: 5, sqMul: 0.8, layer: 'sigh' },
  },
  bun: {
    name: 'Slow-rise bun', desc: 'crusty breath', color: '#e7b277',
    size: 1.05, finish: 0.3, soft: 1.15,
    shape: { kind: 'super', ax: 1.25, ay: 0.9, n: 2.3 },
    rise: 1, k: 1, z: 1.5, deco: 'bun', face: { y: 0.05, s: 0.9 },
    snd: {
      lp: 4200, pf: 230, pq: 1.1, pg: 4, sqMul: 0.9, layer: 'sigh',
      skin: { name: 'Crust', rate: 3, fr: [1500, 4500], q: [0.7, 2], dur: [0.006, 0.02], cl: [1, 3], gap: 0.01, cg: 1.6, wear: 0.002, min: 0.35 },
    },
  },
  donut: {
    name: 'Donut', desc: 'glaze shatter', color: '#f39bc0',
    size: 0.95, finish: 1.2, soft: 0.9,
    shape: { kind: 'super', ax: 1, ay: 1, n: 2 },
    rise: 9, k: 1, z: 1, deco: 'donut', hole: 0.3, face: { y: -0.6, s: 0.55 },
    snd: {
      lp: 8500, pf: 850, pq: 3, pg: 5, sqMul: 1, layer: null,
      skin: { name: 'Glaze', rate: 5, fr: [4000, 10000], q: [2, 6], dur: [0.002, 0.008], cl: [2, 5], gap: 0.004, cg: 2.4, wear: 0.003, min: 0.12 },
    },
  },
  paw: {
    name: 'Cat paw', desc: 'squeaky', color: '#f4ede6',
    size: 0.82, finish: 0.7, soft: 1.05,
    shape: { kind: 'super', ax: 1, ay: 0.96, n: 2.2 },
    rise: 10, k: 0.85, z: 0.8, deco: 'paw', face: null,
    snd: { lp: 6000, pf: 650, pq: 1.6, pg: 3, sqMul: 0.9, layer: 'squeak', squeak: [850, 1500] },
  },
  berry: {
    name: 'Strawberry', desc: 'juicy, seedy', color: '#e9455a',
    size: 0.88, finish: 1.15, soft: 0.95,
    shape: { kind: 'berry' }, crown: 0.32,
    rise: 8, k: 1, z: 1, deco: 'berry', face: { y: -0.1, s: 0.85 },
    snd: {
      lp: 7000, pf: 520, pq: 2, pg: 3, sqMul: 1.7, layer: 'juice',
      skin: { name: 'Seeds', rate: 4, fr: [3000, 7000], q: [3, 8], dur: [0.001, 0.004], cl: [1, 2], gap: 0.01, cg: 2, wear: 0, min: 1 },
    },
  },
  cube: {
    name: 'Dice cube', desc: 'hollow knock', color: '#9fd8f2',
    size: 0.78, finish: 0.95, soft: 0.75,
    shape: { kind: 'super', ax: 1, ay: 1, n: 6 },
    rise: 10, k: 1.15, z: 1, deco: 'cube', face: null,
    snd: { lp: 9500, pf: 1250, pq: 4.5, pg: 7, sqMul: 0.7, layer: 'knock' },
  },
  heart: {
    name: 'Heart', desc: 'heartbeat', color: '#f7a8c4',
    size: 0.86, finish: 0.85, soft: 1.0,
    shape: { kind: 'heart' },
    rise: 10, k: 1, z: 1, deco: null, face: { y: -0.08, s: 0.9 },
    snd: { lp: 7000, pf: 380, pq: 1, pg: 2, sqMul: 1, layer: 'beat' },
  },
};

for (const [key, type] of Object.entries(SQUISHIES)) type.key = key;

export const DEFAULT_SQUISHY = 'mochi';
