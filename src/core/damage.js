/**
 * Where a crunchy surface has been crushed: a small grid over the squishy (in units of R, x right, y up),
 * 0 = whole, 255 = fully broken. It builds up under a finger, stays while you keep going,
 * and heals while the squishy rests. The realistic renderer reads it as a texture.
 */
export const DAMAGE_RES = 96;
export const DAMAGE_SPAN = 2; // the grid covers -2R … 2R both ways

const SPREAD = 0.24;    // radius of the crushed patch around a finger, in R
const BUILD = 5;        // per second at full depth
const HEAL = 1.1;       // per second, once healing starts

export class Damage {
  constructor(res = DAMAGE_RES) {
    this.res = res;
    this.field = new Float32Array(res * res);
    this.bytes = new Uint8Array(res * res);
    this.any = false;
    this.version = 0; // bumps whenever `bytes` changes
  }

  clear() {
    if (!this.any) return;
    this.field.fill(0); this.bytes.fill(0);
    this.any = false; this.version++;
  }

  /** @param crush 0..1, how brittle the filling is; healing = the squishy has rested long enough */
  step(contacts, R, crush, healing, dt) {
    let changed = false;
    if (healing && this.any) {
      const k = Math.exp(-dt * HEAL);
      let left = false;
      for (let i = 0; i < this.field.length; i++) {
        const v = this.field[i] * k;
        this.field[i] = v < 0.004 ? 0 : v;
        if (this.field[i]) left = true;
      }
      this.any = left;
      changed = true;
    }
    if (crush > 0) {
      for (const c of contacts) if (c.held && c.depth > 0.05) { this.#crush(c.x / R, -c.y / R, c.depth, crush, dt); changed = true; }
    }
    if (changed) {
      for (let i = 0; i < this.field.length; i++) this.bytes[i] = Math.round(this.field[i] * 255);
      this.version++;
    }
  }

  #crush(x, y, depth, crush, dt) {
    const { res, field } = this, cell = (2 * DAMAGE_SPAN) / res, reach = SPREAD * (0.7 + 0.6 * depth);
    const span = Math.ceil((reach * 2.4) / cell);
    const ci = Math.floor((x + DAMAGE_SPAN) / cell), cj = Math.floor((y + DAMAGE_SPAN) / cell);
    for (let j = Math.max(0, cj - span); j <= Math.min(res - 1, cj + span); j++) {
      for (let i = Math.max(0, ci - span); i <= Math.min(res - 1, ci + span); i++) {
        const dx = (i + 0.5) * cell - DAMAGE_SPAN - x, dy = (j + 0.5) * cell - DAMAGE_SPAN - y;
        // never past what this press can do, so a light touch only cracks a little
        const goal = Math.exp(-(dx * dx + dy * dy) / (2 * reach * reach)) * Math.min(1, depth * crush * 1.15);
        const k = j * res + i;
        if (goal > field[k]) field[k] += (goal - field[k]) * Math.min(1, dt * BUILD * (0.4 + depth));
      }
    }
    this.any = true;
  }

  /** Damage at a point in units of R (y up), 0..1. */
  at(x, y) {
    const cell = (2 * DAMAGE_SPAN) / this.res;
    const i = Math.floor((x + DAMAGE_SPAN) / cell), j = Math.floor((y + DAMAGE_SPAN) / cell);
    return i < 0 || j < 0 || i >= this.res || j >= this.res ? 0 : this.field[j * this.res + i];
  }
}
