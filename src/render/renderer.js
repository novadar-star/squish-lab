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
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * this.dpr);
    this.canvas.height = Math.round(box.height * this.dpr);
    // narrow screens give the squishy more of the width (the widest body, butter, still fits)
    const widthShare = box.width < 600 ? 0.34 : 0.27;
    this.radius = Math.min(box.width * widthShare, box.height * 0.32, 320);
    this.center = [box.width / 2, box.height / 2 + box.height * 0.03];
  }

  /** Canvas-relative point from a pointer event, in squishy space (origin at center). */
  toLocal(clientX, clientY) {
    const box = this.canvas.getBoundingClientRect();
    return [clientX - box.left - this.center[0], clientY - box.top - this.center[1]];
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
