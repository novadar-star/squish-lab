import { createFrame } from './frame.js';
import { drawSurface, drawOverlay } from './decorations.js';
import * as fx from './effects.js';

/**
 * Draws the squishy onto a canvas. Owns sizing (and therefore the squishy's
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
    this.box = { left: 0, top: 0 };
    new ResizeObserver(() => this.resize()).observe(canvas);
    window.addEventListener('scroll', () => this.#measure(), { passive: true });
    this.resize();
  }

  #measure() {
    const box = this.canvas.getBoundingClientRect();
    this.box = { left: box.left, top: box.top };
    return box;
  }

  resize() {
    const box = this.#measure();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    // narrow screens give the squishy more of the width (the widest body, butter, still fits)
    const widthShare = box.width < 600 ? 0.34 : 0.27;
    // fit between the title/meters at the top and the buttons/hint at the bottom
    const top = 104, bottom = 112, room = Math.max(120, box.height - top - bottom);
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

  /** Eases size and position toward the latest layout, so a resize glides instead of jumping. */
  tick(dt) {
    if (!this.target) return;
    const k = 1 - Math.exp(-dt * 9);
    this.radius += (this.target.radius - this.radius) * k;
    this.center = this.center.map((v, i) => v + (this.target.center[i] - v) * k);
    this.space = this.space.map((v, i) => v + (this.target.space[i] - v) * k);
  }

  /** Canvas-relative point from a pointer event, in squishy space (origin at center). No layout reads here. */
  toLocal(clientX, clientY) {
    return [clientX - this.box.left - this.center[0], clientY - this.box.top - this.center[1]];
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
}
