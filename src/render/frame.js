import { TAU } from '../core/math.js';
import { radiusAt } from '../core/shape.js';
import { FIXED } from '../config/palette.js';
import { shade } from './color.js';

/**
 * Everything one draw call needs, plus helpers that map shape-space points
 * through the current deformation. Passed to every drawing function so none
 * of them reach for globals.
 */
export function createFrame(ctx, squishy, look, time) {
  const { type, filling } = squishy;
  const scale = (1 + 0.12 * squishy.squash) * (1 + 0.008 * Math.sin(time * 1.7)); // squash + idle breathing
  const R = squishy.R;
  const C = [look.cx + squishy.center.x, look.cy + squishy.center.y];
  const Rs = R * scale;
  const holeR = type.hole ? Rs * type.hole * (1 - 0.15 * squishy.squash) : 0;
  const bodyHex = type.deco === 'donut' ? FIXED.dough : look.color;

  const n = squishy.n, radii = new Float32Array(n), points = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    radii[i] = R * squishy.shape[i] * scale + squishy.offsets[i];
    points.push([C[0] + Math.cos(a) * radii[i], C[1] + Math.sin(a) * radii[i]]);
  }

  const f = {
    ctx, squishy, type, filling, time, scale, C, Rs, holeR, radii, points,
    toon: look.toon, face: look.face, color: look.color, bodyHex,
    gloss: Math.min(1, filling.gloss * (type.finish ?? 1)),   // surface shine: filling × body finish
    soft: filling.soft * (type.soft ?? 1),                     // how big a dent looks

    /** Body color shifted in lightness. */
    col: (dl, alpha, ds) => shade(bodyHex, dl, alpha, ds),
    ink: () => shade(bodyHex, -55, 1, -10),

    /** Polar point (angle t, fraction r of the current outline) to canvas. */
    polar(t, r) {
      const rr = radiusAt(radii, t);
      return [C[0] + Math.cos(t) * rr * r, C[1] + Math.sin(t) * rr * r];
    },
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
