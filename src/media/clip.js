import { formatSample } from './recorder.js';

/**
 * Composes the 9:16 clip frame: the squishy on its tinted paper, the wordmark, and a
 * specimen label whose sound strip prints the crunch as it happens (left to right over the clip).
 */
export const CLIP_W = 720;
export const CLIP_H = 1280;
export const STRIP_BARS = 60;   // one bar per ~1/6 s across a 10 s clip

/** Mixes two #rrggbb colors; t = share of `a`. */
export function mixHex(a, b, t) {
  const p = (h) => { const n = parseInt(String(h).replace('#', '').slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The square of the stage canvas (device pixels) around the squishy, sized to its radius and
 * kept inside the canvas. Returns { sx, sy, size }.
 */
export function cropRect(center, radius, dpr, canvasW, canvasH) {
  const half = radius * 1.5 * dpr;
  const size = Math.min(half * 2, canvasW, canvasH);
  const sx = Math.min(Math.max(0, center[0] * dpr - size / 2), canvasW - size);
  const sy = Math.min(Math.max(0, center[1] * dpr - size * 0.47), canvasH - size);
  return { sx, sy, size };
}

/** Folds a stream of loudness samples (0..1) into `bars` peaks, filling left to right over `seconds`. */
export class SoundStrip {
  constructor(bars = STRIP_BARS, seconds = 10) {
    this.bars = new Float32Array(bars);
    this.seconds = seconds;
  }
  push(elapsed, level) {
    const i = Math.min(this.bars.length - 1, Math.floor((elapsed / this.seconds) * this.bars.length));
    if (i >= 0) this.bars[i] = Math.max(this.bars[i], level);
    return i;
  }
}

export class ClipComposer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CLIP_W;
    this.canvas.height = CLIP_H;
    this.ctx = this.canvas.getContext('2d');
    this.strip = new SoundStrip();
  }

  reset() { this.strip = new SoundStrip(); }

  /**
   * @param stage   { canvas, center, radius, dpr } from the renderer
   * @param info    { tint, mat, ink, muted, panel, line, accent, typeName, fillingName, sample }
   * @param elapsed seconds into the clip; level 0..1 loudness right now
   */
  draw(stage, info, elapsed, level) {
    const { ctx } = this;
    const head = this.strip.push(elapsed, level);

    // paper: the stage backdrop, tinted by the squishy
    ctx.fillStyle = mixHex(info.tint, info.mat, 0.16);
    ctx.fillRect(0, 0, CLIP_W, CLIP_H);
    const spot = ctx.createRadialGradient(360, 560, 40, 360, 560, 620);
    spot.addColorStop(0, info.dark ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.62)');
    spot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, CLIP_W, CLIP_H);
    const floor = ctx.createLinearGradient(0, 640, 0, CLIP_H);
    floor.addColorStop(0, 'rgba(0,0,0,0)');
    floor.addColorStop(1, info.dark ? 'rgba(0,0,0,.38)' : 'rgba(38,34,48,.13)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 640, CLIP_W, CLIP_H - 640);

    // the squishy, lifted straight off the stage canvas
    const { sx, sy, size } = cropRect(stage.center, stage.radius, stage.dpr, stage.canvas.width, stage.canvas.height);
    if (size > 0) ctx.drawImage(stage.canvas, sx, sy, size, size, 20, 250, 680, 680);

    // wordmark
    ctx.fillStyle = info.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '64px "Bagel Fat One", "Arial Rounded MT Bold", sans-serif';
    ctx.fillText('Squish Lab', 360, 150);

    this.#label(info, head);
  }

  /** The specimen label: what's in the squishy, the sample number, and the sound strip. */
  #label(info, head) {
    const { ctx } = this;
    const x = 48, y = 968, w = 624, h = 248, pad = 32;
    ctx.fillStyle = info.panel;
    ctx.strokeStyle = info.line;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 28); else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = info.ink;
    ctx.font = '46px "Bagel Fat One", "Arial Rounded MT Bold", sans-serif';
    ctx.fillText(info.typeName, x + pad, y + 70, w - pad * 2 - 170);
    ctx.fillStyle = info.muted;
    ctx.font = '600 26px Figtree, system-ui, sans-serif';
    ctx.fillText(`with ${info.fillingName.toLowerCase()}`, x + pad, y + 108, w - pad * 2);

    ctx.textAlign = 'right';
    ctx.font = '700 20px Figtree, system-ui, sans-serif';
    ctx.letterSpacing = '3px';
    ctx.fillText(`SAMPLE ${formatSample(info.sample)}`, x + w - pad, y + 52);
    ctx.letterSpacing = '0px';

    // sound strip: one bar per slice of the clip, accent up to "now", faint ahead of it
    const bars = this.strip.bars, sy = y + 168, maxH = 48, gap = 3;
    const bw = (w - pad * 2 - gap * (bars.length - 1)) / bars.length;
    for (let i = 0; i < bars.length; i++) {
      const bh = Math.max(3, bars[i] * maxH);
      ctx.fillStyle = i <= head ? info.accent : info.line;
      ctx.fillRect(x + pad + i * (bw + gap), sy - bh / 2, bw, bh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = info.muted;
    ctx.font = '600 20px Figtree, system-ui, sans-serif';
    ctx.fillText('squish-lab-beryl.vercel.app', x + pad, y + h - 22);
  }
}
