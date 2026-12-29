/**
 * Fillings: what's inside the squishy. Each one is a sound recipe plus a feel.
 *
 * Crunch grains (used when `crunch` > 0):
 *   crunch      grains per unit of squeeze work
 *   fr, q, dur  bandpass frequency range (Hz), Q range, grain length range (s)
 *   cl, gap     grains per cluster [min, max] and spacing between them (s)
 *   cg          grain gain
 *   wear        how much each crack wears the coating down; minCoat is the floor
 *   settle      after-release crackle as the coating settles
 * Wet layers:
 *   sq, sqF, sqQ    continuous squelch gain, center frequency, resonance
 *   bub, bf, bRise, bd   bubble rate, start freq range, pitch rise ratio, length range
 *   pop             suction pop on release
 * Feel:
 *   k, z        spring stiffness and damping ratio
 *   give        how quickly a press sinks in
 *   spread      how much the body widens under pressure
 *   gloss, soft highlight strength, dent size
 *   crush       how much the body crumples and breaks under a finger (0..1; wet fillings: none)
 *   settleDown  extra damping, so crunchy things crumple and stay instead of wobbling
 *   tex, wave   surface texture and the icon on its card
 */
export const FILLINGS = {
  wax: {
    name: 'Wax coat', desc: 'crisp crackle', wave: 'crackle', tex: 'wax',
    crush: 0.9, settleDown: 2.0,
    crunch: 7, fr: [1900, 7600], q: [0.8, 3], dur: [0.004, 0.016], cl: [3, 9], gap: 0.006, cg: 3.2,
    wear: 0.0012, minCoat: 0.16, settle: 1,
    sq: 0.16, sqF: 420, sqQ: 2, bub: 0,
    k: 520, z: 0.5, give: 5, spread: 1, gloss: 0.38, soft: 0.8,
  },
  floam: {
    name: 'Floam', desc: 'bead pops', wave: 'ticks', tex: 'beads',
    crush: 0.65, settleDown: 2.2,
    crunch: 11, fr: [2800, 9500], q: [1.5, 6], dur: [0.002, 0.006], cl: [1, 3], gap: 0.012, cg: 4.2,
    wear: 0, minCoat: 1,
    sq: 0.22, sqF: 700, sqQ: 3, bub: 0,
    k: 420, z: 0.38, give: 6, spread: 1, gloss: 0.25, soft: 0.9,
  },
  sugar: {
    name: 'Sugar scrub', desc: 'gritty crunch', wave: 'grit', tex: 'sugar',
    crush: 1, settleDown: 2.0,
    crunch: 9, fr: [900, 4800], q: [0.6, 2], dur: [0.008, 0.03], cl: [2, 6], gap: 0.009, cg: 2.6,
    wear: 0.0008, minCoat: 0.3, settle: 0.5,
    sq: 0.25, sqF: 350, sqQ: 1.4, bub: 0,
    k: 480, z: 0.5, give: 4, spread: 0.9, gloss: 0.15, soft: 0.75,
  },
  vaseline: {
    name: 'Vaseline', desc: 'wet squelch', wave: 'wet', tex: 'gloss',
    crunch: 0, wear: 0, minCoat: 1,
    sq: 1, sqF: 520, sqQ: 7, bub: 7, bf: [260, 800], bRise: 1.7, bd: [0.02, 0.06], pop: 1,
    k: 260, z: 0.16, give: 8, spread: 1.25, gloss: 1, soft: 1.2,
  },
  jelly: {
    name: 'Jelly', desc: 'bubbly slap', wave: 'bubbles', tex: 'jelly',
    crunch: 0, wear: 0, minCoat: 1,
    sq: 0.6, sqF: 900, sqQ: 5, bub: 5, bf: [600, 1600], bRise: 1.5, bd: [0.012, 0.035], pop: 0.7,
    k: 300, z: 0.12, give: 9, spread: 1.15, gloss: 0.9, soft: 1.1,
  },
  butter: {
    name: 'Butter slime', desc: 'soft squish', wave: 'soft', tex: 'matte',
    crush: 0.28, settleDown: 1.4,
    crunch: 0.8, fr: [600, 1800], q: [0.5, 1.2], dur: [0.01, 0.04], cl: [1, 2], gap: 0.02, cg: 1.4,
    wear: 0, minCoat: 1,
    sq: 0.55, sqF: 260, sqQ: 1.6, bub: 1.2, bf: [180, 420], bRise: 1.4, bd: [0.03, 0.07],
    k: 340, z: 0.45, give: 3.5, spread: 1.15, gloss: 0.1, soft: 1,
  },
};

for (const [key, filling] of Object.entries(FILLINGS)) filling.key = key;

/** Bubble recipe used by juicy bodies (strawberry) when the filling has none of its own. */
export const JUICE = { bf: [480, 1300], bRise: 1.6, bd: [0.012, 0.04] };

export const DEFAULT_FILLING = 'butter';
