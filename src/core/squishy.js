import { TAU, rnd } from './math.js';
import { makeShape, radiusAt, SHAPE_RES } from './shape.js';
import { Damage } from './damage.js';

const SPRING_SMOOTHING = 1800; // neighbor coupling along the outline
const DENT_FALLOFF = 0.5;      // how wide a press spreads, as a fraction of R
const DENT_DEPTH = 0.24;       // how far the rim pulls in near a press
const BULGE = 0.05;            // how far the rest of the rim pushes out
const TRAIL_SPACING = 0.18;    // kneading leaves a dent every this many R of travel
const MAX_IMPRINTS = 20;       // lingering dents kept at once
const STRETCH_MAX = 0.38;       // longest pull: about 1.46 times as wide, and thinner to match
const SQUEEZE_MAX = 0.27;       // furthest two fingers can push it together
const HEAL_DELAY = 0.4;        // seconds of rest before a crunchy surface starts re-forming
const HEAL_RATE = 1.2;         // per second; a worn coat is ~95% fresh again after about 2.5 s of rest

/**
 * The squishy's physical state: a ring of springy outline points, a global squash spring,
 * and any number of simultaneous contacts (fingers, hands, the keyboard, previews).
 *
 * Units are pixels; `R` is the rest radius and is set by the renderer on resize.
 * Emits 'press' and 'release' with the contact so audio and UI can react.
 */
export class Squishy {
  constructor(type, filling) {
    const n = SHAPE_RES;
    this.n = n;
    this.offsets = new Float32Array(n);   // radial offset of each outline point
    this.velocity = new Float32Array(n);
    this.targets = new Float32Array(n);
    this.R = 100;
    this.riseScale = 0.22;                // multiplies each body's rise speed (lower = slower, like memory foam)
    this.restTime = 0;                    // seconds since the last finger let go
    this.imprintCount = 0;
    this.contacts = new Map();
    this.totalDepth = 0;
    this.squash = 0;
    this.squashVel = 0;
    this.center = { x: 0, y: 0 };         // drift toward where it's pressed (kneading)
    this.centerVel = { x: 0, y: 0 };
    this.stretch = { amount: 0, vel: 0, angle: 0, goal: 0 }; // pulled long (+) or pushed together (-), along `angle` on screen
    this.pair = null;                     // the two fingers doing it
    this.stretchy = false;                // only the 3D look can show it
    this.active = null;                   // the contact doing the most work right now
    this.wear = { coat: 1, skin: 1 };     // filling coat and body surface (glaze/crust), 1 = fresh
    this.cracks = [];
    this.damage = new Damage();           // where a crunchy surface has been crushed (realistic look)
    this.shell = null;                    // the wax still on it (core/coat.js), set by the 3D look only
    this.surface = null;                  // (x, y) → 3D spot, set once the 3D look has loaded
    this.listeners = { press: [], release: [] };
    this.setType(type);
    this.setFilling(filling);
  }

  on(event, fn) { this.listeners[event].push(fn); }
  emit(event, payload) { for (const fn of this.listeners[event]) fn(payload); }

  setType(type) {
    this.type = type;
    this.shape = makeShape(type.shape, this.n);
    // how far the outline reaches horizontally and vertically, in units of R (for fitting it on screen)
    let x = 0, y = 0;
    for (let i = 0; i < this.n; i++) {
      const a = (i / this.n) * TAU;
      x = Math.max(x, Math.abs(Math.cos(a)) * this.shape[i]);
      y = Math.max(y, Math.abs(Math.sin(a)) * this.shape[i]);
    }
    this.extent = { x, y: y + (type.crown ?? 0) };
    this.wear.skin = 1;
    this.cracks = [];
    this.damage.clear();
  }

  setFilling(filling) {
    this.filling = filling;
    this.wear.coat = 1;
    this.cracks = [];
    this.damage.clear();
  }

  refreshSurface() {
    this.wear.coat = 1;
    this.wear.skin = 1;
    this.cracks = [];
    this.damage.clear();
  }

  /** 1 while the coat is whole; without its wax the body is soft and hardly crumples. */
  get crispness() { return this.shell ? 0.3 + 0.7 * this.shell.left : 1; }

  /** How much it breaks under a finger: the filling's crunch or the body's own. Wet fillings stay whole. */
  get crush() { return this.filling.crush ? Math.max(this.filling.crush, this.type.crush ?? 0) : 0; }

  jiggle(amount) {
    for (let i = 0; i < this.n; i++) this.velocity[i] += rnd(-amount, amount);
  }

  /** Keeps a point inside the body so presses always land on the squishy. */
  clampToBody(x, y) {
    const len = Math.hypot(x, y);
    // a ring has nothing in the middle: press its inner edge instead
    const min = this.type.hole ? this.R * (this.type.hole + 0.16) : 0;
    if (len < min) return len ? [(x * min) / len, (y * min) / len] : [0, min];
    const max = this.R * radiusAt(this.shape, Math.atan2(y, x)) * 0.88;
    return len > max ? [(x * max) / len, (y * max) / len] : [x, y];
  }

  /** True when a point is on the squishy (with a little forgiveness at the edge). */
  hits(x, y, spot) {
    if (spot !== undefined) return !!spot; // the 3D look has already looked for the surface under the finger
    return Math.hypot(x, y) <= this.R * radiusAt(this.shape, Math.atan2(y, x)) * 1.08;
  }

  // ---- contacts ----

  /**
   * @param spot  where it lands on the 3D body: { at: [x, y, z], n: [x, y, z] } in units of R, y up.
   *              Left out (hands, keyboard, previews), it's found on the front of the body.
   */
  press(id, x, y, pressure = 1, now = performance.now(), spot = null) {
    [x, y] = this.clampToBody(x, y);
    const c = this.contacts.get(id) || { id, depth: 0, prev: 0, speed: 0, work: 0, seed: Math.random() };
    spot ??= this.surface?.(x, y) ?? null;
    Object.assign(c, { x, y, spot, pressure, held: true, last: { x, y, t: now }, trailFrom: { x, y, spot } });
    this.contacts.set(id, c);
    this.active = c;
    this.emit('press', c);
  }

  move(id, x, y, pressure = null, now = performance.now(), spot = null) {
    const c = this.contacts.get(id);
    if (!c || !c.held) return;
    if (this.pulling) { if (pressure != null) c.pressure = pressure; return; } // the fingers hold on to where they are
    [x, y] = this.clampToBody(x, y);
    const dt = Math.max(1, now - c.last.t) / 1000;
    c.speed = c.speed * 0.6 + (Math.hypot(x - c.last.x, y - c.last.y) / dt) * 0.4;
    c.last = { x, y, t: now };
    c.x = x;
    c.y = y;
    c.spot = spot ?? this.surface?.(x, y) ?? null;
    if (pressure != null) c.pressure = pressure;
    // kneading leaves dents behind that rise on their own
    if (c.depth > 0.25 && Math.hypot(x - c.trailFrom.x, y - c.trailFrom.y) > this.R * TRAIL_SPACING) {
      this.#leaveImprint(c.trailFrom, c.depth * 0.8);
      c.trailFrom = { x, y, spot: c.spot };
    }
  }

  /** A released dent with no finger in it: it only rises. Oldest ones are dropped past the cap. */
  #leaveImprint({ x, y, spot }, depth) {
    const id = `imprint${++this.imprintCount}`;
    this.contacts.set(id, { id, x, y, spot, depth, prev: depth, speed: 0, work: 0, pressure: 0, held: false, imprint: true, seed: Math.random() });
    const imprints = [...this.contacts.values()].filter((c) => c.imprint);
    for (const old of imprints.slice(0, Math.max(0, imprints.length - MAX_IMPRINTS))) this.contacts.delete(old.id);
  }

  /**
   * Where a finger or fist really is, in pixels, on the body or not. Two of them pulling apart stretch
   * the squishy; pushing together makes it bulge.
   */
  reach(id, x, y, now = performance.now()) {
    const c = this.contacts.get(id);
    if (!c?.held) return;
    if (c.reach) c.pull = Math.hypot(x - c.reach.x, y - c.reach.y) / Math.max(0.004, (now - c.reach.t) / 1000);
    c.reach = { x, y, t: now };
    if (!this.stretchy) return;
    const s = this.stretch, two = [...this.contacts.values()].filter((o) => o.held && o.reach);
    if (two.length < 2) { this.pair = null; return; }
    const [a, b] = two, dx = b.reach.x - a.reach.x, dy = b.reach.y - a.reach.y, apart = Math.max(this.R * 0.25, Math.hypot(dx, dy));
    if (!this.pair || this.pair.ids !== a.id + b.id) this.pair = { ids: a.id + b.id, apart, from: Math.abs(s.amount) > 0.03 ? s.amount : 0 };
    const pull = this.pair.from + Math.log(apart / this.pair.apart) * 0.8;
    s.goal = pull > 0 ? STRETCH_MAX * Math.tanh(pull / STRETCH_MAX) : SQUEEZE_MAX * Math.tanh(pull / SQUEEZE_MAX);
    // the axis follows the fingers, as a line: turning it half way round changes nothing
    let turn = Math.atan2(dy, dx) - s.angle;
    turn -= Math.PI * Math.round(turn / Math.PI);
    s.angle += Math.abs(s.amount) < 0.04 ? turn : turn * 0.25;
    if (this.pulling) for (const o of two) o.speed = o.speed * 0.7 + Math.min(this.R * 6, o.pull ?? 0) * 0.3; // you hear it stretch
  }

  /** True once two fingers are clearly pulling or pushing, not just kneading. */
  get pulling() { return !!this.pair && Math.abs(this.stretch.goal) > 0.06; }

  release(id) {
    const c = this.contacts.get(id);
    if (!c || !c.held) return;
    c.held = false;
    if (this.pair?.ids.includes(id)) { this.pair = null; this.stretch.goal = 0; }
    this.emit('release', c);
  }

  isHeld(id) { return !!this.contacts.get(id)?.held; }

  /** True when nothing is moving: no contacts, and the body and outline have come to rest. */
  get settled() {
    if (this.contacts.size || Math.abs(this.squash) > 0.002 || Math.abs(this.squashVel) > 0.01) return false;
    if (Math.abs(this.stretch.amount) > 0.002 || Math.abs(this.stretch.vel) > 0.01) return false;
    if (this.damage.any) return false; // still healing
    if (Math.abs(this.centerVel.x) + Math.abs(this.centerVel.y) > 0.05) return false;
    for (let i = 0; i < this.n; i++) if (Math.abs(this.offsets[i]) > 0.05 || Math.abs(this.velocity[i]) > 0.5) return false;
    return true;
  }

  /** True when nothing moves fast enough to notice: nobody is touching it, and it's only healing, or rising the last little bit. */
  get calm() {
    for (const c of this.contacts.values()) if (c.held || c.depth > 0.10) return false;
    if (Math.abs(this.squashVel) > 0.12 || Math.abs(this.stretch.vel) > 0.12) return false;
    return Math.abs(this.centerVel.x) + Math.abs(this.centerVel.y) < 6 && this.velocity.every((v) => Math.abs(v) < 8);
  }

  get anyHeld() {
    for (const c of this.contacts.values()) if (c.held) return true;
    return false;
  }

  // ---- simulation ----

  step(dt) {
    const f = this.filling, t = this.type;
    let total = 0, wx = 0, wy = 0;
    for (const [id, c] of this.contacts) {
      const target = c.held ? c.pressure : 0;
      const rate = c.held ? f.give : t.rise * this.riseScale;
      c.depth += (target - c.depth) * Math.min(1, dt * rate);
      if (!c.held) c.speed *= Math.max(0, 1 - dt * 10);
      total += c.depth;
      wx += c.x * c.depth;
      wy += c.y * c.depth;
      if (!c.held && c.depth < 0.003) this.contacts.delete(id);
    }
    this.totalDepth = total;
    this.#heal(dt);
    if (this.crush || this.damage.any) this.#crumble(dt);

    const K = (f.k * t.k) / (t.size ?? 1); // small things wobble faster
    // crunchy fillings crumple and stop; wet ones keep their wobble
    const C = 2 * Math.sqrt(K) * Math.min(1.2, f.z * t.z * (f.settleDown ?? 1));

    // whole-body squash (this spring is what makes it bounce after release)
    // two fingers: follows closely while held, then springs back past its shape a few times
    const s = this.stretch;
    if (this.pair && ![...this.contacts.values()].some((c) => c.held)) { this.pair = null; s.goal = 0; }
    const sk = this.pair ? 420 : 190 * t.k, sc = 2 * Math.sqrt(sk) * (this.pair ? 0.9 : 0.15 * (f.settleDown ? 1.35 : 1));
    s.vel += (sk * (s.goal - s.amount) - sc * s.vel) * dt;
    s.amount += s.vel * dt;

    const squashTarget = Math.min(1.25, total) * f.spread * (1 - 1.6 * Math.min(0.5, Math.abs(s.amount)));
    this.squashVel += (K * (squashTarget - this.squash) - C * this.squashVel) * dt;
    this.squash += this.squashVel * dt;

    // body drifts slightly toward where it's being pressed
    for (const [axis, w] of [['x', wx], ['y', wy]]) {
      this.centerVel[axis] += (K * 0.6 * (w * 0.07 - this.center[axis]) - C * 0.8 * this.centerVel[axis]) * dt;
      this.center[axis] += this.centerVel[axis] * dt;
    }

    // outline: rim pulls in near each press and bulges everywhere else
    const R = this.R, falloff = (R * DENT_FALLOFF) ** 2;
    for (let i = 0; i < this.n; i++) {
      const a = (i / this.n) * TAU;
      const qx = Math.cos(a) * R * this.shape[i], qy = Math.sin(a) * R * this.shape[i];
      let target = 0;
      for (const c of this.contacts.values()) {
        if (c.depth < 0.004) continue;
        const w = Math.exp(-((qx - c.x) ** 2 + (qy - c.y) ** 2) / falloff);
        target += c.depth * R * (-w * DENT_DEPTH * f.soft * (t.soft ?? 1) + (1 - w) * BULGE);
      }
      this.targets[i] = target;
    }
    const { offsets: o, velocity: v } = this;
    for (let i = 0; i < this.n; i++) {
      const lap = o[(i + this.n - 1) % this.n] + o[(i + 1) % this.n] - 2 * o[i];
      v[i] += (K * (this.targets[i] - o[i]) - C * v[i] + SPRING_SMOOTHING * lap) * dt;
    }
    for (let i = 0; i < this.n; i++) o[i] += v[i] * dt;
  }

  /** One crunch: the body gives way with a small sudden jolt, in time with the sound. */
  jolt(intensity) {
    const c = this.active;
    this.squashVel += rnd(0.2, 1) * intensity * 0.9;
    if (!c) return;
    const at = (Math.atan2(c.y, c.x) / TAU) * this.n;
    for (let k = -9; k <= 9; k++) {
      const i = (Math.round(at) + k + this.n * 2) % this.n;
      this.velocity[i] += rnd(-1, 0.4) * intensity * this.R * 0.35 * Math.exp(-(k * k) / 30);
    }
  }

  /** Adds a small branching crack near the most active contact (wax coat). */
  addCrack() {
    const c = this.active || { x: 0, y: 0 };
    let x = (c.x + rnd(-0.25, 0.25) * this.R) / this.R;
    let y = (c.y + rnd(-0.25, 0.25) * this.R) / this.R;
    const len = Math.hypot(x, y), max = radiusAt(this.shape, Math.atan2(y, x)) * 0.9;
    if (len > max) { x *= max / len; y *= max / len; }
    const segs = [[x, y]];
    let a = Math.random() * TAU;
    const count = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      a += rnd(-0.9, 0.9);
      x += Math.cos(a) * rnd(0.04, 0.11);
      y += Math.sin(a) * rnd(0.04, 0.11);
      segs.push([x, y]);
    }
    this.cracks.push({ segs, life: 1 });
    if (this.cracks.length > 45) this.cracks.shift();
  }

  /**
   * A crunchy surface re-forms while the squishy rests, so every new squeeze crunches again.
   * Wear only builds up during a long squeeze, never across sessions of play.
   */
  #heal(dt) {
    if (this.anyHeld) { this.restTime = 0; return; }
    this.restTime += dt;
    if (this.restTime < HEAL_DELAY) return;
    const k = 1 - Math.exp(-dt * HEAL_RATE);
    if (!this.shell) this.wear.coat += (1 - this.wear.coat) * k; // a real shell only comes back with a new coat
    this.wear.skin += (1 - this.wear.skin) * k;
  }

  /** The crushed patch grows under fingers and heals with the coat. Every 4th step is plenty (30 Hz). */
  #crumble(dt) {
    this.crumbleTime = (this.crumbleTime ?? 0) + dt;
    if (this.crumbleTime < 1 / 32) return;
    this.damage.step(this.contacts.values(), this.R, this.crush * this.crispness, this.restTime > HEAL_DELAY, this.crumbleTime);
    this.crumbleTime = 0;
  }

  /** Cracks fade as the coat heals, and are dropped once invisible. */
  fadeCracks(dt) {
    const floor = 0.3 * (1 - this.wear.coat);
    for (const c of this.cracks) c.life = Math.max(floor, c.life - dt * 0.5);
    if (this.cracks.length && this.cracks[0].life < 0.02) this.cracks = this.cracks.filter((c) => c.life >= 0.02);
  }
}
