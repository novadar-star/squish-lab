/**
 * Where a crunchy surface has been crushed: a small 3D grid around the squishy (in units of R, x right,
 * y up, z toward the viewer), 0 = whole, 255 = fully broken. Being 3D, it can hold a crack on the top or
 * the side as well as on the front. It builds up under a finger, stays while you keep going, and heals
 * while the squishy rests. The realistic renderer reads it as a texture.
 */
export const DAMAGE_RES = 48;
export const DAMAGE_SPAN = 1.5; // the grid covers -1.5R … 1.5R every way

const SPREAD = 0.24;    // radius of the crushed patch around a finger, in R
const BUILD = 5;        // per second at full depth
const HEAL = 1.1;       // per second, once healing starts

export class Damage {
  constructor(res = DAMAGE_RES) {
    this.res = res;
    this.field = new Float32Array(res ** 3);
    this.bytes = new Uint8Array(res ** 3);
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
    const { field, bytes } = this;
    if (healing && this.any) {
      const k = Math.exp(-dt * HEAL);
      let left = false;
      for (let i = 0; i < field.length; i++) {
        if (!field[i]) continue;
        const v = field[i] * k;
        field[i] = v < 0.004 ? 0 : v;
        bytes[i] = field[i] * 255 + 0.5;
        if (field[i]) left = true;
      }
      this.any = left;
      changed = true;
    }
    if (crush > 0) {
      for (const c of contacts) if (c.held && c.depth > 0.05) { this.#crush(c.spot?.at ?? [c.x / R, -c.y / R, 0], c.depth, crush, dt); changed = true; }
    }
    if (changed) this.version++;
  }

  #crush([x, y, z], depth, crush, dt) {
    const { res, field, bytes } = this, cell = (2 * DAMAGE_SPAN) / res, reach = SPREAD * (0.7 + 0.6 * depth);
    const span = Math.ceil((reach * 2.4) / cell), max = Math.min(1, depth * crush * 1.15), k = Math.min(1, dt * BUILD * (0.4 + depth));
    const at = (v) => Math.floor((v + DAMAGE_SPAN) / cell), from = (v) => Math.max(0, at(v) - span), to = (v) => Math.min(res - 1, at(v) + span);
    const off = (i, v) => ((i + 0.5) * cell - DAMAGE_SPAN - v) ** 2;
    for (let l = from(z); l <= to(z); l++) for (let j = from(y); j <= to(y); j++) for (let i = from(x); i <= to(x); i++) {
      // never past what this press can do, so a light touch only cracks a little
      const goal = Math.exp(-(off(i, x) + off(j, y) + off(l, z)) / (2 * reach * reach)) * max, n = (l * res + j) * res + i;
      if (goal > field[n]) { field[n] += (goal - field[n]) * k; bytes[n] = field[n] * 255 + 0.5; }
    }
    this.any = true;
  }

  /** Damage at a point in units of R (y up), 0..1. */
  at(x, y, z = 0) {
    const cell = (2 * DAMAGE_SPAN) / this.res, [i, j, l] = [x, y, z].map((v) => Math.floor((v + DAMAGE_SPAN) / cell));
    return [i, j, l].some((v) => v < 0 || v >= this.res) ? 0 : this.field[(l * this.res + j) * this.res + i];
  }
}
