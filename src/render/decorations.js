import { TAU } from '../core/math.js';
import { FIXED } from '../config/palette.js';
import { shade } from './color.js';
import { TEXTURES } from './textures.js';

/**
 * Per-squishy surface art, keyed by `deco` in config/squishies.js.
 * Each drawer runs inside the body's clip; `overlays` run after the outline.
 * To add a squishy: add a config entry, then (optionally) a drawer here.
 */
const lineWidth = (f) => Math.max(2, f.Rs * 0.022);

function flour(f) {
  for (const s of TEXTURES.flour) {
    const [x, y] = f.polar(s.t, s.r);
    f.dot(x, y, s.s * f.Rs, 'rgba(255,255,255,.4)');
  }
}

/** Slime: soft folds winding up the heap, and its toppings as simple dots. */
function slime(f) {
  const { ctx, C, Rs, toon } = f;
  const second = f.type.second, at = (x, y) => [C[0] + x * Rs, C[1] + y * Rs];
  if (second) {   // the other color: caramel over the top, a lighter base, or a band of it
    const top = second.how === 'cap', y = top ? -0.22 : second.how === 'layer' ? 0.12 : -0.05;
    ctx.beginPath(); ctx.moveTo(...at(-1.3, y));
    for (let i = 0; i < 6; i++) ctx.quadraticCurveTo(...at(-1.08 + i * 0.43, y + (i % 2 ? -0.05 : 0.30)), ...at(-0.87 + i * 0.43, y));
    if (second.how === 'swirl') { ctx.lineTo(...at(1.3, y + 0.42)); ctx.quadraticCurveTo(...at(0, y + 0.72), ...at(-1.3, y + 0.42)); }
    else { ctx.lineTo(...at(1.4, top ? -1.6 : 1.6)); ctx.lineTo(...at(-1.4, top ? -1.6 : 1.6)); }
    ctx.closePath(); ctx.fillStyle = second.color; ctx.fill();
  }
  ctx.lineCap = 'round'; ctx.lineWidth = lineWidth(f) * (toon ? 1 : 2.2); ctx.strokeStyle = toon ? f.ink() : f.col(-14, 1, 2);
  for (const [y, w] of [[-0.42, 0.55], [-0.08, 0.9], [0.28, 1.0]]) {
    ctx.beginPath(); ctx.moveTo(C[0] - w * Rs, C[1] + (y + 0.16) * Rs);
    ctx.quadraticCurveTo(C[0], C[1] + (y + 0.30) * Rs, C[0] + w * Rs, C[1] + (y - 0.12) * Rs); ctx.stroke();
  }
  const t = f.type.toppings.find((o) => !o.spots), big = t.size[1] > 0.1;
  for (let i = 0; i < (big ? 7 : 16); i++) {
    const a = i * 2.4, r = 0.62 * Math.sqrt((i + 0.6) / (big ? 7 : 16)), s = Math.max(0.05, t.size[1] * 0.9);
    f.dot(C[0] + Math.cos(a) * r * Rs, C[1] + (Math.sin(a) * r * 0.55 - 0.30) * Rs, s * Rs, t.tints[i % t.tints.length]);
  }
  for (const o of f.type.toppings) for (const [x, y] of o.spots ?? []) {
    const s = o.size[1], [px, py] = at(x * 0.9, -y * 0.62);
    if (o.kind === 'ring') {
      ctx.lineWidth = s * 0.62 * Rs; ctx.strokeStyle = o.tints[0]; ctx.beginPath(); ctx.ellipse(px, py + 0.1 * Rs, s * 0.62 * Rs, s * 0.40 * Rs, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 14; i++) f.dot(px + Math.cos(i * 0.9) * s * (0.52 + 0.2 * (i % 2)) * Rs, py + (0.1 + Math.sin(i * 0.9) * s * (0.32 + 0.16 * (i % 2))) * Rs, 0.028 * Rs, FIXED.sprinkles[i % FIXED.sprinkles.length]);
    } else if (o.kind === 'wedge') {
      for (const [k, color] of [[1, '#3f9a45'], [0.88, '#eaf7d2'], [0.78, o.tints[0]]]) { ctx.beginPath(); ctx.arc(px, py + 0.2 * Rs, s * k * Rs, Math.PI, 0); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); }
    } else if (o.kind === 'moon') {
      ctx.lineCap = 'round'; ctx.lineWidth = s * 0.5 * Rs; ctx.strokeStyle = o.tints[0]; ctx.beginPath(); ctx.arc(px, py, s * 0.7 * Rs, 0.9, 4.2); ctx.stroke();
    } else f.dot(px, py, s * 0.9 * Rs, o.tints[0]);
  }
}

/** The tub under a slime, drawn before the body so the heap hangs over its rim. Squeezing doesn't move it. */
export function drawTub(f) {
  if (!f.type.jar) return;
  const { ctx, C, toon } = f, R = f.squishy.R, x = C[0], top = C[1] + 0.25 * R, foot = C[1] + 1.20 * R, r = 0.12 * R;
  ctx.save(); ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - 0.82 * R, top); ctx.lineTo(x - 0.70 * R, foot - r); ctx.quadraticCurveTo(x - 0.68 * R, foot, x - 0.56 * R, foot);
  ctx.lineTo(x + 0.56 * R, foot); ctx.quadraticCurveTo(x + 0.68 * R, foot, x + 0.70 * R, foot - r); ctx.lineTo(x + 0.82 * R, top); ctx.closePath();
  ctx.fillStyle = '#fffaf1'; ctx.fill(); ctx.lineWidth = lineWidth(f); ctx.strokeStyle = toon ? f.ink() : f.col(-20, 1, 1); ctx.stroke();
  ctx.fillStyle = f.type.jar.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${0.135 * R}px "Mochiy Pop One", sans-serif`;
  ctx.fillText(f.type.jar.label, x, foot - 0.17 * R, 1.2 * R);
  ctx.restore();
}

function butter(f) {
  const { ctx, C, Rs, toon } = f;
  const top = C[1] + Rs * 0.12;
  ctx.save();
  // paper wrapper with a zigzag torn edge
  ctx.beginPath();
  ctx.moveTo(C[0] - Rs * 2, top);
  for (let x = -2; x <= 2; x += 0.08) ctx.lineTo(C[0] + x * Rs, top + (Math.round(x / 0.08) % 2 ? Rs * 0.025 : 0));
  ctx.lineTo(C[0] + Rs * 2, C[1] + Rs * 2);
  ctx.lineTo(C[0] - Rs * 2, C[1] + Rs * 2);
  ctx.closePath();
  ctx.fillStyle = toon ? FIXED.wrapper : 'rgba(250,247,238,.96)';
  ctx.fill();
  if (toon) { ctx.lineWidth = lineWidth(f); ctx.strokeStyle = f.ink(); ctx.stroke(); }
  ctx.fillStyle = FIXED.wrapperInk;
  ctx.fillRect(C[0] - Rs * 2, top + Rs * 0.1, Rs * 4, Rs * 0.035);
  ctx.fillRect(C[0] - Rs * 2, top + Rs * 0.48, Rs * 4, Rs * 0.035);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(Rs * 0.13)}px "Zen Maru Gothic", system-ui, sans-serif`;
  ctx.fillText('UNSALTED', C[0], top + Rs * 0.24);
  ctx.font = `700 ${Math.round(Rs * 0.075)}px "Zen Maru Gothic", system-ui, sans-serif`;
  ctx.fillText('250 g  /  8.8 oz', C[0], top + Rs * 0.38);
  if (!toon) {
    const g = ctx.createLinearGradient(0, top, 0, top + Rs * 0.7);
    g.addColorStop(0, 'rgba(0,0,0,.12)');
    g.addColorStop(0.2, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(C[0] - Rs * 2, top, Rs * 4, Rs);
  }
  ctx.restore();
}

function bun(f) {
  const { ctx, C, Rs, toon } = f;
  // golden crust on top
  if (toon) {
    ctx.beginPath();
    ctx.ellipse(C[0], C[1] - Rs * 0.3, Rs * 1.4, Rs * 0.75, 0, 0, TAU);
    ctx.fillStyle = f.col(-10, 1, 8);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(C[0], C[1] - Rs * 0.5, Rs * 0.1, C[0], C[1] - Rs * 0.2, Rs * 1.1);
    g.addColorStop(0, f.col(-6, 0.85, 8));
    g.addColorStop(0.55, f.col(-12, 0.55, 10));
    g.addColorStop(1, f.col(-12, 0));
    ctx.fillStyle = g;
    ctx.fillRect(C[0] - Rs * 2, C[1] - Rs * 2, Rs * 4, Rs * 3);
  }
  // scoring marks
  ctx.lineCap = 'round';
  for (const k of [-1, 0, 1]) {
    const a = f.at(-0.35 + k * 0.38, -0.62), b = f.at(-0.05 + k * 0.38, -0.22), m = f.at(-0.12 + k * 0.38, -0.48);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo(m[0], m[1], b[0], b[1]);
    ctx.lineWidth = Rs * 0.05;
    ctx.strokeStyle = f.col(14, toon ? 1 : 0.75);
    ctx.stroke();
  }
  for (const [x, y, a] of TEXTURES.sesame) {
    const q = f.at(x, y);
    ctx.save();
    ctx.translate(q[0], q[1]);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, 0, Rs * 0.03, Rs * 0.016, 0, 0, TAU);
    ctx.fillStyle = FIXED.sesame;
    ctx.fill();
    ctx.restore();
  }
}

function donut(f) {
  const { ctx, C, Rs, holeR, toon, color } = f;
  // wavy icing ring in the user's color
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * TAU, r = 0.86 + 0.045 * Math.sin(t * 7) + 0.03 * Math.sin(t * 3 + 1);
    const [x, y] = f.polar(t, r);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.moveTo(C[0] + holeR * 1.35, C[1]);
  ctx.arc(C[0], C[1], holeR * 1.35, 0, TAU, true);
  if (toon) ctx.fillStyle = shade(color, 0);
  else {
    const g = ctx.createRadialGradient(C[0] - Rs * 0.3, C[1] - Rs * 0.4, Rs * 0.05, C[0], C[1], Rs * 1.2);
    g.addColorStop(0, shade(color, 14));
    g.addColorStop(1, shade(color, -14));
    ctx.fillStyle = g;
  }
  ctx.fill('evenodd');
  if (toon) { ctx.lineWidth = lineWidth(f) * 0.8; ctx.strokeStyle = shade(color, -40); ctx.stroke(); }

  // glaze cracks show how much glaze is left
  const worn = 1 - f.squishy.wear.skin;
  if (worn > 0.02) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * worn})`;
    const count = Math.round(worn * 26);
    for (let i = 0; i < count; i++) {
      const s = TEXTURES.sprinkles[i % TEXTURES.sprinkles.length];
      const a = f.polar(s.t + 0.3, s.r * 0.95), b = f.polar(s.t + 0.36, s.r * 0.86);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  for (const s of TEXTURES.sprinkles) {
    const [x, y] = f.polar(s.t, s.r), k = f.squeeze([x, y]);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.a);
    ctx.scale(k, k);
    ctx.fillStyle = s.c;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-Rs * 0.04, -Rs * 0.011, Rs * 0.08, Rs * 0.022, Rs * 0.011);
    else ctx.rect(-Rs * 0.04, -Rs * 0.011, Rs * 0.08, Rs * 0.022);
    ctx.fill();
    ctx.restore();
  }
}

function paw(f) {
  const { ctx, Rs, toon } = f;
  const pad = toon ? FIXED.pawPad : 'rgba(240,150,170,.95)';
  const stroke = () => { if (toon) { ctx.lineWidth = lineWidth(f); ctx.strokeStyle = f.ink(); ctx.stroke(); } };
  const main = f.at(0, 0.22), km = f.squeeze(main);
  ctx.beginPath();
  ctx.ellipse(main[0], main[1], Rs * 0.36 * km, Rs * 0.28 * km, 0, 0, TAU);
  ctx.fillStyle = pad; ctx.fill(); stroke();
  for (const [x, y, s] of [[-0.52, -0.18, 0.15], [-0.2, -0.48, 0.16], [0.2, -0.48, 0.16], [0.52, -0.18, 0.15]]) {
    const q = f.at(x, y), k = f.squeeze(q);
    ctx.beginPath();
    ctx.ellipse(q[0], q[1], Rs * s * k, Rs * s * 1.15 * k, x * 0.4, 0, TAU);
    ctx.fillStyle = pad; ctx.fill(); stroke();
    if (!toon) f.dot(q[0] - Rs * s * 0.3, q[1] - Rs * s * 0.4, Rs * s * 0.3, 'rgba(255,255,255,.45)');
  }
  if (!toon) f.dot(main[0] - Rs * 0.12, main[1] - Rs * 0.1, Rs * 0.08, 'rgba(255,255,255,.4)');
}

function berry(f) {
  const { ctx, Rs, toon } = f;
  for (const [x, y] of TEXTURES.seeds) {
    if (!f.inside(x, y)) continue;
    const q = f.at(x, y), k = f.squeeze(q);
    ctx.save();
    ctx.translate(q[0], q[1]);
    ctx.scale(k, k);
    ctx.beginPath();
    ctx.ellipse(0, 0, Rs * 0.022, Rs * 0.034, 0, 0, TAU);
    ctx.fillStyle = toon ? FIXED.seedToon : FIXED.seed;
    ctx.fill();
    if (!toon) {
      ctx.beginPath();
      ctx.ellipse(0, Rs * 0.02, Rs * 0.03, Rs * 0.015, 0, 0, Math.PI);
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      ctx.fill();
    }
    ctx.restore();
  }
}

function cube(f) {
  const pip = f.toon ? f.ink() : f.col(-50, 0.85);
  for (const [x, y] of [[-0.42, -0.42], [0.42, -0.42], [0, 0], [-0.42, 0.42], [0.42, 0.42]]) {
    const [px, py] = f.at(x, y), k = f.squeeze([px, py]);
    f.dot(px, py, f.Rs * 0.1 * k, pip);
    if (!f.toon) f.dot(px + f.Rs * 0.02, py + f.Rs * 0.025, f.Rs * 0.06, 'rgba(255,255,255,.18)');
  }
}

/** Strawberry leaf crown, drawn on top of the outline. */
function berryLeaves(f) {
  const { ctx, Rs, toon } = f;
  const top = f.at(0, -0.86);
  ctx.save();
  ctx.translate(top[0], top[1] + Rs * 0.02);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i - 2) * 0.55);
    ctx.beginPath();
    ctx.ellipse(0, -Rs * 0.13, Rs * 0.075, Rs * 0.16, 0, 0, TAU);
    if (toon) {
      ctx.fillStyle = FIXED.leafToon; ctx.fill();
      ctx.lineWidth = Math.max(2, Rs * 0.02); ctx.strokeStyle = f.ink(); ctx.stroke();
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, -Rs * 0.3);
      g.addColorStop(0, FIXED.leafDark); g.addColorStop(1, FIXED.leaf);
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(0, -Rs * 0.02);
  ctx.quadraticCurveTo(Rs * 0.03, -Rs * 0.14, Rs * 0.08, -Rs * 0.2);
  ctx.lineWidth = Rs * 0.035; ctx.lineCap = 'round';
  ctx.strokeStyle = toon ? FIXED.leafToon : FIXED.leafDark;
  ctx.stroke();
  ctx.restore();
}

const SURFACE = { slime, flour, butter, bun, donut, paw, berry, cube };
const OVERLAYS = { berry: berryLeaves };

export function drawSurface(f) { SURFACE[f.type.deco]?.(f); }
export function drawOverlay(f) { OVERLAYS[f.type.deco]?.(f); }
