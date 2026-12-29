import { createFrame } from './frame.js';
import { drawSurface, drawOverlay, drawTub } from './decorations.js';
import * as fx from './effects.js';
import { CAMERA, CLIP_REACH } from '../config/stage3d.js';

const SLOW_FRAME = 1 / 40;    // a steady average worse than this gives up one step of detail
const FAST_FRAME = 1 / 57;    // and this good for a while earns one back
const HOPELESS_FRAME = 0.35;  // worse than this with everything given up: 3D can't really run here
const HICCUP = 0.6;           // a single longer frame is a pause, not a slow device
const SETTLE = 2;             // seconds to ignore after loading or coming back to the tab
const VERY_SLOW = 0.14;       // worse than this skips a step, so a struggling device recovers in seconds
const RETRY = 30;             // seconds in 2D before 3D gets another try (doubles each time)

/** What a slow device gives up, in this order: sharpness, soft shadows, background detail, loose pieces. */
export const STEPS = [
  { density: 1, shadow: [320, 32], plain: false, loose: 200 },
  { density: 0.75, shadow: [320, 32], plain: false, loose: 200 },
  { density: 0.55, shadow: [320, 32], plain: false, loose: 200 },
  { density: 0.55, shadow: [160, 14], plain: false, loose: 200 },
  { density: 0.55, shadow: [160, 14], plain: true, loose: 200 },
  { density: 0.55, shadow: [160, 14], plain: true, loose: 60 },
  { density: 0.4, shadow: [160, 14], plain: true, loose: 60 },
];
/**
 * The most pixels a 3D frame may have, whatever the screen: a sharp laptop asks for 5 million or more,
 * drawn 60 times a second, which is what ran some graphics chips out of memory.
 */
const MOST_PIXELS = { stage: 2.2e6, clip: 5e6, page: 4e6 };
const within = (width, height, density, most) => Math.min(density, Math.sqrt(most / Math.max(1, width * height)));

/**
 * Draws the squishy onto a canvas: the cartoon look with 2D layers, the realistic look by copying
 * a 3D render (render3d/studio.js) once that has loaded. Without WebGL the realistic look falls back
 * to 2D layers too. Owns sizing (and therefore the squishy's
 * rest radius) and the layer order; the layers themselves live in effects.js
 * and decorations.js.
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.radius = 100;
    this.center = [0, 0];
    this.target = null;   // where radius/center/space are heading after a resize
    this.space = [100, 100];
    this.insets = { top: 104, bottom: 112 }; // space taken by the title and the buttons; see setInsets
    this.box = { left: 0, top: 0 };
    this.studio = null;      // set by useStudio once the 3D renderer is ready
    this.real = false;       // the last frame was 3D
    this.orbit = [0, 0];     // the camera drifts a little with the mouse, so you can see it's all solid
    this.sharp = 0;          // lowest pixel density allowed (raised while recording)
    this.level = 0;          // how many STEPS of detail have been given up
    this.pace = { time: 0, frames: 0, wait: SETTLE };
    this.benched = null;     // 3D set aside for a while: { studio, wait }
    this.tries = 0; this.raises = 0; this.smooth = 0;
    document.addEventListener('visibilitychange', () => this.rest());
    // resizing wipes the canvas, so wait for the next frame, which redraws it right away (no blank flash)
    new ResizeObserver(() => { this.stale = true; }).observe(canvas);
    window.addEventListener('scroll', () => this.#measure(), { passive: true });
    this.resize();
  }

  /** @param insist keep full 3D quality however slow it is (?quality=high, for screenshots) */
  useStudio(studio, insist = false) {
    Object.assign(this, { studio, insist, cleared: true });
    this.rest();
    if (studio.software && !insist) this.#setLevel(STEPS.length - 1); // no graphics chip: start light instead of freezing first
  }

  /** Raises the pixel density so a recorded clip is drawn at full HD even on a standard screen. */
  setSharp(on, radius = this.radius) {
    const next = on ? Math.min(this.real && this.width > this.height ? 2.4 : 3, 345 / Math.max(60, radius)) : 0;
    if (next === this.sharp) return;
    this.sharp = next;
    this.resize();
  }

  #measure() {
    const box = this.canvas.getBoundingClientRect();
    this.box = { left: box.left, top: box.top };
    return box;
  }

  resize() {
    this.stale = false;
    const box = this.#measure();
    this.dpr = Math.max(this.sharp, within(box.width, box.height, Math.min(2, window.devicePixelRatio || 1), MOST_PIXELS.page));
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.cleared = true; // resizing wipes the canvas, so the next frame must draw
    // narrow screens give the squishy more of the width (the widest body, butter, still fits)
    const widthShare = box.width < 600 ? 0.34 : 0.27;
    // fit between the title/meters at the top and the buttons/hint at the bottom
    const { top, bottom } = this.insets, room = Math.max(120, box.height - top - bottom);
    let radius = Math.min(box.width * widthShare, (room / 2) * 0.95, 320);
    // on a wide screen, step back while recording so the tall clip fits the widest squishy
    if (this.sharp && this.real) radius = Math.min(radius, (box.height * 9) / 16 / CLIP_REACH);
    const center = [box.width / 2, top + room / 2];
    const space = [box.width / 2 - 16, room / 2];       // half-width and half-height a squishy may fill
    const first = !this.target;
    this.target = { radius, center, space };
    if (first || matchMedia('(prefers-reduced-motion: reduce)').matches) Object.assign(this, { radius, center, space });
  }

  /**
   * The squishy's rest radius: its own size, shrunk if its real outline would run into the
   * labels or buttons. 0.86 leaves room for the squash-and-bulge when pressed.
   */
  fit(type, extent) {
    return Math.min(this.radius * (type.size ?? 1), (this.space[0] * 0.86) / extent.x, (this.space[1] * 0.86) / extent.y);
  }

  /** A crunch: small pieces of the coat come loose under the finger. */
  shed(squishy, intensity) { if (this.real) this.studio?.shed(squishy, intensity); }

  /** Space the overlay text and buttons occupy at the top and bottom of the stage, measured by the page. */
  setInsets(top, bottom) {
    if (Math.abs(top - this.insets.top) < 1 && Math.abs(bottom - this.insets.bottom) < 1) return;
    this.insets = { top, bottom };
    this.stale = true;
  }

  /** True while still gliding toward a new layout (and right after a resize clears the canvas). */
  get moving() {
    if (!this.target || this.cleared) { this.cleared = false; return true; }
    if (this.swaying || (this.real && this.studio?.loose.moving)) return true;
    return Math.abs(this.target.radius - this.radius) > 0.3 || Math.abs(this.target.center[0] - this.center[0]) > 0.3 || Math.abs(this.target.center[1] - this.center[1]) > 0.3;
  }

  /** Eases size and position toward the latest layout, so a resize glides instead of jumping. */
  tick(dt) {
    if (this.stale) this.resize();
    if (!this.target) return;
    if (this.real && this.shown?.anyHeld) return; // the bench must not slide under a finger
    const k = 1 - Math.exp(-dt * 9);
    this.radius += (this.target.radius - this.radius) * k;
    this.center = this.center.map((v, i) => v + (this.target.center[i] - v) * k);
    this.space = this.space.map((v, i) => v + (this.target.space[i] - v) * k);
  }

  /**
   * Canvas-relative point from a pointer event, in squishy space (origin at center): [x, y, spot].
   * `spot` is the exact place on the 3D body, null when it missed, undefined in the 2D look. No layout reads here.
   */
  toLocal(clientX, clientY) {
    const px = clientX - this.box.left, py = clientY - this.box.top, x = px - this.center[0], y = py - this.center[1];
    if (!this.real || !this.shown) return [x, y];
    // in 3D, follow the line from the eye through the finger to the surface
    const spot = this.studio.pick(px, py), { R } = this.shown;
    return spot ? [spot.at[0] * R, -spot.at[1] * R, spot] : [x, y, spot];
  }

  /**
   * @param squishy  core/squishy.js instance
   * @param look     { toon, face, color }
   * @param time     seconds
   * @param hands    tracked hands for cursor rings (may be empty)
   * @param accent   CSS color for the grip ring
   */
  draw(squishy, look, time, hands = [], accent = '#cf3c71') {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    this.shown = squishy;
    squishy.stretchy = false;
    squishy.shell = null; // the 3D look puts it back when there's wax
    if (this.studio && this.studio.losses > (this.lossesSeen ?? 0)) {
      // the graphics chip gave up: come back lighter, and after the second time stay with the drawing
      this.lossesSeen = this.studio.losses;
      if (this.lossesSeen > 1) this.studio = null; else this.#setLevel(STEPS.length - 1);
    }
    this.real = !!this.studio && !this.studio.lost && !look.toon;
    if (this.real) { this.#drawReal(squishy, look, time, hands, accent); return; }
    const f = createFrame(ctx, squishy, { ...look, cx: this.center[0], cy: this.center[1] }, time);

    fx.drawShadow(f);
    drawTub(f);
    fx.drawBody(f);

    ctx.save();
    f.outline();
    ctx.clip('evenodd');
    if (f.toon) fx.drawToonShading(f);
    drawSurface(f);
    if (!f.toon) fx.drawEdgeFalloff(f);
    fx.drawFillingTexture(f);
    fx.drawCracks(f);
    fx.drawFace(f);
    fx.drawDents(f);
    fx.drawHighlights(f);
    ctx.restore();

    if (f.toon) fx.drawToonOutline(f);
    drawOverlay(f);
    fx.drawHandCursors(f, hands, accent);
  }

  /**
   * Moves the camera a little around the bench with the mouse, so you can see everything is solid.
   * It holds still while pressed, or the surface would slide under the finger.
   */
  sway(hover, dt, still) {
    if (!this.real || this.shown?.anyHeld) return;
    const at = (v, reach) => (hover && !still ? Math.max(-1, Math.min(1, v / Math.max(1, reach))) : 0), k = still ? 1 : 1 - Math.exp(-dt * 4);
    const goal = [at(hover?.[0], this.width / 2) * CAMERA.orbit[0], -at(hover?.[1], this.height / 2) * CAMERA.orbit[1]];
    this.swaying = Math.abs(goal[0] - this.orbit[0]) + Math.abs(goal[1] - this.orbit[1]) > 0.002;
    this.orbit = this.orbit.map((v, i) => v + (goal[i] - v) * k);
  }

  /** Lets the pace settle before judging it again: after loading, or when the tab comes back. */
  rest(seconds = SETTLE) { this.pace = { time: 0, frames: 0, wait: seconds }; }

  /**
   * Watches real frame times. A device that can't keep up gives something up, one step at a time and
   * least visible first (see STEPS). Only when 3D is unusable even then does the 2D drawing take over,
   * and 3D gets another try later.
   */
  keepPace(dt) {
    if (document.hidden) return;
    if (this.benched) {
      this.benched.wait -= Math.min(dt, 1);
      if (this.benched.wait > 0) return;
      this.studio = this.benched.studio; this.benched = null; this.cleared = true;
      this.rest();
      return;
    }
    if (!this.real || this.insist || this.sharp) return;
    const pace = this.pace;
    if (pace.wait > 0) { pace.wait -= Math.min(dt, 0.25); return; }
    // one long pause is the browser busy with something else; several in a row are a slow device
    const pause = dt > HICCUP && !pace.paused;
    pace.paused = dt > HICCUP;
    if (pause) return;
    pace.time += dt; pace.frames++;
    if (pace.frames < 50 && pace.time < 3) return;
    const average = pace.time / pace.frames;
    this.pace = { time: 0, frames: 0, wait: 0 };
    if (average > SLOW_FRAME && this.level < STEPS.length - 1) { this.#setLevel(Math.min(STEPS.length - 1, this.level + (average > VERY_SLOW ? 2 : 1))); this.smooth = 0; }
    else if (average > HOPELESS_FRAME) {
      this.tries++;
      this.benched = { studio: this.studio, wait: RETRY * 2 ** (this.tries - 1) }; // 30 s, a minute, two…
      this.studio = null; this.cleared = true;
    } else if (average < FAST_FRAME && this.level > 0 && this.raises < 2 && ++this.smooth >= 6) {
      // it was only busy for a while: take one step back up, but don't keep trying
      this.raises++; this.smooth = 0; this.#setLevel(this.level - 1);
    }
  }

  get struggling() { return this.level > 2; }

  #setLevel(level) {
    this.level = level;
    this.studio?.setDetail(STEPS[level]);
    this.cleared = true;
  }

  /** A long stretch would leave a narrow screen, so the camera moves back just enough. */
  #stepBack({ stretch: { amount, angle }, extent, R }) {
    if (Math.abs(amount) < 0.01) return 1;
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle)), long = Math.exp(amount), thin = Math.exp(-amount * 0.75);
    const wide = extent.x * Math.hypot(c * long, s * thin) * R * 1.12, tall = extent.y * Math.hypot(s * long, c * thin) * R;
    return Math.max(0.72, Math.min(1, (this.width / 2 - 6) / wide, this.space[1] / (tall * 1.3)));
  }

  #drawReal(squishy, look, time, hands, accent) {
    const { ctx, width, height } = this, { type, filling, R } = squishy;
    squishy.still = look.still;
    squishy.stretchy = true;
    const image = this.studio.stage({
      key: type.key, type, fillingKey: filling.key, filling, color: look.color, state: squishy, time,
      expr: look.face && type.face ? (look.mood ?? { eyes: 'open', mouth: 'smile' }) : null, depth: Math.min(1, squishy.totalDepth),
      view: { width, height, center: this.center, unit: this.radius, zoom: this.#stepBack(squishy) }, orbit: this.orbit,
      density: this.insist ? this.dpr : this.sharp ? within(width, height, this.dpr, MOST_PIXELS.clip) : within(width, height, this.dpr, MOST_PIXELS.stage) * STEPS[this.level].density,
    });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, width, height);
    if (hands.length) {
      const toCanvas = (x, y) => this.studio.place(this.studio.front(type.key, type, x / R, -y / R).at);
      fx.drawHandCursors({ ctx, Rs: R, toCanvas }, hands, accent);
    }
  }
}
