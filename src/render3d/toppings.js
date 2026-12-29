import { TAU } from '../core/math.js';
import { cover, seeded } from './pieces.js';

/**
 * What's pressed into the top of a slime: honey cubes, boba, kiwi, cookies, foam beads, sugar hearts.
 * Pure data like pieces.js; each entry of `type.toppings` (config/squishies.js) becomes one or more kinds
 * of piece, spread over the upper part of the heap. Things with more than one color are built from layers.
 */
export function toppings(solid, type) {
  const groups = new Map(), taken = [];
  let root;                 // the spot on the slime the next pieces belong to
  const put = (kind, piece) => { piece.root = root; if (!groups.has(kind)) groups.set(kind, []); groups.get(kind).push(piece); };
  (type.toppings ?? []).forEach((t, n) => {
    const rand = seeded(91 + n), big = t.size[1] > 0.1;
    const { points } = cover(solid, t.count, t.gap, 40 + n * 7, { keep: ([x, y, z], up) => y > (big ? 0.16 : 0.02) && up[1] > -0.1 && !taken.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < p[3] + t.size[0]) });
    for (const p of points) {
      root = p.at;
      const s = t.size[0] + rand() * (t.size[1] - t.size[0]), lean = [0, 1, 2].map(() => (rand() - 0.5) * 2 * (t.tilt ?? 0));
      const raw = p.up.map((v, i) => v + lean[i]), l = Math.hypot(...raw) || 1, up = raw.map((v) => v / l), turn = rand() * TAU, tint = t.tints[Math.floor(rand() * t.tints.length)];
      const at = (d) => p.at.map((v, i) => v + p.up[i] * d);   // d = how far it stands out of the slime
      if (big) taken.push([...p.at, s * 0.9]);
      switch (t.kind) {
        case 'chunk': put('chunk', { at: at(s * 0.45), up, size: [s, s, s], turn, tint }); break;
        case 'crumb': put('crumb', { at: at(s * 0.3), up, size: [s, s * (0.6 + rand() * 0.5), s * (0.5 + rand() * 0.5)], turn, tint }); break;
        case 'kiwi': {
          const c = at(s * 0.25);
          put('slice', { at: c, up, size: [s, s, 0.030], turn, tint }); put('peel', { at: c, up, size: [s * 1.05, s * 1.05, 0.024], turn, tint: '#7a5a34' });
          put('slice', { at: c, up, size: [s * 0.34, s * 0.30, 0.036], turn, tint: '#f1f5cf' }); put('pips', { at: c, up, size: [s, s, 0.036], turn, tint: '#2b2a1c' });
          break;
        }
        case 'cookie': {
          const c = at(s * 0.3), layer = (d) => c.map((v, i) => v + up[i] * d);
          put('biscuit', { at: layer(-0.05), up, size: [s, s, 0.032], turn, tint }); put('slice', { at: c, up, size: [s * 0.92, s * 0.92, 0.034], turn, tint: '#fffaf0' });
          put('biscuit', { at: layer(0.05), up, size: [s, s, 0.032], turn, tint });
          break;
        }
        case 'love': put('love', { at: at(s * 0.35), up, size: [s, s, s * 0.8], turn, tint }); break;
        default: put(t.kind, { at: at(s * 0.45), up, size: [s, s, s], turn, tint });
      }
    }
  });
  return [...groups].map(([kind, list]) => ({ kind, list }));
}
