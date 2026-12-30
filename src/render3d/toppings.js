import { TAU } from '../core/math.js';
import { cover, seeded } from './pieces.js';

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** The point on a solid that lies most in a given direction from its middle. */
function nearest(solid, way) {
  const { position: P, normal: N } = solid.mesh(60), w = unit(way);
  let best = -Infinity, at = 0;
  for (let i = 0; i < P.length; i += 3) { const d = (P[i] * w[0] + P[i + 1] * w[1] + P[i + 2] * w[2]) / (Math.hypot(P[i], P[i + 1], P[i + 2]) || 1); if (d > best) { best = d; at = i; } }
  return { at: [P[at], P[at + 1], P[at + 2]], up: unit([N[at], N[at + 1], N[at + 2]]) };
}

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
    // `spots` are chosen places (directions from the middle) for the one or two big pieces; the rest is scattered
    const points = t.spots ? t.spots.map((way) => nearest(solid, way)) : cover(solid, t.count, t.gap, 40 + n * 7, { keep: ([x, y, z], up) => y > (big ? 0.16 : 0.02) && up[1] > -0.1 && !taken.some((p) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < p[3] + t.size[0]) }).points;
    for (const p of points) {
      root = p.at;
      const s = t.size[0] + rand() * (t.size[1] - t.size[0]), lean = [0, 1, 2].map(() => (rand() - 0.5) * 2 * (t.tilt ?? 0));
      const raw = p.up.map((v, i) => v + lean[i]), l = Math.hypot(...raw) || 1, up = t.face ? unit(t.face) : raw.map((v) => v / l), turn = t.spots ? t.turn ?? 0 : rand() * TAU, tint = t.tints[Math.floor(rand() * t.tints.length)];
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
        case 'lemon': {
          const c = at(s * 0.25);
          put('peel', { at: c, up, size: [s * 1.06, s * 1.06, 0.026], turn, tint: '#f6bd1e' }); put('slice', { at: c, up, size: [s, s, 0.030], turn, tint: '#fff6cf' });
          put('segments', { at: c, up, size: [s, s, 0.036], turn, tint });
          break;
        }
        case 'wedge': {   // half a slice of watermelon standing up: rind, white, flesh, seeds. One spot, so it moves as one.
          const c = at(s * 0.10), layer = (kind, k, thick, color) => put(kind, { at: c, up, size: [s * k, s * k, thick], turn, tint: color });
          layer('half', 1, 0.052, '#3f9a45'); layer('half', 0.93, 0.058, '#eaf7d2'); layer('half', 0.86, 0.064, tint); layer('seeds', 0.86, 0.068, '#2b1d1c');
          break;
        }
        case 'ring': {    // a whole donut
          const c = at(s * 0.16), layer = (kind, color, more = 0) => put(kind, { at: c, up, size: [s, s, s], turn: turn + more, tint: color });
          layer('ring', '#dba463'); layer('icing', tint);
          ['#ffd84f', '#5cc8f2', '#ffffff', '#8be08b'].forEach((color, i) => layer('jimmies', color, i * 1.31));
          break;
        }
        case 'raspberry': put('raspberry', { at: at(s * 0.55), up, size: [s, s, s], turn, tint }); break;
        case 'blueberry': put('pearl', { at: at(s * 0.5), up, size: [s, s, s * 0.9], turn, tint }); put('crownlet', { at: at(s * 0.5), up, size: [s, s, s * 0.9], turn, tint: '#2a3566' }); break;
        case 'love': put('love', { at: at(s * 0.35), up, size: [s, s, s * 0.8], turn, tint }); break;
        default: put(t.kind, { at: at(s * 0.45), up, size: [s, s, s], turn, tint });
      }
    }
  });
  return [...groups].map(([kind, list]) => ({ kind, list }));
}
