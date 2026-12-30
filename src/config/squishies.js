/**
 * Squishy bodies: shape, how they move, and how their body colors the sound.
 *
 * shape   – see core/shape.js (`super` = superellipse, `heart`, `berry`)
 * rise    – how fast the squishy recovers after release (low = slow-rise foam)
 * k, z    – stiffness / damping multipliers applied on top of the filling's
 * deco    – which surface decoration renderer/decorations.js draws
 * hole    – optional hole radius as a fraction of R (donut)
 * start   – the filling it opens with, when it has a favorite
 * crush   – how much the body itself breaks under a finger (0..1), on top of any crunchy filling
 * face    – where the optional cute face sits, or null to disable it
 * size    – how big it is relative to the stage; smaller bodies also sound higher-pitched
 * finish  – surface shine, multiplied with the filling's gloss (powdery mochi < icing)
 * soft    – how deep a finger sinks in, multiplied with the filling's softness
 * jar     – slime only: it sits piled up in a clear tub. { label, ink } for the printed sticker; `under` = a second color at the bottom of the tub, `soft` = how gently it blends
 * toppings – slime only: what's pressed into the top (kinds and sizes: render3d/toppings.js)
 * second  – slime only: another color in it, { color, how }: `layer` fades to it lower down, `swirl` marbles it in, `cap` pours it over the top
 * crown   – extra height drawn above the outline (strawberry leaves), in units of R
 * peak    – height left above it in its small picker picture, when that needs more than `crown`
 * snd     – the body's sound:
 *   lp            tone cutoff (Hz), duller bodies get lower values
 *   pf, pq, pg    body resonance (peaking filter freq, Q, gain dB)
 *   sqMul         multiplier on the filling's squelch layer
 *   layer         signature voice: stretch | squeak | sigh | juice | knock | beat
 *   squeak        [low, high] Hz range for stretch/squeak voices
 *   skin          the surface's own crunch (crust, glaze, seeds), independent of the filling
 */
/** Every slime shares one body: thick and folded, slow to rise, heaped over the rim of its tub. */
const slime = (o) => ({
  size: 0.70, finish: 1.1, soft: 1.15, shape: { kind: 'mound' }, crown: 0.16,
  rise: 1.6, k: 0.95, z: 1.35, deco: 'slime', face: null, start: 'butter', crush: 0.7, ...o,
});

export const SQUISHIES = {
  honey: slime({
    name: 'Honey cube slime', desc: 'honeycomb snap', color: '#f6b23f',
    jar: { label: 'Honey Cube', ink: '#8a4a10' },
    toppings: [{ kind: 'chunk', count: 17, gap: 0.24, size: [0.13, 0.17], tints: ['#ffb21f', '#ffc53d', '#f79d12'], tilt: 0.5 }, { kind: 'crumb', count: 60, gap: 0.07, size: [0.016, 0.028], tints: ['#fff0a8', '#ffe07a'] }],
    snd: { lp: 5200, pf: 240, pq: 1.2, pg: 4, sqMul: 1.3, layer: 'sigh', skin: { name: 'Honeycomb', rate: 4, fr: [1600, 5200], q: [1, 3], dur: [0.006, 0.02], cl: [2, 6], gap: 0.008, cg: 2.6, wear: 0.0006, min: 0.55 } },
  }),
  boba: slime({
    name: 'Milk tea slime', desc: 'chewy boba pops', color: '#e0b48a',
    jar: { label: 'Milk Tea', ink: '#5b3820' },
    toppings: [{ kind: 'pearl', count: 46, gap: 0.15, size: [0.074, 0.09], tints: ['#2a1712', '#38201a'] }],
    snd: { lp: 4600, pf: 210, pq: 1.4, pg: 4, sqMul: 1.6, layer: 'juice', skin: { name: 'Boba', rate: 2.2, fr: [500, 1500], q: [4, 9], dur: [0.012, 0.03], cl: [1, 2], gap: 0.03, cg: 3, wear: 0, min: 1 } },
  }),
  kiwi: slime({
    name: 'Kiwi sorbet slime', desc: 'icy crunch', color: '#c3e08c',
    jar: { label: 'Kiwi Sorbet', ink: '#3f6b1f' },
    toppings: [{ kind: 'kiwi', count: 14, gap: 0.30, size: [0.165, 0.20], tints: ['#8cc63f'], tilt: 0.55 }, { kind: 'crumb', count: 70, gap: 0.07, size: [0.013, 0.024], tints: ['#ffffff', '#eef8d8'] }],
    snd: { lp: 8800, pf: 420, pq: 1.1, pg: 3, sqMul: 1.1, layer: 'juice', skin: { name: 'Ice', rate: 6, fr: [2800, 8800], q: [1, 4], dur: [0.003, 0.012], cl: [2, 5], gap: 0.006, cg: 2.4, wear: 0.0005, min: 0.55 } },
  }),
  cookie: slime({
    name: 'Cookie crumble slime', desc: 'biscuit crunch', color: '#f7f0e4',
    jar: { label: 'Cookie Crumble', ink: '#3b2a25' },
    toppings: [{ kind: 'cookie', count: 4, gap: 0.52, size: [0.25, 0.28], tints: ['#3b2723'], tilt: 0.9 }, { kind: 'crumb', count: 150, gap: 0.055, size: [0.018, 0.05], tints: ['#3b2723', '#4a322c', '#2b1c19'] }],
    snd: { lp: 6200, pf: 260, pq: 1, pg: 4, sqMul: 0.9, layer: 'sigh', skin: { name: 'Biscuit', rate: 6, fr: [900, 4200], q: [0.7, 2], dur: [0.008, 0.026], cl: [3, 7], gap: 0.008, cg: 2.8, wear: 0.0005, min: 0.6 } },
  }),
  bubble: slime({
    name: 'Bubble bath slime', desc: 'foam bead crackle', color: '#83cdf0',
    jar: { label: 'Bubble Bath', ink: '#1f5f86' },
    toppings: [{ kind: 'foam', count: 330, gap: 0.072, size: [0.030, 0.062], tints: ['#ffffff', '#ffffff', '#dff3fd', '#a9dcf5'] }],
    snd: { lp: 9000, pf: 520, pq: 1.6, pg: 3, sqMul: 1, layer: 'stretch', squeak: [420, 820], skin: { name: 'Foam', rate: 8, fr: [2600, 9200], q: [2, 7], dur: [0.002, 0.007], cl: [1, 4], gap: 0.010, cg: 3.2, wear: 0, min: 1 } },
  }),
  shake: slime({
    name: 'Strawberry milk slime', desc: 'sugar heart crunch', color: '#f9aec2',
    jar: { label: 'Strawberry Milk', ink: '#a8304f' },
    toppings: [{ kind: 'love', count: 20, gap: 0.24, size: [0.085, 0.115], tints: ['#e8405e', '#ffffff', '#f4708b'], tilt: 0.35 }, { kind: 'pearl', count: 26, gap: 0.14, size: [0.030, 0.045], tints: ['#ffffff', '#ffd9e2'] }],
    snd: { lp: 7200, pf: 360, pq: 1.2, pg: 3, sqMul: 1.3, layer: 'juice', skin: { name: 'Sugar', rate: 5, fr: [2400, 7600], q: [1, 4], dur: [0.004, 0.012], cl: [2, 5], gap: 0.008, cg: 2.4, wear: 0.0005, min: 0.55 } },
  }),
  glitter: slime({
    name: 'Blueberry glitter slime', desc: 'sparkly jelly crunch', color: '#4f9bea', start: 'jelly',
    jar: { label: 'Blueberry Glitter', ink: '#1d4f94' },
    toppings: [{ kind: 'chunk', count: 12, gap: 0.27, size: [0.12, 0.16], tints: ['#7fc0ff', '#a9d8ff', '#5aa6f5'], tilt: 0.5 }, { kind: 'pearl', count: 30, gap: 0.13, size: [0.028, 0.048], tints: ['#ffffff', '#d9ecff', '#e3dcff'] }],
    snd: { lp: 8600, pf: 460, pq: 1.4, pg: 3, sqMul: 1.4, layer: 'juice', skin: { name: 'Glitter', rate: 6, fr: [3200, 9400], q: [2, 6], dur: [0.002, 0.009], cl: [2, 6], gap: 0.006, cg: 2.6, wear: 0.0004, min: 0.6 } },
  }),
  moon: slime({
    name: 'Starry night slime', desc: 'candy star snap', color: '#9a7be8', second: { color: '#4f7fe6', how: 'swirl' },
    jar: { label: 'Starry Night', ink: '#4a2f96', under: '#4f7fe6', soft: 0.5 },
    toppings: [{ kind: 'moon', spots: [[-0.10, 0.80, 0.62]], size: [0.25, 0.25], tints: ['#ffe07a'], turn: 0.5 }, { kind: 'star', count: 15, gap: 0.27, size: [0.10, 0.14], tints: ['#ffd84f', '#ffe689', '#fff3c4'], tilt: 0.3 }, { kind: 'pearl', count: 46, gap: 0.10, size: [0.020, 0.038], tints: ['#ffffff', '#bfe3ff', '#ffc4ec'] }],
    snd: { lp: 8800, pf: 480, pq: 1.5, pg: 3, sqMul: 1.2, layer: 'juice', skin: { name: 'Candy star', rate: 4, fr: [3000, 9000], q: [3, 8], dur: [0.004, 0.014], cl: [1, 4], gap: 0.010, cg: 2.8, wear: 0.0004, min: 0.6 } },
  }),
  melon: slime({
    name: 'Watermelon slime', desc: 'juicy cube crunch', color: '#f98a9c', peak: 0.7,
    jar: { label: 'Watermelon', ink: '#2f6b35', under: '#8fd98a', soft: 0.06 },
    toppings: [{ kind: 'wedge', spots: [[0.12, 0.86, 0.50]], size: [0.46, 0.46], tints: ['#f2485f'], face: [0.16, 0.22, 0.96] }, { kind: 'chunk', count: 20, gap: 0.24, size: [0.12, 0.16], tints: ['#ffd3da', '#ffb0be', '#fff0f0'], tilt: 0.5 }, { kind: 'crumb', count: 60, gap: 0.09, size: [0.016, 0.026], tints: ['#2b1d1c', '#3a2624', '#fff4f4'] }],
    snd: { lp: 7800, pf: 400, pq: 1.3, pg: 3, sqMul: 1.6, layer: 'juice', skin: { name: 'Melon', rate: 5, fr: [1800, 6400], q: [1, 3], dur: [0.006, 0.018], cl: [2, 6], gap: 0.008, cg: 2.8, wear: 0.0005, min: 0.55 } },
  }),
  glaze: slime({
    name: 'Sprinkle donut slime', desc: 'glaze and sprinkle snap', color: '#fbd3da', crown: 0.5, peak: 1.2,
    jar: { label: 'Sprinkle Donut', ink: '#a3376a', under: '#fffaf2', soft: 0.05 },
    toppings: [{ kind: 'ring', spots: [[0, 0.96, 0.28]], size: [0.70, 0.70], tints: ['#f06bb0'], face: [0.03, 0.87, 0.49] }, { kind: 'pearl', count: 34, gap: 0.12, size: [0.022, 0.036], tints: ['#7ad0ff', '#ffd85e', '#ffffff', '#c79bff'] }],
    snd: { lp: 7600, pf: 520, pq: 1.6, pg: 4, sqMul: 1, layer: 'sigh', skin: { name: 'Glaze', rate: 5, fr: [3400, 9400], q: [2, 6], dur: [0.003, 0.010], cl: [2, 6], gap: 0.006, cg: 2.6, wear: 0.0005, min: 0.55 } },
  }),
  lemon: slime({
    name: 'Berry lemonade slime', desc: 'fizzy seed crackle', color: '#f2566a', start: 'jelly', second: { color: '#ffc93c', how: 'layer' },
    jar: { label: 'Berry Lemonade', ink: '#a8323f', under: '#ffcf3a', soft: 0.5 },
    toppings: [{ kind: 'lemon', count: 5, gap: 0.50, size: [0.19, 0.22], tints: ['#ffe04a'], tilt: 0.5 }, { kind: 'crumb', count: 110, gap: 0.075, size: [0.012, 0.020], tints: ['#fff0b8', '#ffe07a'] }],
    snd: { lp: 9000, pf: 440, pq: 1.3, pg: 3, sqMul: 1.6, layer: 'juice', skin: { name: 'Fizz', rate: 9, fr: [3600, 9800], q: [2, 7], dur: [0.002, 0.006], cl: [1, 4], gap: 0.008, cg: 2.4, wear: 0, min: 1 } },
  }),
  pancake: slime({
    name: 'Caramel pancake slime', desc: 'caramel top crack', color: '#f8e2b8', peak: 0.5, second: { color: '#b85a14', how: 'cap' },
    jar: { label: 'Caramel Pancake', ink: '#7c4212' },
    toppings: [{ kind: 'raspberry', spots: [[-0.16, 0.86, 0.50]], size: [0.15, 0.15], tints: ['#cf2946'] }, { kind: 'blueberry', spots: [[0.14, 0.84, 0.54], [0.02, 0.95, 0.24], [0.24, 0.93, 0.20]], size: [0.11, 0.13], tints: ['#3f4f9e', '#354389'] }, { kind: 'crumb', count: 60, gap: 0.10, size: [0.018, 0.034], tints: ['#e8a552', '#f6d9a0'] }],
    snd: { lp: 5600, pf: 250, pq: 1.1, pg: 4, sqMul: 1.1, layer: 'sigh', skin: { name: 'Caramel', rate: 4, fr: [2000, 7200], q: [2, 5], dur: [0.004, 0.016], cl: [2, 6], gap: 0.008, cg: 2.8, wear: 0.0006, min: 0.55 } },
  }),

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

export const DEFAULT_SQUISHY = 'honey';
