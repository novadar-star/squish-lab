import { TAU } from '../core/math.js';
import { radiusAt } from '../core/shape.js';
import { FIXED } from '../config/palette.js';
import { shade } from './color.js';

const SPREAD = 0.12;   // how much wider the body gets when fully squashed
const FLATTEN = 0.06;  // how much shorter it gets (it sits on a surface, so it flattens rather than inflates)
const PULL = 0.32;     // how strongly the surface under a finger is drawn toward it
const PULL_RADIUS = 0.26; // reach of that pull, as a fraction of the body radius

/**
 * The surface pull: art on the body (pads, seeds, face, sprinkles, beads) is drawn toward
 * each finger by a Gaussian falloff, so the surface visibly compresses where it's pressed.
 * Pure, so it can be unit-tested.
 */
/** How much smaller surface details look at a point: compressed under a finger, normal elsewhere. */
export function squeezeAt(q, pulls, sigma) {
  let k = 1;
  const s2 = 2 * sigma * sigma;
  for (const p of pulls) {
    const dx = q[0] - p.x, dy = q[1] - p.y;
    k -= Math.exp(-(dx * dx + dy * dy) / s2) * p.strength * 1.6;
  }
  return Math.max(0.35, k);
}

export function warpPoint(q, pulls, sigma) {
  let x = q[0], y = q[1];
  const s2 = 2 * sigma * sigma;
  for (const p of pulls) {
    const dx = q[0] - p.x, dy = q[1] - p.y;
    const w = Math.exp(-(dx * dx + dy * dy) / s2) * p.strength;
    x -= dx * w;
    y -= dy * w;
  }
  return [x, y];
}

/**
 * Everything one draw call needs, plus helpers that map shape-space points
 * through the current deformation. Passed to every drawing function so none
 * of them reach for globals.
 *
 * look: { cx, cy, toon, face, color, still } — `still` turns off idle breathing (reduced motion).
 */
export function createFrame(ctx, squishy, look, time) {
  const { type, filling } = squishy;
  const breath = look.still ? 1 : 1 + 0.008 * Math.sin(time * 1.7);
  const sq = squishy.squash;
  const sx = (1 + SPREAD * sq) * breath;           // wider…
  const sy = (1 - FLATTEN * sq) * breath;          // …and shorter when pressed
  const scale = (sx + sy) / 2;
  const R = squishy.R;
  // keep the bottom resting on the "floor" as it flattens
  const C = [look.cx + squishy.center.x, look.cy + squishy.center.y + R * (squishy.extent?.y ?? 1) * (1 - sy / breath) * 0.9];
  const Rs = R * scale;
  const holeR = type.hole ? Rs * type.hole * (1 - 0.15 * sq) : 0;
  const bodyHex = type.deco === 'donut' ? FIXED.dough : look.color;
  const soft = filling.soft * (type.soft ?? 1);

  const n = squishy.n, radii = new Float32Array(n), points = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    radii[i] = R * squishy.shape[i] * breath + squishy.offsets[i];
    points.push([C[0] + Math.cos(a) * radii[i] * (sx / breath), C[1] + Math.sin(a) * radii[i] * (sy / breath)]);
  }

  /** A rest-space point (pixels from the center, as stored on contacts) to canvas. */
  const toCanvas = (x, y) => [C[0] + x * sx, C[1] + y * sy];

  const pulls = [];
  for (const c of squishy.contacts.values()) {
    if (c.depth < 0.01) continue;
    const [x, y] = toCanvas(c.x, c.y);
    pulls.push({ x, y, strength: Math.min(0.85, Math.min(1, c.depth) * PULL * soft) });
  }
  const sigma = Rs * PULL_RADIUS * soft;
  const warp = (q) => (pulls.length ? warpPoint(q, pulls, sigma) : q);

  const f = {
    ctx, squishy, type, filling, time, scale, sx, sy, C, Rs, holeR, radii, points, toCanvas,
    toon: look.toon, face: look.face, mood: look.mood ?? null, color: look.color, still: !!look.still, bodyHex,
    gloss: Math.min(1, filling.gloss * (type.finish ?? 1)),   // surface shine: filling × body finish
    soft,                                                     // how big a dent looks

    /** Body color shifted in lightness. */
    col: (dl, alpha, ds) => shade(bodyHex, dl, alpha, ds),
    ink: () => shade(bodyHex, -55, 1, -10),

    /** Polar point (angle t, fraction r of the current outline) to canvas, pulled toward fingers. */
    polar(t, r) {
      const rr = radiusAt(radii, t);
      return warp([C[0] + Math.cos(t) * rr * r * (sx / breath), C[1] + Math.sin(t) * rr * r * (sy / breath)]);
    },
    /** Size factor for a detail drawn at canvas point q (smaller where it's being pressed). */
    squeeze(q) { return pulls.length ? squeezeAt(q, pulls, sigma) : 1; },
    /** Rest-shape point (in units of R) to canvas, following the deformation. */
    at(x, y) {
      const t = Math.atan2(y, x);
      return f.polar(t, Math.hypot(x, y) / radiusAt(squishy.shape, t));
    },
    /** True when a rest-shape point lies inside the outline (with margin). */
    inside(x, y, margin = 0.9) { return Math.hypot(x, y) <= radiusAt(squishy.shape, Math.atan2(y, x)) * margin; },

    dot(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = fill; ctx.fill(); },

    /** Outline path (with the donut hole as a counter-wound subpath). Use 'evenodd'. */
    outline() {
      ctx.beginPath();
      const a = points[n - 1], b = points[0];
      ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      for (let i = 0; i < n; i++) {
        const c = points[i], nx = points[(i + 1) % n];
        ctx.quadraticCurveTo(c[0], c[1], (c[0] + nx[0]) / 2, (c[1] + nx[1]) / 2);
      }
      ctx.closePath();
      if (holeR) { ctx.moveTo(C[0] + holeR, C[1]); ctx.arc(C[0], C[1], holeR, 0, TAU, true); ctx.closePath(); }
    },
  };
  return f;
}
