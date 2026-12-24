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
 */
export const BODY3D = {
  mochi:  { depth: 0.80, round: 0.50, sheen: 0.55, grain: 0.55, pores: 46, glow: 0.30 },
  butter: { depth: 0.62, round: 0.24, sheen: 0.10, grain: 0.40, pores: 34, glow: 0.22 },
  bun:    { depth: 0.80, round: 0.46, sheen: 0.10, grain: 1.00, pores: 30, glow: 0.10 },
  donut:  { depth: 0.40, round: 0.50, sheen: 0.05, grain: 0.90, pores: 40, glow: 0.14 },
  paw:    { depth: 0.66, round: 0.44, sheen: 0.60, grain: 0.60, pores: 50, glow: 0.24 },
  berry:  { depth: 0.80, round: 0.50, sheen: 0.00, grain: 0.35, pores: 24, glow: 0.26 },
  cube:   { depth: 0.80, round: 0.20, sheen: 0.10, grain: 0.35, pores: 44, glow: 0.26 },
  heart:  { depth: 0.66, round: 0.50, sheen: 0.20, grain: 0.35, pores: 44, glow: 0.28 },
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
