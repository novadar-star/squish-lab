/**
 * How each squishy and filling looks in realistic mode. Lengths are in units of R.
 *
 * Bodies
 *   depth  – how far the body bulges toward you
 *   round  – edge profile: 0.5 is a ball, lower is boxier
 *   sheen  – soft powdery rim light (0..1)
 *   grain  – strength of the fine surface texture
 *   pores  – size of that texture (higher = finer)
 *   glow   – how much light seems to pass through the body
 *
 *   shine  – a wet gloss of its own, whatever the filling
 *   stuff  – the fine detail: [scale, open bubbles, pulled strands, grain], see render3d/detail.js
 *
 * How it rests on the tray (all optional)
 *   lean   – tipped back onto its back or side, in radians
 *   turn   – turned to the side, in radians
 *   base   – extra flattening where it sits
 *   lift   – raised this far, in units of R (slime sits in its tub)
 *   back   – moved away from you, in stage units
 */
const SLIME = { depth: 1.12, round: 0.5, sheen: 0.12, grain: 0.35, pores: 26, glow: 0.24, lift: 0.40, shine: 0.55, stuff: [0.36, 0.62, 0.9, 0.35] };

/** The clear tub slime comes in, in units of R: radius at the rim and the foot, and its height. */
export const TUB = { rim: 1.03, foot: 0.90, high: 0.98 };

export const BODY3D = {
  honey:  SLIME,
  boba:   SLIME,
  kiwi:   SLIME,
  cookie: SLIME,
  bubble: SLIME,
  shake:  SLIME,
  glitter: SLIME,
  moon: SLIME, melon: SLIME, glaze: SLIME, lemon: SLIME, pancake: SLIME,
  mochi:  { depth: 0.80, round: 0.50, sheen: 0.55, grain: 0.55, pores: 46, glow: 0.30 },
  butter: { depth: 0.62, round: 0.24, sheen: 0.10, grain: 0.40, pores: 34, glow: 0.22 },
  bun:    { depth: 0.80, round: 0.46, sheen: 0.10, grain: 1.00, pores: 30, glow: 0.10, lean: 0.24, base: 0.10, stuff: [0.6, 0.45, 0.35, 1.2] },
  donut:  { depth: 0.40, round: 0.50, sheen: 0.05, grain: 0.90, pores: 40, glow: 0.14, lean: 1.02, back: 0.16, stuff: [0.7, 0.7, 0.2, 1.1] },
  paw:    { depth: 0.66, round: 0.44, sheen: 0.60, grain: 0.60, pores: 50, glow: 0.24, lean: 0.38, base: 0.04 },
  berry:  { depth: 0.80, round: 0.50, sheen: 0.00, grain: 0.35, pores: 24, glow: 0.26, lean: 0.98, turn: 0.32, back: 0.08 },
  cube:   { depth: 0.80, round: 0.20, sheen: 0.10, grain: 0.35, pores: 44, glow: 0.26, turn: 0.42 },
  heart:  { depth: 0.66, round: 0.50, sheen: 0.20, grain: 0.35, pores: 44, glow: 0.28, lean: 1.2, back: 0.32 },
};

/**
 * Fillings
 *   rough, coat – base roughness and clear gloss coat
 *   plates  – 1 when a brittle shell breaks into plates (wax)
 *   bits    – solid pieces on the surface: beads | crystals
 *   gel     – a thick wet film (vaseline)
 *   jelly   – see-through body with bubbles inside
 */
export const FILLING3D = {
  wax:      { rough: 0.42, coat: 0.45, plates: 1 },
  floam:    { rough: 0.62, coat: 0.10, bits: 'beads' },
  sugar:    { rough: 0.78, coat: 0.00, bits: 'crystals' },
  vaseline: { rough: 0.22, coat: 1.00, gel: 1 },
  jelly:    { rough: 0.16, coat: 1.00, jelly: 1 },
  butter:   { rough: 0.66, coat: 0.06 },
};
