import { clamp } from '../core/math.js';

const cache = new Map();

export function hexToHsl(hex) {
  if (cache.has(hex)) return cache.get(hex);
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  const hsl = [h, s * 100, l * 100];
  cache.set(hex, hsl);
  return hsl;
}

/** The same hue, shifted in lightness (dl) and saturation (ds), as a CSS color. */
export function shade(hex, dl = 0, alpha = 1, ds = 0) {
  const [h, s, l] = hexToHsl(hex);
  return `hsla(${h.toFixed(1)},${clamp(s + ds, 0, 100).toFixed(1)}%,${clamp(l + dl, 3, 97).toFixed(1)}%,${alpha})`;
}
