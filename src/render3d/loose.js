import { TRAY } from '../config/stage3d.js';

/**
 * Loose pieces on the tray: wax flakes, sugar crystals and floam beads that broke off. They fly a
 * little, slide off the squishy, land inside the tray and come to rest. Plain numbers in stage units
 * (the tray floor is y = 0), so it runs in tests; bench.js draws them.
 */
export const MAX_LOOSE = 200;
const GRAVITY = 9.5, STEP = 1 / 60;
const EDGE = { x: TRAY.x - 0.16, z: TRAY.z - 0.16 };

const KINDS = {
  flake:   { bounce: 0.12, slide: 0.84, spin: 9 },
  crystal: { bounce: 0.25, slide: 0.72, spin: 12 },
  bead:    { bounce: 0.42, slide: 0.965, spin: 0 },   // bounces once, then rolls
};

export class Loose {
  constructor(max = MAX_LOOSE) {
    this.max = max;
    this.limit = max;       // lowered on slow devices
    this.pieces = [];       // oldest first
    this.version = 0;
    this.still = false;     // reduced motion: pieces simply appear where they'd come to rest
    this.time = 0;
  }

  limitTo(n) { this.limit = Math.min(n, this.max); while (this.pieces.length > this.limit) this.pieces.shift().home?.(); this.version++; }

  clear() { for (const p of this.pieces) p.home?.(); this.pieces = []; this.version++; }

  get moving() { return this.pieces.some((p) => !p.rest); }

  /**
   * @param p { kind, shape, at, out: direction it leaves in, speed, size: [x, y, z], tint, home }
   *          home() is called when the piece is recycled
   * @param solid how to keep it out of the body: (at) => null or the direction out
   */
  add(p, solid, random = Math.random) {
    while (this.pieces.length >= this.limit) this.pieces.shift().home?.();
    const r = () => random() * 2 - 1, k = p.speed ?? 1;
    const piece = {
      ...p, at: [...p.at], up: [...p.out], turn: random() * 6.28, age: 0, bounces: 0, rest: false,
      v: [p.out[0] * 1.1 * k + r() * 0.95, 0.7 * k + p.out[1] * 0.5 * k + random() * 0.5, p.out[2] * 0.75 * k + 0.2 + r() * 0.55],
      roll: [r(), r()], spin: r() * KINDS[p.kind].spin,
      // no two lie at quite the same angle or height
      lie: [r() * 0.17, r() * 0.17], lift: random() * 0.014,
    };
    this.pieces.push(piece);
    if (this.still) { for (let i = 0; i < 300 && !piece.rest; i++) this.#move(piece, STEP, solid); piece.rest = true; this.#lie(piece, 1); }
    this.version++;
  }

  step(dt, solid, nudge = false) {
    if (nudge) this.#push(solid);
    if (!this.moving) return;
    this.time = Math.min(this.time + dt, 0.1);
    for (; this.time >= STEP; this.time -= STEP) for (const p of this.pieces) if (!p.rest) this.#move(p, STEP, solid);
    this.version++;
  }

  /** A squashed body gets wider, and pushes whatever lies next to it aside. */
  #push(solid) {
    for (const p of this.pieces) {
      if (!p.rest) continue;
      const out = solid?.(p.at);
      if (!out) continue;
      const l = Math.hypot(out[0], out[2]) || 1;
      p.at[0] += (out[0] / l) * 0.02; p.at[2] += (out[2] / l) * 0.02;
      this.#keepIn(p);
      this.version++;
    }
  }

  #keepIn(p) {
    for (const [i, edge] of [[0, EDGE.x], [2, EDGE.z]]) if (Math.abs(p.at[i]) > edge) { p.at[i] = Math.sign(p.at[i]) * edge; p.v[i] *= -0.35; }
  }

  #lie(p, k) {
    if (p.kind === 'bead') return;
    const goal = [p.lie[0], 1, p.lie[1]], l = Math.hypot(...goal), up = p.up.map((v, i) => v + ((goal[i] / l) - v) * k), m = Math.hypot(...up) || 1;
    p.up = up.map((v) => v / m);
  }

  #move(p, dt, solid) {
    const kind = KINDS[p.kind], floor = p.kind === 'bead' ? p.size[0] : p.size[2] * 0.5 + p.size[0] * 0.13 + p.lift;
    p.age += dt;
    p.v[1] -= GRAVITY * dt;
    for (let i = 0; i < 3; i++) p.at[i] += p.v[i] * dt;
    const out = p.at[1] > floor ? solid?.(p.at) : null;
    if (out) {
      // slides down the side of the squishy instead of going through it
      const into = p.v[0] * out[0] + p.v[1] * out[1] + p.v[2] * out[2];
      for (let i = 0; i < 3; i++) { p.at[i] += out[i] * 0.03; if (into < 0) p.v[i] -= out[i] * into * 1.25; }
      p.v[0] += out[0] * 0.06; p.v[2] += out[2] * 0.06;
    }
    this.#keepIn(p);
    if (p.at[1] > floor) {
      // tumble
      const c = Math.cos(p.spin * dt), s = Math.sin(p.spin * dt), [x, y, z] = p.up;
      p.up = [x, y * c - z * s, y * s + z * c]; p.turn += p.roll[0] * dt * 4;
      if (p.age < 5) return;
    }
    p.at[1] = floor;
    p.v[1] = p.bounces++ === 0 && p.v[1] < -0.6 ? -p.v[1] * kind.bounce : 0;
    p.v[0] *= kind.slide; p.v[2] *= kind.slide;
    this.#lie(p, 0.35);
    const under = solid?.(p.at);
    if (under) { p.v[0] += under[0] * 0.08; p.v[2] += under[2] * 0.08; }
    if ((p.v[1] === 0 && Math.hypot(p.v[0], p.v[2]) < 0.02 && p.bounces > 8) || p.age > 6) { p.rest = true; this.#lie(p, 1); }
  }
}
