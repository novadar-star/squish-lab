import { seeded } from './pieces.js';

/**
 * One small tiling texture with the fine detail of every surface, made once when the page loads.
 * Reading it is much cheaper than working the detail out for every pixel, and it blurs cleanly with distance.
 *   r = open bubbles and pits   g = fine grain   b = long pulled strands   (all 0..255, 128 = flat for g and b)
 */
export const DETAIL_SIZE = 256;

export function paintDetail(n = DETAIL_SIZE) {
  const rand = seeded(5), out = new Uint8Array(n * n * 4), wrap = (v) => ((v % n) + n) % n;
  // smooth random hills that repeat at the edges; `w` x `h` = how many across
  const hills = (w, h) => {
    const grid = Float32Array.from({ length: w * h }, () => rand()), ease = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const u = (x / n) * w, v = (y / n) * h, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j), at = (p, q) => grid[(q % h) * w + (p % w)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const fine = [hills(32, 32), hills(64, 64), hills(128, 128)], strands = [hills(5, 40), hills(9, 90)];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (y * n + x) * 4;
    out[k + 1] = 255 * (fine[0](x, y) * 0.4 + fine[1](x, y) * 0.35 + fine[2](x, y) * 0.25);
    out[k + 2] = 255 * (strands[0](x, y) * 0.6 + strands[1](x, y) * 0.4);
    out[k + 3] = 255;
  }
  // bubbles: a few big ones, many small, each a bowl with a crisp edge
  for (let i = 0; i < 210; i++) {
    const r = 1.8 + 8.5 * rand() ** 3.2, cx = rand() * n, cy = rand() * n, deep = 0.55 + 0.45 * rand(), reach = Math.ceil(r + 1);
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
      const px = Math.floor(cx) + x, py = Math.floor(cy) + y, d = Math.hypot(px + 0.5 - cx, py + 0.5 - cy) / r;
      if (d >= 1) continue;
      const k = (wrap(py) * n + wrap(px)) * 4;
      out[k] = Math.max(out[k], 255 * deep * Math.min(1, (1 - d) * 2.2) * (0.75 + 0.25 * (1 - d * d)));
    }
  }
  return out;
}
