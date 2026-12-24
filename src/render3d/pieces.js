import { TAU } from '../core/math.js';
import { FIXED } from '../config/palette.js';
import { SEEDS, icingOuter, ICING_INNER, slitDistance } from './solid.js';

/**
 * Where the small solid pieces sit: floam beads, sugar crystals, sprinkles, sesame, strawberry seeds
 * and leaves. Pure data (positions in units of R, y up), so it's unit-tested; studio.js draws them.
 * Each piece: { at, up, size: [x, y, z], turn, tint }. A tint of null means "the body's color".
 */

/** Small seeded generator, so a squishy looks the same every time you open it. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Spreads points evenly over the front of a solid, no closer than `gap`, following its slopes. */
export function scatter(solid, count, gap, seed, { margin = 0.985, keep = () => true, tries = 40 } = {}) {
  const rand = seeded(seed), out = [], cell = gap, grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let n = 0; n < count * tries && out.length < count; n++) {
    const x = (rand() * 2 - 1) * solid.extent.x, y = (rand() * 2 - 1) * solid.extent.y, luck = rand();
    if (!solid.inside(x, y, margin) || !keep(x, y)) continue;
    const up = solid.normal(x, y);
    if (luck > 0.3 / Math.max(0.3, up[2]) ) continue; // steep sides have more surface per unit of x, y
    const z = solid.surface(x, y);
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    let ok = true;
    for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1 && ok; j++) for (let k = -1; k <= 1 && ok; k++) {
      for (const q of grid.get(`${cx + i},${cy + j},${cz + k}`) ?? []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < gap * gap) { ok = false; break; }
    }
    if (!ok) continue;
    const k = key(x, y, z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([x, y, z]);
    out.push({ at: [x, y, z], up });
  }
  return { points: out, rand };
}

const sink = (p, d) => ({ ...p, at: p.at.map((v, i) => v - p.up[i] * d) });

/** Keeps bits off the face so expressions stay readable. */
const offFace = (face) => (x, y) => !face || Math.abs(x) > face.s * 0.56 || Math.abs(y + face.y) > face.s * 0.24;

export function bodyPieces(solid, type) {
  switch (type.deco) {
    case 'donut': {
      const face = offFace(type.face);
      const { points, rand } = scatter(solid, 92, 0.105, 11, {
        margin: 0.9,
        keep: (x, y) => { const r = Math.hypot(x, y); return r > ICING_INNER + 0.07 && r < icingOuter(Math.atan2(y, x)) - 0.07 && face(x, y); },
      });
      return [{ kind: 'sprinkle', list: points.map((p) => ({ ...p, size: [1, 1, 1], turn: rand() * TAU, tint: FIXED.sprinkles[Math.floor(rand() * FIXED.sprinkles.length)] })) }];
    }
    case 'bun': {
      const { points, rand } = scatter(solid, 46, 0.12, 5, { margin: 0.9, keep: (x, y) => y > 0.18 + 0.12 * Math.sin(x * 9) && slitDistance(x, y) > 0.1 });
      return [{ kind: 'sesame', list: points.map((p) => ({ ...sink(p, 0.002), size: [0.040, 0.024, 0.013], turn: rand() * TAU, tint: rand() > 0.3 ? '#fbeccb' : '#f1d9a6' })) }];
    }
    case 'berry': {
      const face = offFace(type.face);
      const list = SEEDS.filter(([x, y]) => solid.inside(x, y, 0.94) && face(x, y)).map(([x, y]) => ({ at: [x, y, solid.surface(x, y) + 0.004], up: solid.normal(x, y), size: [0.021, 0.034, 0.013], turn: 0, tint: FIXED.seed }));
      const top = solid.radius(0, 1) * 0.93, rand = seeded(3), leaves = [];
      for (let i = 0; i < 9; i++) leaves.push({ at: [0, top, 0], up: [0, 1, 0], size: [0.92 + rand() * 0.22, 0.9 + rand() * 0.2, 0.9 + rand() * 0.25], turn: (i / 9) * TAU + rand() * 0.2, tint: rand() > 0.5 ? '#4a9f45' : '#3b8a3d' });
      return [{ kind: 'seed', list }, { kind: 'leaf', list: leaves }, { kind: 'stem', list: [{ at: [0, top, 0], up: [0, 1, 0], size: [1, 1, 1], turn: 0.4, tint: '#6fa84a' }] }];
    }
    default: return [];
  }
}

export function fillingPieces(solid, type, look) {
  const face = offFace(type.face);
  if (look.bits === 'beads') {
    const { points, rand } = scatter(solid, 620, 0.088, 21, { keep: face });
    return [{ kind: 'bead', list: points.map((p) => { const s = 0.040 + rand() * 0.018; return { ...sink(p, s * 0.25), size: [s, s, s], turn: 0, tint: null, tone: rand() }; }) }];
  }
  if (look.bits === 'crystals') {
    const { points, rand } = scatter(solid, 1500, 0.034, 31, { keep: (x, y) => face(x, y) });
    return [{ kind: 'crystal', list: points.map((p) => { const s = 0.009 + rand() ** 2 * 0.013; return { ...sink(p, -s * 0.15), size: [s, s * (0.8 + rand() * 0.5), s], turn: rand() * TAU, tint: '#ffffff', tone: rand() }; }) }];
  }
  return [];
}
