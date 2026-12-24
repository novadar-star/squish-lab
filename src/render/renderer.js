import { createFrame } from './frame.js';
import { drawSurface, drawOverlay } from './decorations.js';
import * as fx from './effects.js';
import { TAU } from '../core/math.js';

const VIEW = 1.42;            // half the 3D view, relative to the body's reach: room for bulges, leaves and beads
const SWAY = 0.13;            // how far the 3D body turns toward the pointer (radians)
const SLOW_FRAME = 1 / 40;    // a steady average worse than this lowers the 3D resolution one step
const HOPELESS_FRAME = 1 / 12; // still worse than this at the lowest resolution: use the 2D drawing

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
    this.view = { tilt: 0.2, turn: 0 };
    this.sharp = 0;          // lowest pixel density allowed (raised while recording)
    this.quality = 1;
    this.pace = { time: 0, frames: 0 };
    // resizing wipes the canvas, so wait for the next frame, which redraws it right away (no blank flash)
    new ResizeObserver(() => { this.stale = true; }).observe(canvas);
    window.addEventListener('scroll', () => this.#measure(), { passive: true });
    this.resize();
  }

  /** @param insist keep full 3D quality however slow it is (?quality=high, for screenshots) */
  useStudio(studio, insist = false) { Object.assign(this, { studio, insist, warming: true, cleared: true }); }

  /** Raises the pixel density so a recorded clip is drawn at full HD even on a standard screen. */
  setSharp(on, radius = this.radius) {
    const next = on ? Math.min(3, 345 / Math.max(60, radius)) : 0;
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
    this.dpr = Math.max(this.sharp, Math.min(2, window.devicePixelRatio || 1));
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    this.cleared = true; // resizing wipes the canvas, so the next frame must draw
    // narrow screens give the squishy more of the width (the widest body, butter, still fits)
    const widthShare = box.width < 600 ? 0.34 : 0.27;
    // fit between the title/meters at the top and the buttons/hint at the bottom
    const { top, bottom } = this.insets, room = Math.max(120, box.height - top - bottom);
    const radius = Math.min(box.width * widthShare, (room / 2) * 0.95, 320);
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

  /** Space the overlay text and buttons occupy at the top and bottom of the stage, measured by the page. */
  setInsets(top, bottom) {
    if (Math.abs(top - this.insets.top) < 1 && Math.abs(bottom - this.insets.bottom) < 1) return;
    this.insets = { top, bottom };
    this.stale = true;
  }

  /** True while still gliding toward a new layout (and right after a resize clears the canvas). */
  get moving() {
    if (!this.target || this.cleared) { this.cleared = false; return true; }
    if (this.swaying) return true;
    return Math.abs(this.target.radius - this.radius) > 0.3 || Math.abs(this.target.center[0] - this.center[0]) > 0.3 || Math.abs(this.target.center[1] - this.center[1]) > 0.3;
  }

  /** Eases size and position toward the latest layout, so a resize glides instead of jumping. */
  tick(dt) {
    if (this.stale) this.resize();
    if (!this.target) return;
    const k = 1 - Math.exp(-dt * 9);
    this.radius += (this.target.radius - this.radius) * k;
    this.center = this.center.map((v, i) => v + (this.target.center[i] - v) * k);
    this.space = this.space.map((v, i) => v + (this.target.space[i] - v) * k);
  }

  /** Canvas-relative point from a pointer event, in squishy space (origin at center). No layout reads here. */
  toLocal(clientX, clientY) {
    const x = clientX - this.box.left - this.center[0], y = clientY - this.box.top - this.center[1];
    if (!this.real || !this.shown) return [x, y];
    // in 3D, find the spot on the surface under the finger
    const { type, R } = this.shown;
    const [u, v] = this.studio.pick(type.key, type, x / R, -y / R, this.view.tilt, this.view.turn);
    return [u * R, -v * R];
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
    this.real = !!this.studio && !this.studio.lost && !look.toon;
    if (this.real) { this.#drawReal(squishy, look, time, hands, accent); return; }
    const f = createFrame(ctx, squishy, { ...look, cx: this.center[0], cy: this.center[1] }, time);

    fx.drawShadow(f);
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
   * Turns the 3D body a little toward the pointer, so you can see it's solid. It holds still while
   * pressed, or the surface would slide under the finger.
   */
  sway(hover, dt, still) {
    if (!this.real) return;
    const held = this.shown?.anyHeld, reach = Math.max(1, this.width / 2);
    if (held) return;
    const tx = hover && !still ? Math.max(-1, Math.min(1, hover[0] / reach)) : 0, ty = hover && !still ? Math.max(-1, Math.min(1, hover[1] / reach)) : 0;
    const k = still ? 1 : 1 - Math.exp(-dt * 4), turn = tx * SWAY * 1.6, tilt = 0.2 + ty * SWAY;
    this.swaying = Math.abs(turn - this.view.turn) + Math.abs(tilt - this.view.tilt) > 0.002;
    this.view.turn += (turn - this.view.turn) * k;
    this.view.tilt += (tilt - this.view.tilt) * k;
  }

  /**
   * Watches real frame times. A device that can't keep up gets a slightly softer 3D image, and one
   * with no usable graphics chip goes back to the 2D drawing.
   */
  keepPace(dt) {
    if (!this.real || document.hidden) return;
    this.pace.time += dt; this.pace.frames++;
    if (this.pace.frames < 50 && this.pace.time < 3) return;
    const average = this.pace.time / this.pace.frames;
    this.pace = { time: 0, frames: 0 };
    if (this.warming) { this.warming = false; return; } // the first stretch includes one-time setup
    if (this.insist || this.sharp) return;
    if (average > SLOW_FRAME && this.quality > 0.5) this.quality -= 0.25;
    else if (average > HOPELESS_FRAME) { this.studio = null; this.cleared = true; }
  }

  #drawReal(squishy, look, time, hands, accent) {
    const { ctx } = this, [cx, cy] = this.center, { type, filling, R, extent } = squishy;
    const half = Math.max(extent.x, extent.y) * VIEW, box = half * R;
    this.#floorShadow(squishy, look);
    squishy.still = look.still;
    const image = this.studio.render({
      key: type.key, type, fillingKey: filling.key, filling, color: look.color, state: squishy, time,
      expr: look.face && type.face ? (look.mood ?? { eyes: 'open', mouth: 'smile' }) : null, depth: Math.min(1, squishy.totalDepth),
      half, size: 2 * box * Math.max(1.5, this.dpr) * (this.sharp ? 1 : this.quality), ...this.view,
    });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, cx - box, cy - box, box * 2, box * 2);
    if (hands.length) {
      const toCanvas = (x, y) => { const [u, v] = this.studio.place(type.key, type, x / R, -y / R, this.view.tilt, this.view.turn); return [cx + u * R, cy - v * R]; };
      fx.drawHandCursors({ ctx, Rs: R, toCanvas }, hands, accent);
    }
  }

  /** A tight dark contact under the body and a wide soft pool around it, tinted by its color. */
  #floorShadow({ R, extent, type, squash, center }, look) {
    const { ctx } = this, bottom = extent.y * R;
    const x = this.center[0] + center.x, y = this.center[1] + center.y + Math.min(bottom, this.studio.solid(type.key, type).extent.y * R) * 0.96;
    const narrow = type.shape.kind === 'heart' || type.shape.kind === 'berry' ? 0.55 : 1, wide = extent.x * R * (1 + 0.14 * squash) * narrow;
    const pool = (rx, ry, alpha) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, `rgba(38,26,30,${alpha})`); g.addColorStop(0.45, `rgba(38,26,30,${alpha * 0.55})`); g.addColorStop(1, 'rgba(38,26,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
    };
    pool(wide * 1.25, R * 0.24, 0.26);
    pool(wide * 0.86, R * 0.10, 0.34);
  }
}
