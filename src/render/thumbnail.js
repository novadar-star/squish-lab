import { TAU } from '../core/math.js';
import { makeShape } from '../core/shape.js';
import { FIXED } from '../config/palette.js';
import { shade } from './color.js';
import { drawExpression } from './expression.js';

const RES = 64;

let portrait = null;
/** Hands over to the 3D renderer once it has loaded: fn(canvas, type, { size, dpr, color, expr, filling }). */
export function setPortraits(fn) { portrait = fn; }

/**
 * Small static preview of a squishy: picker cards, and the shelf portraits.
 * @param opts.size        CSS pixels (square)
 * @param opts.color       body color (defaults to the squishy's own)
 * @param opts.expr        a face expression to draw (characters/roster.js), or none
 * @param opts.filling     the filling's key, for portraits of a character at home (3D only)
 * @param opts.silhouette  a flat shape in this color, for characters not found yet
 */
export function drawThumbnail(canvas, type, { size = 38, color = type.color, expr = null, silhouette = null, filling = null } = {}) {
  const SIZE = 38; // geometry is laid out in a 38px box…
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (portrait && !silhouette && portrait(canvas, type, { size, dpr, color, expr, filling })) return;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  g.scale(size / SIZE, size / SIZE); // …and scaled to the requested size

  const shape = makeShape(type.shape, RES);
  let extent = 0;
  for (let i = 0; i < RES; i++) {
    const a = (i / RES) * TAU;
    extent = Math.max(extent, shape[i] * Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))));
  }
  const r = 15 / extent, cx = SIZE / 2, cy = SIZE / 2 + 1;

  g.beginPath();
  for (let i = 0; i <= RES; i++) {
    const a = (i / RES) * TAU, q = shape[i % RES] * r;
    const x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.closePath();
  if (type.hole) { g.moveTo(cx + r * type.hole, cy); g.arc(cx, cy, r * type.hole, 0, TAU, true); }
  if (silhouette) { g.fillStyle = silhouette; g.fill('evenodd'); return; }
  const fill = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r * 1.4);
  fill.addColorStop(0, shade(color, 14));
  fill.addColorStop(1, shade(color, -20));
  g.fillStyle = fill;
  g.fill('evenodd');

  const blob = (x, y, rx, ry, color) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = color; g.fill(); };
  switch (type.deco) {
    case 'berry': blob(cx, cy - r * 0.85, r * 0.35, r * 0.14, FIXED.leaf); break;
    case 'paw':
      blob(cx, cy + r * 0.2, r * 0.32, r * 0.25, FIXED.pawPad);
      for (const x of [-0.45, -0.16, 0.16, 0.45]) blob(cx + x * r, cy - r * (Math.abs(x) > 0.3 ? 0.2 : 0.45), r * 0.12, r * 0.12, FIXED.pawPad);
      break;
    case 'butter':
      g.fillStyle = FIXED.wrapper; g.fillRect(cx - r * 1.5, cy + r * 0.12, r * 3, r);
      g.fillStyle = FIXED.wrapperInk; g.fillRect(cx - r * 1.5, cy + r * 0.24, r * 3, 1.2);
      break;
    case 'cube':
      for (const [x, y] of [[-0.4, -0.4], [0.4, -0.4], [0, 0], [-0.4, 0.4], [0.4, 0.4]]) blob(cx + x * r, cy + y * r, 1.6, 1.6, shade(color, -45));
      break;
  }
  if (expr && type.face) {
    g.save();
    drawExpression(g, { x: cx, y: cy + type.face.y * r, u: r * type.face.s, ink: shade(color, -58), toon: false, expr, minLine: 0.95 });
    g.restore();
  }
  g.save();
  g.translate(cx - r * 0.35, cy - r * 0.45);
  g.rotate(-0.55);
  blob(0, 0, r * 0.22, r * 0.1, 'rgba(255,255,255,.6)');
  g.restore();
}
