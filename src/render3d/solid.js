import { TAU } from '../core/math.js';
import { makeShape, radiusAt } from '../core/shape.js';
import { BODY3D } from '../config/bodies3d.js';

/**
 * Turns a squishy's flat outline (core/shape.js) into a solid: a closed mesh plus helpers to find
 * the surface at any point. Pure math, no WebGL, so it's unit-tested.
 * Space: units of R, x right, y UP, z toward the viewer. (Physics is y-down; callers flip.)
 */
const FINE = 720;
const GRID = 112;
const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Surface relief that belongs to the body itself: paw pads, dice pips, icing, seed dimples. */
export const PADS = [[0, -0.24, 0.37, 0.29], [-0.53, 0.2, 0.15, 0.175], [-0.2, 0.5, 0.16, 0.185], [0.2, 0.5, 0.16, 0.185], [0.53, 0.2, 0.15, 0.175]];
export const PIPS = [[-0.42, 0.42], [0.42, 0.42], [0, 0], [-0.42, -0.42], [0.42, -0.42]];
export const PIP_R = 0.115;
export const SLITS = [-0.42, 0, 0.42];
export const icingOuter = (t) => 0.865 + 0.04 * Math.sin(t * 7) + 0.03 * Math.sin(t * 3 + 1);
export const ICING_INNER = 0.41;
export const SEEDS = (() => {
  const out = [];
  let row = 0;
  for (let y = 0.6; y > -0.95; y -= 0.2, row++) for (let x = -0.96; x < 1; x += 0.24) out.push([x + (row % 2 ? 0.12 : 0), y]);
  return out;
})();

/** Distance from a point to one of the bun's scoring marks. */
export function slitDistance(x, y) {
  let best = 9;
  for (const s of SLITS) {
    const t = Math.min(1, Math.max(0, (0.66 - y) / 0.42));
    const px = s - 0.1 + t * 0.26 - 0.06 * Math.sin(t * Math.PI), py = 0.66 - t * 0.42;
    best = Math.min(best, Math.hypot(x - px, y - py) / (0.35 + 0.65 * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, t)))));
  }
  return best;
}

/** Thick folds that wind up to the top, like soft serve. They run all the way around, so the back has them too. */
export function folds(x, y, z) {
  const around = Math.atan2(x, z), out = Math.hypot(x, z);
  const wave = Math.abs(Math.sin((around * 3 + y * 8.5 + 0.7 * Math.sin(around * 2 + 1)) / 2));
  return (0.13 * wave ** 0.7 - 0.08) * smooth(0.04, 0.42, out) * smooth(-0.45, -0.05, y);
}

function relief(deco, x, y, z) {
  if (deco === 'slime') return folds(x, y, z);
  if (z < -0.02) return 0;
  switch (deco) {
    case 'paw': {
      let h = 0;
      for (const [px, py, rx, ry] of PADS) {
        const q = Math.hypot((x - px) / rx, (y - py) / ry);
        if (q < 1) h = Math.max(h, 0.085 * Math.sqrt(1 - q * q) ** 0.8 * (rx > 0.3 ? 1.1 : 1));
        else if (q < 1.25) h = Math.min(h, -0.012 * (1 - (q - 1) / 0.25));
      }
      return h;
    }
    case 'cube': {
      let h = 0;
      for (const [px, py] of PIPS) h -= 0.075 * (1 - smooth(PIP_R * 0.45, PIP_R * 1.12, Math.hypot(x - px, y - py)));
      return h;
    }
    case 'bun': return -0.05 * (1 - smooth(0.02, 0.085, slitDistance(x, y)));
    case 'donut': {
      const t = Math.atan2(y, x), r = Math.hypot(x, y);
      return 0.05 * smooth(icingOuter(t) + 0.012, icingOuter(t) - 0.05, r) * smooth(ICING_INNER - 0.012, ICING_INNER + 0.05, r);
    }
    case 'berry': {
      let h = 0;
      for (const [sx, sy] of SEEDS) { const d = Math.hypot(x - sx, (y - sy) * 0.8); if (d < 0.1) h -= 0.03 * (1 - smooth(0.02, 0.085, d)); }
      return h;
    }
    default: return 0;
  }
}

/** Outline radius per angle, finely sampled and lightly smoothed so the edge is clean in HD. */
function fineOutline(def) {
  let r = makeShape(def, FINE);
  for (let pass = 0; pass < (def.kind === 'heart' ? 60 : 6); pass++) r = r.map((v, i) => (r[(i + FINE - 1) % FINE] + v * 2 + r[(i + 1) % FINE]) / 4);
  return r;
}

/**
 * Inflates the outline like a balloon: solves ∆u = -1 with u = 0 on the edge, then stores
 * u / (1 - r²), which stays smooth right up to the edge where u itself vanishes.
 */
function inflate(outline, half) {
  const n = GRID, cell = (2 * half) / n, u = new Float32Array(n * n), rr = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * cell - half, y = (j + 0.5) * cell - half;
    rr[j * n + i] = Math.hypot(x, y) / radiusAt(outline, Math.atan2(-y, x));
  }
  for (let it = 0; it < 260; it++) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i;
    if (rr[k] >= 1) continue;
    u[k] += 1.9 * ((u[k - 1] + u[k + 1] + u[k - n] + u[k + n] + cell * cell) / 4 - u[k]);
  }
  let v = new Float32Array(n * n), known = new Uint8Array(n * n);
  for (let k = 0; k < u.length; k++) if (rr[k] < 0.9) { v[k] = u[k] / (1 - rr[k] ** 2); known[k] = 1; }
  for (let pass = 0; pass < 14; pass++) { // carry the ratio outward past the edge
    const nv = v.slice(), nk = known.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      if (known[k]) continue;
      let s = 0, c = 0;
      for (const d of [-1, 1, -n, n, -n - 1, -n + 1, n - 1, n + 1]) if (known[k + d]) { s += v[k + d]; c++; }
      if (c) { nv[k] = s / c; nk[k] = 1; }
    }
    v = nv; known = nk;
  }
  for (let pass = 0; pass < 3; pass++) {
    const nv = v.slice();
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; nv[k] = (v[k] * 4 + v[k - 1] + v[k + 1] + v[k - n] + v[k + n]) / 8; }
    v = nv;
  }
  let top = 0;
  for (let k = 0; k < v.length; k++) if (rr[k] < 0.95) top = Math.max(top, v[k] * (1 - rr[k] ** 2));
  // the solved height inside, the ratio near the edge: a heart's notch leaves no seam in the middle
  return (x, y, r) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x + half) / cell - 0.5)), fy = Math.min(n - 1.001, Math.max(0, (y + half) / cell - 0.5));
    const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, k = j * n + i;
    const sample = (f) => mix(mix(f[k], f[k + 1], a), mix(f[k + n], f[k + n + 1], a), b) / top;
    const edge = smooth(0.62, 0.86, r);
    return (edge < 1 ? sample(u) * (1 - edge) : 0) + (edge > 0 ? sample(v) * (1 - r * r) * edge : 0);
  };
}

const cache = new Map();

export function solidFor(key, type) {
  if (!cache.has(key)) cache.set(key, build(key, type));
  return cache.get(key);
}

function build(key, type) {
  const look = BODY3D[key], outline = fineOutline(type.shape);
  let ex = 0, ey = 0;
  outline.forEach((r, i) => { const a = (i / FINE) * TAU; ex = Math.max(ex, Math.abs(Math.cos(a)) * r); ey = Math.max(ey, Math.abs(Math.sin(a)) * r); });
  const radius = (x, y) => radiusAt(outline, Math.atan2(-y, x)); // outline tables are y-down
  const hole = type.hole ?? 0, mid = (1 + hole) / 2, half = (1 - hole) / 2;
  const ratio = hole ? null : inflate(outline, Math.max(ex, ey) * 1.06);

  /** Height of the plain body at (x, y); 0 on and outside the edge. */
  const height = (x, y) => {
    const rr = Math.hypot(x, y) / radius(x, y);
    if (hole) { const c = (rr - mid) / half; return Math.abs(c) >= 1 ? 0 : look.depth * Math.sqrt(1 - c * c); }
    return rr >= 1 ? 0 : look.depth * Math.max(0, ratio(x, y, rr)) ** look.round;
  };
  const surface = (x, y) => { const z = height(x, y); return z + relief(type.deco, x, y, z); };
  const normal = (x, y) => {
    const e = 0.012, dx = (height(x + e, y) - height(x - e, y)) / (2 * e), dy = (height(x, y + e) - height(x, y - e)) / (2 * e);
    const l = Math.hypot(dx, dy, 1);
    return [-dx / l, -dy / l, 1 / l];
  };
  const inside = (x, y, margin = 1) => { const rr = Math.hypot(x, y) / radius(x, y); return rr < margin && rr > hole + (hole ? 1 - margin : 0); };
  /** Below 0 inside the body, above 0 outside: a smooth function to trace a finger's ray against. */
  const field = (x, y, z) => { const rr = Math.hypot(x, y) / radius(x, y), h = height(x, y); return z * z - h * h + Math.max(0, rr - 1) * 0.6 + (hole ? Math.max(0, hole - rr) * 0.6 : 0); };
  const outward = (x, y, z) => {
    const e = 0.02, g = [field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)], l = Math.hypot(...g) || 1;
    return g.map((v) => v / l);
  };
  /**
   * Where a ray first meets the resting body: { at, n } (n points outward), or null for a miss.
   * A ray that passes just outside the edge still counts (a fingertip is wide).
   */
  const trace = (o, d, slack = 0.07) => {
    const len = Math.hypot(...d), dir = d.map((v) => v / len), mid = -(o[0] * dir[0] + o[1] * dir[1] + o[2] * dir[2]);
    const p = (t) => o.map((v, i) => v + dir[i] * t), f = (t) => field(...p(t));
    const steps = 110, from = mid - 1.9, step = 3.8 / steps;
    let best = Infinity, bestT = mid;
    for (let i = 0; i <= steps; i++) {
      const t = from + i * step, v = f(t);
      if (v < 0) {
        let a = t - step, b = t;
        for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (f(m) < 0) b = m; else a = m; }
        const at = p(b);
        return { at, n: outward(...at) };
      }
      if (v < best) { best = v; bestT = t; }
    }
    if (best > slack) return null;
    const near = p(bestT), at = near.map((v) => v * 0.96);
    return { at, n: outward(...at) };
  };
  return { key, look, outline, field, outward, trace, extent: { x: ex, y: ey }, hole, height, surface, normal, inside, radius, mesh: (detail) => mesh(detail, { look, radius, height, hole, mid, half, deco: type.deco }) };
}

/** Closed, seamless grid mesh. `detail` is the number of steps around the outline. */
function mesh(detail, { look, radius, height, hole, mid, half, deco }) {
  const pos = [], idx = [];
  const A = detail;
  const at = (a) => { const t = (a / A) * TAU, c = Math.cos(t), s = Math.sin(t), r = radius(c, s); return [c * r, s * r]; };
  if (hole) {
    const B = Math.round(detail * 0.55);
    for (let a = 0; a < A; a++) { const [ox, oy] = at(a); for (let b = 0; b < B; b++) { const p = (b / B) * TAU, r = mid + half * Math.cos(p); pos.push(ox * r, oy * r, look.depth * Math.sin(p)); } }
    for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
      const p = a * B + b, q = ((a + 1) % A) * B + b, p1 = a * B + ((b + 1) % B), q1 = ((a + 1) % A) * B + ((b + 1) % B);
      idx.push(p, q, p1, q, q1, p1);
    }
  } else {
    const F = Math.round(detail * 0.42), K = Math.round(detail * 0.26), rings = F + K; // front rings, then a coarser back (its top shows from above)
    pos.push(0, 0, height(0, 0));
    for (let j = 1; j < rings; j++) {
      const front = j <= F, phi = front ? (j / F) * (Math.PI / 2) : Math.PI / 2 + ((j - F) / K) * (Math.PI / 2), rr = Math.sin(phi);
      for (let a = 0; a < A; a++) {
        const [ox, oy] = at(a), x = ox * rr, y = oy * rr;
        pos.push(x, y, j === F ? 0 : (front ? 1 : -1) * height(x, y));
      }
    }
    const last = pos.length / 3;
    pos.push(0, 0, -height(0, 0));
    const id = (j, a) => 1 + (j - 1) * A + (a % A);
    for (let a = 0; a < A; a++) { idx.push(0, id(1, a), id(1, a + 1)); idx.push(last, id(rings - 1, a + 1), id(rings - 1, a)); }
    for (let j = 1; j < rings - 1; j++) for (let a = 0; a < A; a++) idx.push(id(j, a), id(j + 1, a), id(j, a + 1), id(j + 1, a), id(j + 1, a + 1), id(j, a + 1));
  }
  const position = new Float32Array(pos), index = new Uint32Array(idx);
  // carve the relief along the plain body's normals, then take normals of the carved surface
  const plain = normals(position, index);
  for (let i = 0; i < position.length; i += 3) {
    const h = relief(deco, position[i], position[i + 1], position[i + 2]);
    if (h) for (let k = 0; k < 3; k++) position[i + k] += plain[i + k] * h;
  }
  return { position, index, normal: normals(position, index) };
}

export function normals(p, idx) {
  const n = new Float32Array(p.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
