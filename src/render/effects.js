import { TAU } from '../core/math.js';
import { shade } from './color.js';
import { TEXTURES } from './textures.js';

/** Visual layers shared by every squishy: filling textures, cracks, face, dents, highlights. */

export function drawShadow(f) {
  const { ctx, C, Rs, squishy, toon } = f;
  let width = 0;
  for (let i = 0; i < squishy.n; i++) width = Math.max(width, Math.abs(Math.cos((i / squishy.n) * TAU)) * squishy.shape[i]);
  width *= Rs * 1.08;
  ctx.save();
  ctx.translate(C[0], C[1] + squishy.R * (0.18 - 0.04 * squishy.squash));
  ctx.scale(1, 0.32);
  const g = ctx.createRadialGradient(0, 0, width * 0.2, 0, 0, width);
  g.addColorStop(0, `rgba(10,30,25,${toon ? 0.22 : 0.28})`);
  g.addColorStop(1, 'rgba(10,30,25,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, width, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawBody(f) {
  const { ctx, C, Rs, toon, filling } = f;
  f.outline();
  if (toon) ctx.fillStyle = f.col(-12);
  else {
    const alpha = filling.tex === 'jelly' ? 0.8 : 1;
    const g = ctx.createRadialGradient(C[0] - Rs * 0.35, C[1] - Rs * 0.42, Rs * 0.05, C[0], C[1], Rs * 1.45);
    g.addColorStop(0, f.col(16, alpha));
    g.addColorStop(0.45, f.col(0, alpha));
    g.addColorStop(1, f.col(-24, alpha, 4));
    ctx.fillStyle = g;
  }
  ctx.fill('evenodd');
}

/** Cartoon crescent shading: a lighter copy of the body nudged up-left. */
export function drawToonShading(f) {
  const { ctx, C, Rs } = f;
  ctx.save();
  ctx.translate(C[0] - Rs * 0.06, C[1] - Rs * 0.08);
  ctx.scale(0.97, 0.97);
  ctx.translate(-C[0], -C[1]);
  f.outline();
  ctx.fillStyle = f.col(0);
  ctx.fill('evenodd');
  ctx.restore();
}

export function drawEdgeFalloff(f) {
  const { ctx, Rs, filling } = f;
  f.outline();
  ctx.lineWidth = Rs * 0.14;
  ctx.strokeStyle = f.col(-28, 0.22);
  ctx.stroke();
  if (filling.tex === 'jelly') { ctx.lineWidth = Rs * 0.05; ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.stroke(); }
}

export function drawFillingTexture(f) {
  const { ctx, Rs, toon, filling, color, time } = f;
  if (filling.tex === 'beads') {
    for (const b of TEXTURES.beads) {
      const [x, y] = f.polar(b.t, b.r), s = b.s * Rs;
      f.dot(x, y, s, shade(color, b.d + 6, 0.9));
      if (toon) { ctx.lineWidth = 1; ctx.strokeStyle = shade(color, -35, 0.35); ctx.stroke(); }
      else f.dot(x - s * 0.3, y - s * 0.35, s * 0.35, 'rgba(255,255,255,.55)');
    }
  } else if (filling.tex === 'sugar') {
    for (const s of TEXTURES.sugar) {
      const [x, y] = f.polar(s.t, s.r);
      const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(time * 2 + s.tw));
      ctx.fillStyle = `rgba(255,255,255,${(toon ? 0.75 : 0.65) * twinkle})`;
      const z = s.s * Rs;
      ctx.fillRect(x - z / 2, y - z / 2, z, z);
    }
  } else if (filling.tex === 'jelly') {
    for (const b of TEXTURES.jellyBubbles) {
      const [x, y] = f.polar(b.t, b.r);
      ctx.beginPath(); ctx.arc(x, y, b.s * Rs, 0, TAU);
      ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
    }
  } else if (filling.tex === 'wax' && !toon) {
    // satin film, thicker while the coat is fresh
    const { C } = f, coat = f.squishy.wear.coat;
    const g = ctx.createLinearGradient(C[0] - Rs, C[1] - Rs, C[0] + Rs, C[1] + Rs);
    g.addColorStop(0, `rgba(255,255,255,${0.18 * coat})`);
    g.addColorStop(0.6, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(C[0] - Rs * 2, C[1] - Rs * 2, Rs * 4, Rs * 4);
  }
}

export function drawCracks(f) {
  const { ctx, toon, squishy } = f;
  if (!squishy.cracks.length) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const c of squishy.cracks) {
    ctx.beginPath();
    c.segs.forEach(([x, y], i) => { const [px, py] = f.at(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.lineWidth = toon ? 1.8 : 1.2;
    ctx.strokeStyle = f.col(-26, 0.38 * c.life);
    ctx.stroke();
    if (!toon) { ctx.lineWidth = 0.7; ctx.strokeStyle = `rgba(255,255,255,${0.3 * c.life})`; ctx.stroke(); }
  }
}

export function drawFace(f) {
  const { ctx, Rs, toon, type, squishy } = f;
  if (!f.face || !type.face) return;
  const s = type.face.s, ink = f.col(-58);
  const [fx, fy] = f.at(0, type.face.y);
  const eyeX = Rs * 0.27 * s, eyeR = Rs * 0.06 * s;
  const depth = Math.min(1, squishy.totalDepth);
  ctx.fillStyle = `rgba(255,120,150,${toon ? 0.45 : 0.35})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(fx + side * Rs * 0.43 * s, fy + Rs * 0.14 * s, Rs * 0.1 * s, Rs * 0.055 * s, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = ink; ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(2.5, Rs * 0.028 * s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const x = fx + side * eyeX;
    if (depth > 0.45) { // squint: > <
      ctx.beginPath();
      ctx.moveTo(x - side * eyeR, fy - eyeR); ctx.lineTo(x + side * eyeR * 0.6, fy); ctx.lineTo(x - side * eyeR, fy + eyeR);
      ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(x, fy, eyeR * 0.8, eyeR * (1 - 0.3 * depth), 0, 0, TAU); ctx.fill();
      f.dot(x - eyeR * 0.25, fy - eyeR * 0.35, eyeR * 0.28, 'rgba(255,255,255,.9)');
      ctx.fillStyle = ink;
    }
  }
  const my = fy + Rs * 0.13 * s;
  ctx.beginPath();
  if (depth > 0.6) { ctx.ellipse(fx, my + Rs * 0.02 * s, Rs * 0.05 * s, Rs * 0.06 * depth * s, 0, 0, TAU); ctx.fill(); }
  else {
    const w = Rs * 0.07 * s;
    ctx.moveTo(fx - w, my);
    ctx.quadraticCurveTo(fx - w / 2, my + w * 0.8, fx, my);
    ctx.quadraticCurveTo(fx + w / 2, my + w * 0.8, fx + w, my);
    ctx.stroke();
  }
}

/**
 * Foam pore tile: the open-cell texture you only see when a squishy is compressed.
 * Built once, then used as a pattern inside dents.
 */
let poreTile = null;
function getPoreTile() {
  if (poreTile) return poreTile;
  const size = 160, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size, y = Math.random() * size, r = 0.4 + Math.random() ** 3 * 1.6;
    // each pore catches a little light on its lower lip, then a soft shadow above it
    g.beginPath(); g.arc(x + r * 0.4, y + r * 0.5, r * 0.8, 0, TAU); g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.16})`; g.fill();
  }
  poreTile = c;
  return c;
}

/**
 * One dent per contact, including the lingering imprints that kneading leaves.
 * The deeper the dent, the more foam texture and creasing shows through.
 */
export function drawDents(f) {
  const { ctx, C, Rs, toon, filling, scale, squishy } = f;
  const porous = 1 - 0.75 * filling.gloss;        // glossy fillings hide the foam
  let pattern = null;
  if (!toon && porous > 0.2) {
    pattern = ctx.createPattern(getPoreTile(), 'repeat');
    // anchor the pores to the squishy so they don't swim as it moves
    pattern?.setTransform?.(new DOMMatrix().translateSelf(C[0], C[1]).scaleSelf(Math.max(0.6, Rs / 180)));
  }
  for (const c of squishy.contacts.values()) {
    if (c.depth < 0.01) continue;
    const x = C[0] + c.x * scale, y = C[1] + c.y * scale, d = Math.min(1, c.depth);
    const r = Rs * (0.2 + 0.16 * d) * filling.soft;
    if (toon) {
      ctx.beginPath(); ctx.arc(x, y, r * 0.75, Math.PI * 0.15, Math.PI * 0.85);
      ctx.lineWidth = Math.max(2, Rs * 0.022); ctx.strokeStyle = f.col(-45, 0.55 * d); ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y + r * 0.12, r * 0.6, r * 0.35, 0, 0, TAU);
      ctx.fillStyle = f.col(-14, 0.35 * d); ctx.fill();
      drawCreases(ctx, x, y, r, d, c.seed, f.col(-45, 0.45 * d), Math.max(1.5, Rs * 0.012));
      continue;
    }
    const g = ctx.createRadialGradient(x - r * 0.1, y - r * 0.15, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.24 * d})`);
    g.addColorStop(0.62, `rgba(0,0,0,${0.07 * d})`);
    g.addColorStop(0.86, `rgba(255,255,255,${(0.12 + 0.25 * filling.gloss) * d})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();

    if (pattern) {
      // pores build up toward the center of the dent, where the foam is squeezed most:
      // stacked passes over shrinking circles give a soft falloff without touching the body underneath
      ctx.fillStyle = pattern;
      for (const ring of [0.8, 0.62, 0.44]) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r * ring, 0, TAU); ctx.clip();
        ctx.globalAlpha = Math.min(1, 0.22 * d * porous);
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.restore();
      }
    }
    drawCreases(ctx, x, y, r, d, c.seed, `rgba(0,0,0,${0.16 * d})`, Math.max(1, Rs * 0.008), `rgba(255,255,255,${0.22 * d})`);
  }
}

/** Short curved wrinkles fanning out from the rim of a dent. */
function drawCreases(ctx, x, y, r, d, seed = 0.5, stroke, width, highlight) {
  if (d < 0.2) return;
  const count = 6;
  ctx.lineCap = 'round';
  for (let k = 0; k < count; k++) {
    const a = seed * TAU + (k / count) * TAU + Math.sin(seed * 40 + k) * 0.25;
    const len = r * (0.18 + 0.14 * Math.abs(Math.sin(seed * 17 + k * 3)));
    const r0 = r * 0.62, bend = 0.18 * Math.sign(Math.sin(seed * 9 + k));
    const x0 = x + Math.cos(a) * r0, y0 = y + Math.sin(a) * r0;
    const x1 = x + Math.cos(a + bend) * (r0 + len), y1 = y + Math.sin(a + bend) * (r0 + len);
    const mx = x + Math.cos(a + bend * 0.3) * (r0 + len * 0.55), my = y + Math.sin(a + bend * 0.3) * (r0 + len * 0.55);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke();
    if (highlight) {
      ctx.beginPath(); ctx.moveTo(x0 + width, y0 + width); ctx.quadraticCurveTo(mx + width, my + width, x1 + width, y1 + width);
      ctx.strokeStyle = highlight; ctx.stroke();
    }
  }
}

export function drawHighlights(f) {
  const { ctx, C, Rs, toon, filling } = f;
  const [hx, hy] = f.at(-0.36, -0.46);
  ctx.save();
  ctx.translate(hx, hy);
  if (toon) {
    ctx.rotate(-0.6);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(0, 0, Rs * 0.17, Rs * 0.07, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(Rs * 0.25, Rs * 0.02, Rs * 0.035, 0, TAU); ctx.fill();
    ctx.restore();
    return;
  }
  ctx.rotate(-0.55);
  ctx.scale(1, 0.5);
  const r = Rs * (0.34 - 0.12 * filling.gloss);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, `rgba(255,255,255,${0.35 + 0.6 * filling.gloss})`);
  g.addColorStop(filling.gloss > 0.8 ? 0.35 : 0.15, `rgba(255,255,255,${0.2 + 0.4 * filling.gloss})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.restore();
  if (filling.gloss > 0.8) { // wet streak and a sharp glint
    ctx.beginPath(); ctx.arc(C[0], C[1], Rs * 0.8, Math.PI * 0.15, Math.PI * 0.42);
    ctx.lineWidth = Rs * 0.035; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.stroke();
    const [gx, gy] = f.at(0.22, -0.6);
    f.dot(gx, gy, Rs * 0.03, 'rgba(255,255,255,.9)');
  }
}

export function drawToonOutline(f) {
  const { ctx, Rs } = f;
  f.outline();
  ctx.lineWidth = Math.max(3, Rs * 0.035);
  ctx.strokeStyle = f.ink();
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Grip rings where each tracked hand is pressing. */
export function drawHandCursors(f, hands, accent) {
  const { ctx, C, Rs, scale } = f;
  for (const h of hands) {
    if (!h.seen) continue;
    const x = C[0] + h.x * scale, y = C[1] + h.y * scale, r = Math.max(18, Rs * 0.15);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * h.grip);
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = accent; ctx.stroke();
  }
}
