import { CLIP_REACH } from '../config/stage3d.js';

/**
 * Composes the 9:16 clip frame: the squishy on its tinted paper, a small wordmark, and the
 * blister label whose sound strip prints the crunch as it happens (left to right over the clip).
 */
export const CLIP_W = 720;    // layout units…
export const CLIP_H = 1280;
export const CLIP_SCALE = 1.5; // …drawn at 1080 × 1920, full HD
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

/**
 * The tall 9:16 part of the stage canvas that shows the squishy on its bench, sized so the squishy
 * fills the clip the same way on every screen. Returns { sx, sy, sw, sh } in device pixels.
 */
export function sceneRect(center, unit, dpr, canvasW, canvasH) {
  const sw = Math.min(unit * CLIP_REACH * dpr, canvasW, (canvasH * CLIP_W) / CLIP_H), sh = (sw * CLIP_H) / CLIP_W;
  const sx = Math.min(Math.max(0, center[0] * dpr - sw / 2), canvasW - sw);
  const sy = Math.min(Math.max(0, center[1] * dpr - sh * 0.44), canvasH - sh);
  return { sx, sy, sw, sh };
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

const NAME = '"Mochiy Pop One", "Arial Rounded MT Bold", sans-serif';
const BODY = '"Zen Maru Gothic", system-ui, sans-serif';
const TAG = { bg: '#f7f9f8', ink: '#1b2824', muted: '#56665f', rule: '#c9d5cf' };

export class ClipComposer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CLIP_W * CLIP_SCALE;
    this.canvas.height = CLIP_H * CLIP_SCALE;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(CLIP_SCALE, CLIP_SCALE);
    this.ctx.imageSmoothingQuality = 'high';
    this.strip = new SoundStrip();
  }

  reset() { this.strip = new SoundStrip(); }

  /**
   * @param stage   { canvas, center, radius, unit, dpr, scene } from the renderer; scene = the canvas shows the whole bench
   * @param info    { tint, mat, dark, typeName, fillingName, characterName?, archetype?, no?, url? }
   * @param elapsed seconds into the clip; level 0..1 loudness right now
   */
  draw(stage, info, elapsed, level) {
    const { ctx } = this;
    const head = this.strip.push(elapsed, level);

    // paper: the stage backdrop, tinted by the squishy
    this.paper = mixHex(info.tint, info.mat, 0.16);
    ctx.fillStyle = this.paper;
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

    // on the bench, the clip is simply a tall piece of the stage; on paper, the squishy is lifted off it
    if (stage.scene) {
      const { sx, sy, sw, sh } = sceneRect(stage.center, stage.unit, stage.dpr, stage.canvas.width, stage.canvas.height);
      if (sw > 0) ctx.drawImage(stage.canvas, sx, sy, sw, sh, 0, 0, CLIP_W, CLIP_H);
      this.paper = '#f3d9de';
    }
    const { sx, sy, size } = cropRect(stage.center, stage.radius, stage.dpr, stage.canvas.width, stage.canvas.height);
    if (size > 0 && !stage.scene) ctx.drawImage(stage.canvas, sx, sy, size, size, 20, 250, 680, 680);

    // wordmark, small: the squishy is the subject
    ctx.fillStyle = info.dark && !stage.scene ? '#a3b3ac' : TAG.muted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `36px ${NAME}`;
    ctx.fillText('Squish Lab', 360, 118);

    this.#label(info, head);
  }

  /**
   * The blister label: who's inside (or what it is), the sound strip printing the crunch
   * as it happens, and where to find it. Printed card colors in both themes.
   */
  #label(info, head) {
    const { ctx } = this;
    const x = 64, y = 990, w = 592, h = 230, pad = 30;
    ctx.save();
    ctx.shadowColor = 'rgba(27,40,36,.16)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = TAG.bg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, 10); else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.restore();
    // the hang slot shows the paper behind it
    ctx.fillStyle = this.paper;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(360 - 30, y + 12, 60, 15, 7.5); else ctx.rect(330, y + 12, 60, 15);
    ctx.fill();

    const name = info.characterName || info.typeName;
    const sub = info.characterName ? info.archetype : `with ${info.fillingName.toLowerCase()}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = TAG.ink;
    ctx.font = `44px ${NAME}`;
    ctx.fillText(name, x + pad, y + 78, w - pad * 2 - 120);
    ctx.fillStyle = TAG.muted;
    ctx.font = `700 24px ${BODY}`;
    ctx.fillText(sub, x + pad, y + 112, w - pad * 2);
    if (info.no) {
      ctx.textAlign = 'right';
      ctx.fillText(info.no, x + w - pad, y + 74);
    }

    // perforation
    ctx.strokeStyle = TAG.rule; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(x + pad, y + 132); ctx.lineTo(x + w - pad, y + 132); ctx.stroke();
    ctx.setLineDash([]);

    // sound strip: one bar per slice of the clip, ink up to "now", faint ahead of it
    const bars = this.strip.bars, sy = y + 168, maxH = 40, gap = 3;
    const bw = (w - pad * 2 - gap * (bars.length - 1)) / bars.length;
    for (let i = 0; i < bars.length; i++) {
      const bh = Math.max(3, bars[i] * maxH);
      ctx.fillStyle = i <= head ? TAG.ink : TAG.rule;
      ctx.fillRect(x + pad + i * (bw + gap), sy - bh / 2, bw, bh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = TAG.muted;
    ctx.font = `500 19px ${BODY}`;
    ctx.fillText(info.url ?? 'squish-lab-beryl.vercel.app', x + pad, y + h - 18);
    if (info.characterName) {
      ctx.textAlign = 'right';
      ctx.fillText(`${info.typeName} with ${info.fillingName.toLowerCase()}`, x + w - pad, y + h - 18, w / 2 - pad);
    }
  }

}
