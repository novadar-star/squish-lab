import { clamp } from '../core/math.js';

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HUD_INTERVAL_MS = 100;

/** Stage overlay: wordmark, live meters, the first-run hint, the wear meter and the all-time count. */
export class Hud {
  constructor({ wordmark, subtitle, squishes, crunch, hint, wearBar, total }) {
    Object.assign(this, { wordmark, subtitle, squishes, crunch, hint, wearBar, total });
    this.lastUpdate = 0;
  }

  setSubtitle(text) { this.subtitle.textContent = text; }

  dismissHint() { this.hint.classList.add('gone'); }

  /** The wordmark squishes along with the squishy. Called every frame. */
  squish(amount) {
    if (REDUCED_MOTION) return;
    const s = clamp(amount, -0.3, 1.3);
    this.wordmark.style.transform = `scale(${1 + 0.05 * s},${1 - 0.1 * s})`;
  }

  /** Numbers update at 10 Hz so they're readable. */
  update(now, { today, total, crunchRate, wear }) {
    if (now - this.lastUpdate < HUD_INTERVAL_MS) return;
    this.lastUpdate = now;
    this.squishes.textContent = today.toLocaleString();
    this.crunch.textContent = String(crunchRate);
    this.wearBar.style.transform = `scaleX(${wear})`;
    this.total.textContent = total ? `${total.toLocaleString()} squishes all-time` : '';
  }
}
