import { DAMAGE_RES, DAMAGE_SPAN } from './damage.js';

const SIZE = 0.17;   // how much wax one chip takes with it, in R
const REACH = 0.5;    // chips come loose this close to a finger, in R

/**
 * The thin wax shell. It starts whole, loses a chip at a time where it's pressed, and stays gone
 * until it gets a new coat. `bytes` is a 3D grid like the one in damage.js: 0 = wax, 255 = bare.
 * Units are R, y up.
 *
 * @param points  spots spread evenly over everything you can see of the body: [{ at, up }]
 */
export class Coat {
  constructor(points) {
    this.all = points;
    this.bytes = new Uint8Array(DAMAGE_RES ** 3);
    this.version = 0;
    this.renew();
  }

  renew() {
    this.remaining = this.all.slice();
    this.bytes.fill(0);
    this.version++;
  }

  /** Share of the shell still on, 1 = whole. */
  get left() { return this.remaining.length / this.all.length; }

  /** Breaks off one chip near `at`; where the wax is already gone it takes the closest that's left. Returns { at, up } or null. */
  chip(at, random = Math.random) {
    if (!this.remaining.length) return null;
    const far = (p) => Math.hypot(p.at[0] - at[0], p.at[1] - at[1], p.at[2] - at[2]);
    let best = null, bestAt = Infinity;
    // mostly the closest, but not always, so the hole gets an uneven edge
    for (const p of this.remaining) { const d = far(p) + random() * REACH * 0.55; if (d < bestAt) { bestAt = d; best = p; } }
    this.#clear(best.at);
    this.remaining = this.remaining.filter((p) => Math.hypot(p.at[0] - best.at[0], p.at[1] - best.at[1], p.at[2] - best.at[2]) > SIZE * 0.92);
    // the last scraps go together, so it always ends clean
    if (this.left < 0.03) { this.remaining = []; this.bytes.fill(255); }
    this.version++;
    return best;
  }

  #clear([x, y, z]) {
    const cell = (2 * DAMAGE_SPAN) / DAMAGE_RES, reach = SIZE * 1.75, at = (v) => Math.floor((v + DAMAGE_SPAN) / cell), clip = (v) => Math.max(0, Math.min(DAMAGE_RES - 1, v));
    for (let l = clip(at(z - reach)); l <= clip(at(z + reach)); l++) for (let j = clip(at(y - reach)); j <= clip(at(y + reach)); j++) for (let i = clip(at(x - reach)); i <= clip(at(x + reach)); i++) {
      const d = Math.hypot((i + 0.5) * cell - DAMAGE_SPAN - x, (j + 0.5) * cell - DAMAGE_SPAN - y, (l + 0.5) * cell - DAMAGE_SPAN - z);
      const v = Math.max(0, Math.min(1, (reach - d) / (reach - SIZE * 0.55))) * 255, n = (l * DAMAGE_RES + j) * DAMAGE_RES + i;
      if (v > this.bytes[n]) this.bytes[n] = v;
    }
  }
}
