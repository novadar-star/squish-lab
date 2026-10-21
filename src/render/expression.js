import { TAU } from '../core/math.js';

/**
 * Draws a face: cheeks, eyes and mouth for one expression (see characters/roster.js for the
 * vocabulary). Shared by the stage renderer and the shelf portraits.
 *
 * @param ctx
 * @param o.x, o.y   face center
 * @param o.u        face size unit (the old face used Rs × face scale)
 * @param o.ink      line color
 * @param o.toon
 * @param o.depth    how squished, 0..1 (eyes flatten a little)
 * @param o.expr     { eyes, mouth, lid, tilt, look, blush }
 */
export function drawExpression(ctx, { x: fx, y: fy, u, ink, toon, depth = 0, expr, minLine = 2.5 }) {
  const look = expr.look ?? [0, 0];
  const gx = look[0] * u * 0.04, gy = look[1] * u * 0.035;   // the whole face leans where it's looking
  const eyeX = u * 0.27, eyeR = u * 0.06;
  const blush = Math.max(0, expr.blush ?? 1);

  // cheeks
  ctx.fillStyle = `rgba(255,120,150,${Math.min(0.85, (toon ? 0.45 : 0.35) * blush)})`;
  const grow = 1 + Math.max(0, blush - 1) * 0.25;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + side * u * 0.43 + gx * 0.5, fy + u * 0.14 + gy * 0.5, u * 0.1 * grow, u * 0.055 * grow, 0, 0, TAU);
    ctx.fill();
  }

  ctx.strokeStyle = ink; ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(minLine, u * 0.028); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const eyes = Array.isArray(expr.eyes) ? expr.eyes : [expr.eyes, expr.eyes];
  [-1, 1].forEach((side, i) => drawEye(ctx, eyes[i], fx + side * eyeX + gx, fy + gy, side, eyeR, depth, expr, ink));
  drawMouth(ctx, expr.mouth, fx + gx * 0.6, fy + u * 0.13 + gy * 0.6, u, depth, ink);
}

function highlight(ctx, x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
}

function drawEye(ctx, kind, x, y, side, eyeR, depth, expr, ink) {
  ctx.fillStyle = ink;
  switch (kind) {
    case 'squint':
      ctx.beginPath();
      ctx.moveTo(x - side * eyeR, y - eyeR); ctx.lineTo(x + side * eyeR * 0.6, y); ctx.lineTo(x - side * eyeR, y + eyeR);
      ctx.stroke();
      return;
    case 'happy':
      ctx.beginPath(); ctx.arc(x, y + eyeR * 0.5, eyeR * 0.85, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      return;
    case 'closed':
      ctx.beginPath(); ctx.arc(x, y - eyeR * 0.45, eyeR * 0.85, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      return;
    case 'dizzy': {
      const r = eyeR * 0.75;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r);
      ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
      ctx.stroke();
      return;
    }
  }
  // round eyes: open, wide, sparkle (all can blink and droop)
  const big = kind === 'wide' || kind === 'sparkle';
  const rx = eyeR * (big ? 1 : 0.8), ry = eyeR * (big ? 1.2 : 1) * (1 - 0.3 * depth);
  const lid = Math.min(1, Math.max(0, expr.lid ?? 0)), tilt = expr.tilt ?? 0;
  if (lid > 0.92) { // shut: a soft line
    ctx.beginPath(); ctx.moveTo(x - rx, y + ry * 0.3); ctx.quadraticCurveTo(x, y + ry * 0.75, x + rx, y + ry * 0.3); ctx.stroke();
    return;
  }
  const lidY = y - ry + 2 * ry * lid, slant = tilt * ry * 0.55;
  ctx.save();
  if (lid > 0.02 || tilt) {
    // keep only what's below the eyelid; a tilted lid dips toward the nose (grumpy)
    ctx.beginPath();
    ctx.moveTo(x + side * rx * 1.3, lidY - slant);
    ctx.lineTo(x - side * rx * 1.3, lidY + slant);
    ctx.lineTo(x - side * rx * 1.3, y + ry * 2);
    ctx.lineTo(x + side * rx * 1.3, y + ry * 2);
    ctx.closePath();
    ctx.clip();
  }
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
  if (lid < 0.5) {
    highlight(ctx, x - eyeR * 0.25, y - eyeR * 0.35, eyeR * (big ? 0.36 : 0.28));
    if (kind === 'sparkle') highlight(ctx, x + eyeR * 0.35, y + eyeR * 0.4, eyeR * 0.16);
  }
  ctx.restore();
  if (lid > 0.02 || tilt) { // the eyelid line itself
    ctx.beginPath(); ctx.moveTo(x + side * rx * 1.1, lidY - slant * 0.85); ctx.lineTo(x - side * rx * 1.1, lidY + slant * 0.85); ctx.stroke();
  }
  ctx.fillStyle = ink;
}

function drawMouth(ctx, kind, fx, my, u, depth, ink) {
  const w = u * 0.07;
  ctx.fillStyle = ink;
  ctx.beginPath();
  switch (kind) {
    case 'o':
      ctx.ellipse(fx, my + u * 0.02, u * 0.045, u * (0.05 + 0.02 * depth), 0, 0, TAU); ctx.fill();
      return;
    case 'tiny':
      ctx.ellipse(fx, my + u * 0.01, u * 0.022, u * 0.016, 0, 0, TAU); ctx.fill();
      return;
    case 'grin':
      ctx.moveTo(fx - w * 1.3, my - w * 0.1);
      ctx.quadraticCurveTo(fx, my + w * 1.9, fx + w * 1.3, my - w * 0.1);
      ctx.closePath(); ctx.fill();
      return;
    case 'flat':
      ctx.moveTo(fx - w * 0.8, my + w * 0.2); ctx.lineTo(fx + w * 0.8, my + w * 0.2); ctx.stroke();
      return;
    case 'frown':
      ctx.moveTo(fx - w, my + w * 0.55); ctx.quadraticCurveTo(fx, my - w * 0.45, fx + w, my + w * 0.55); ctx.stroke();
      return;
    case 'wobble':
      ctx.moveTo(fx - w, my);
      for (let i = 1; i <= 4; i++) ctx.lineTo(fx - w + (i * w) / 2, my + (i % 2 ? w * 0.35 : 0));
      ctx.stroke();
      return;
    case 'tongue':
      ctx.fillStyle = '#e8607a';
      ctx.ellipse(fx + w * 0.35, my + w * 0.6, w * 0.38, w * 0.5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.fillStyle = ink;
      // falls through to the smile drawn over it
    default: // smile: the little cat mouth
      ctx.moveTo(fx - w, my);
      ctx.quadraticCurveTo(fx - w / 2, my + w * 0.8, fx, my);
      ctx.quadraticCurveTo(fx + w / 2, my + w * 0.8, fx + w, my);
      ctx.stroke();
  }
}
