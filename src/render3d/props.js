import * as T from '../../vendor/three/three.js';
import { painted } from './bench.js';

/**
 * One small familiar thing beside each squishy, so you can tell how big it is. Lengths are stage
 * units; the tray floor is y = 0. Each builder returns shapes that are merged into one mesh.
 * Colors stay pale, because the squishy should be the strongest color in the picture.
 */
const CREAM = '#f6ecdc', MILK = '#fbf6ec', WOOD = '#e6cfae', SAGE = '#cfdcc4', STEEL = '#c6cdd3', PINK = '#f6c9d1', ROSE = '#eba9b7';

const PROPS = {
  ...Object.fromEntries(['honey', 'boba', 'kiwi', 'cookie', 'bubble', 'shake', 'glitter', 'moon', 'melon', 'glaze', 'lemon', 'pancake'].map((key) => [key, () => spoon(-1.02, 0.96)])),
  mochi: () => spoon(-0.98, 0.94),
  butter: () => knife(-0.02, 0.90),
  bun: () => [paper(1.36, 1.02, 0, 0.02)],
  donut: () => dish(-1.0, 0.86, sprinkles),
  paw: () => yarn(-0.98, 0.62),
  berry: () => dish(-0.98, 0.80, cream),
  cube: () => tinyDie(-1.06, 0.90),
  heart: () => envelope(-0.92, 0.80),
};

/** What keeps a leaning squishy up; mostly hidden behind it. */
const RESTS = {
  donut: () => [painted(new T.SphereGeometry(1, 28, 18).scale(0.62, 0.30, 0.34).translate(0, 0.29, -0.74), '#fdf7f3')],
};

export function propFor(key) {
  const parts = [...(PROPS[key]?.() ?? []), ...(RESTS[key]?.() ?? [])];
  return parts.length ? merge(parts) : null;
}

function merge(parts) {
  const all = { position: [], normal: [], aColor: [], aShine: [] }, index = [];
  let base = 0;
  for (const g of parts) {
    for (const name in all) for (const v of g.getAttribute(name).array) all[name].push(v);
    const n = g.getAttribute('position').count;
    if (g.index) for (const i of g.index.array) index.push(i + base);
    else for (let i = 0; i < n; i++) index.push(i + base);
    base += n;
  }
  const out = new T.BufferGeometry();
  for (const name in all) out.setAttribute(name, new T.BufferAttribute(new Float32Array(all[name]), name === 'aShine' ? 1 : 3));
  out.setIndex(index);
  return out;
}

/** A turned shape, from a list of [radius, height], bottom to top along the outside. */
function turned(profile, seg = 40) {
  const pos = [], idx = [], m = profile.length;
  for (const [r, y] of profile) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); }
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Moves every point of a shape. */
function bend(g, fn) {
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn(p.getX(i), p.getY(i), p.getZ(i)));
  g.computeVertexNormals();
  return g;
}

function knife(x, z) {
  const put = (g) => g.rotateY(0.05).translate(x, 0, z);
  // a rounded spreading blade: thin, a little wider toward the tip
  const blade = bend(new T.SphereGeometry(1, 40, 16), (a, b, c) => [a * 0.40, 0.022 + b * 0.012, c * (0.062 + 0.014 * a) + (a < 0 ? 0 : 0.008)]);
  const neck = new T.CapsuleGeometry(0.019, 0.12, 4, 12).rotateZ(Math.PI / 2).translate(0.42, 0.026, 0);
  const handle = bend(new T.CapsuleGeometry(0.036, 0.40, 6, 16).rotateZ(Math.PI / 2), (a, b, c) => [a + 0.70, 0.034 + b * 0.8, c * (1 + 0.35 * a)]);
  return [painted(put(blade), STEEL, 0.5), painted(put(neck), STEEL, 0.5), painted(put(handle), WOOD, 0.06)].map((g) => g.translate(-0.28, 0, 0));
}

function spoon(x, z) {
  const put = (g) => g.rotateY(0.12).translate(x, 0, z);
  const bowl = bend(new T.SphereGeometry(1, 32, 18), (a, b, c) => [a * 0.17, 0.05 + (b > 0 ? -b * 0.026 : b * 0.045), c * 0.115]);
  const handle = bend(new T.CapsuleGeometry(0.021, 0.52, 6, 14).rotateZ(Math.PI / 2), (a, b, c) => [a + 0.42, 0.042 + b * 0.8 + 0.05 * Math.max(0, 0.12 - Math.abs(a + 0.12)), c * (1 + 0.5 * Math.max(0, a))]);
  return [painted(put(bowl), WOOD, 0.08), painted(put(handle), WOOD, 0.08)];
}

function paper(x, z, cx, cz) {
  const g = new T.PlaneGeometry(2 * x, 2 * z, 60, 46).rotateX(-Math.PI / 2);
  // soft folds, and corners that lift a little
  return painted(bend(g, (a, _, c) => {
    const edge = Math.max(Math.abs(a) / x, Math.abs(c) / z), corner = Math.max(0, Math.abs(a) / x + Math.abs(c) / z - 1.45);
    const fold = 0.010 * Math.sin(a * 7 + Math.sin(c * 5) * 1.4) + 0.008 * Math.sin(c * 9 - a * 3);
    return [a * 0.94 + cx, 0.012 + Math.max(0, fold) * edge + corner * corner * 0.5, c * 0.94 + cz];
  }), MILK);
}

function dish(x, z, fill) {
  const plate = turned([[0.001, 0.004], [0.10, 0.004], [0.17, 0.05], [0.195, 0.10], [0.19, 0.108], [0.175, 0.10], [0.14, 0.055], [0.001, 0.045]]);
  return [painted(plate.translate(x, 0, z), CREAM, 0.25), ...fill(x, z)];
}

function sprinkles(x, z) {
  const colors = ['#f2b6c1', '#f5dfa8', '#c3dccb', '#fbf6ec', '#cfc6e4'], out = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, r = 0.145 * Math.sqrt((i + 0.5) / 46);
    out.push(painted(new T.CapsuleGeometry(0.011, 0.034, 2, 6).rotateZ(Math.PI / 2).rotateY(i * 1.7).rotateX(0.3 * Math.sin(i * 5)).translate(x + Math.cos(a) * r, 0.092 + 0.022 * (1 - r / 0.15), z + Math.sin(a) * r), colors[i % 5], 0.12));
  }
  return out;
}

function cream(x, z) {
  // a swirl of whipped cream
  const swirl = bend(turned([[0.150, 0.075], [0.155, 0.10], [0.125, 0.145], [0.128, 0.165], [0.090, 0.205], [0.090, 0.222], [0.045, 0.262], [0.001, 0.305]], 60), (a, y, c) => {
    const t = Math.atan2(c, a), k = 1 + 0.10 * Math.cos(t * 6 + y * 22);
    return [a * k, y, c * k];
  });
  return [painted(swirl.translate(x, 0, z), '#fffaf0', 0.10)];
}

function yarn(x, z) {
  const r = 0.215, out = [painted(new T.SphereGeometry(r * 0.96, 26, 18).translate(x, r, z), SAGE)];
  // strands wound around it in a few directions
  for (const [k, [tx, tz]] of [[0.35, 0.2], [-0.7, 0.9], [1.2, -0.4]].entries()) for (let i = -4; i <= 4; i++) {
    const h = (i / 5) * r, ring = Math.sqrt(r * r - h * h);
    out.push(painted(hoop(ring, 0.017).translate(0, h, 0).rotateX(tx).rotateZ(tz).rotateY(k).translate(x, r + 0.012, z), k === 1 ? '#d8e2d0' : SAGE));
  }
  const tail = [];
  for (let i = 0; i <= 26; i++) { const t = i / 26; tail.push([x + 0.10 + t * 0.52, 0.016, z + 0.14 + 0.07 * Math.sin(t * 7) + t * 0.10]); }
  out.push(painted(tube(tail, 0.016), SAGE));
  return out;
}

export function hoop(radius, thick, seg = 40) {
  const line = [];
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; line.push([Math.cos(a) * radius, 0, Math.sin(a) * radius]); }
  return tube(line, thick);
}

function tube(line, thick, per = 7) {
  const pos = [], idx = [];
  line.forEach(([x, y, z], i) => {
    const [ax, , az] = line[Math.max(0, i - 1)], [bx, , bz] = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1;
    for (let j = 0; j <= per; j++) { const a = (j / per) * Math.PI * 2, s = Math.cos(a) * thick; pos.push(x - ((bz - az) / l) * s, y + Math.sin(a) * thick, z + ((bx - ax) / l) * s); }
  });
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < per; j++) { const a = i * (per + 1) + j, b = a + per + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function tinyDie(x, z) {
  const s = 0.15, turn = (g) => g.rotateY(-0.5).translate(x, s, z);
  // a ball pushed out into a cube with soft corners
  const box = bend(new T.SphereGeometry(1, 48, 32), (a, b, c) => { const k = s * 1.0 / (Math.abs(a) ** 7 + Math.abs(b) ** 7 + Math.abs(c) ** 7) ** (1 / 7); return [a * k, b * k, c * k]; });
  const out = [painted(turn(box), CREAM, 0.12)];
  const pip = (u, v, face) => { const g = new T.SphereGeometry(1, 12, 8).scale(0.028, 0.028, 0.006); if (face === 'top') g.translate(u, v, s).rotateX(-Math.PI / 2); else g.translate(u, v, s); if (face === 'side') g.rotateY(Math.PI / 2); out.push(painted(turn(g), '#d79aa8')); };
  pip(0, 0, 'top');
  for (const d of [-0.055, 0, 0.055]) pip(d, d, 'front');
  for (const d of [-0.05, 0.05]) pip(d, -d, 'side');
  return out;
}

function envelope(x, z) {
  const w = 0.30, h = 0.20, turn = (g) => g.rotateY(0.28).translate(x, 0, z);
  const flat = (g, y) => g.translate(0, y, 0);
  const flap = new T.BufferGeometry();
  flap.setAttribute('position', new T.BufferAttribute(new Float32Array([-w, 0.034, -h, 0, 0.050, 0.05, w, 0.034, -h]), 3));
  flap.setIndex([0, 1, 2]); flap.computeVertexNormals();
  const edge = (a, b) => painted(turn(tube([a, b], 0.006)), ROSE);
  return [
    painted(turn(flat(new T.BoxGeometry(2 * w, 0.026, 2 * h), 0.017)), MILK),
    painted(turn(flap), CREAM), edge([-w, 0.036, -h], [0, 0.050, 0.05]), edge([0, 0.050, 0.05], [w, 0.036, -h]),
    painted(turn(new T.SphereGeometry(1, 20, 12).scale(0.045, 0.018, 0.045).translate(0, 0.052, 0.04)), PINK, 0.2),
  ];
}
