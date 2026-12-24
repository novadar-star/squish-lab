import { TAU } from '../core/math.js';
import { FIXED } from '../config/palette.js';
import { shade } from '../render/color.js';
import { PADS, PIPS, PIP_R, icingOuter, ICING_INNER, slitDistance, smooth } from './solid.js';

/**
 * Printed and painted parts of the body (paw pads, wrapper, icing…), drawn once per color into a
 * texture that covers -2R … 2R. The matching relief is carved into the mesh by solid.js.
 */
export function paintDecal(canvas, deco, color) {
  const size = canvas.width, g = canvas.getContext('2d'), k = size / 4;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, size, size);
  g.setTransform(k, 0, 0, k, size / 2, size / 2); // units of R, y down
  switch (deco) {
    case 'paw':
      for (const [x, y, rx, ry] of PADS) {
        const f = g.createRadialGradient(x, -y - ry * 0.2, 0, x, -y, Math.max(rx, ry));
        f.addColorStop(0, '#f5a9ba'); f.addColorStop(0.75, '#ee93a9'); f.addColorStop(1, '#e58299');
        g.fillStyle = f; g.beginPath(); g.ellipse(x, -y, rx * 0.985, ry * 0.985, 0, 0, TAU); g.fill();
      }
      break;
    case 'cube':
      g.fillStyle = shade(color, -46, 1, 6);
      for (const [x, y] of PIPS) { g.beginPath(); g.arc(x, -y, PIP_R * 0.98, 0, TAU); g.fill(); }
      break;
    case 'butter': {
      const top = 0.1;
      g.fillStyle = '#f8f4e8';
      g.beginPath(); g.moveTo(-2, top);
      // a torn edge: uneven little teeth
      for (let i = 0, x = -2; x <= 2; i++, x += 0.035) g.lineTo(x, top + (i % 2 ? 0.018 : -0.004) + 0.012 * Math.sin(i * 1.7) + 0.01 * Math.sin(i * 0.31));
      g.lineTo(2, 2); g.lineTo(-2, 2); g.closePath(); g.fill();
      g.fillStyle = FIXED.wrapperInk;
      g.fillRect(-2, top + 0.09, 4, 0.032); g.fillRect(-2, top + 0.44, 4, 0.032);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      text(g, 'UNSALTED', 0, top + 0.215, 900, 0.13);
      text(g, '250 g  /  8.8 oz', 0, top + 0.345, 700, 0.075);
      break;
    }
    case 'bun': {
      // baked top, paler toward the bottom, and open pale scores
      const f = g.createRadialGradient(0, -0.5, 0.1, 0, -0.25, 1.25);
      f.addColorStop(0, shade(color, -20, 0.95, 12)); f.addColorStop(0.5, shade(color, -13, 0.75, 10)); f.addColorStop(1, shade(color, -8, 0, 6));
      g.fillStyle = f; g.fillRect(-2, -2, 4, 4);
      const n = 360, img = document.createElement('canvas');
      img.width = img.height = n;
      const h = img.getContext('2d'), px = h.createImageData(n, n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = (i / n) * 2 - 1, y = 1 - (j / n) * 2, a = 1 - smooth(0.02, 0.075, slitDistance(x, y));
        px.data.set([252, 226, 178, a * 235], (j * n + i) * 4);
      }
      h.putImageData(px, 0, 0);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, -1, -1, 2, 2);
      break;
    }
    case 'donut': {
      // icing in the visitor's color over the dough
      g.beginPath();
      for (let i = 0; i <= 360; i++) { const t = (i / 360) * TAU, r = icingOuter(t); g.lineTo(Math.cos(t) * r, -Math.sin(t) * r); }
      g.closePath();
      g.moveTo(ICING_INNER, 0); g.arc(0, 0, ICING_INNER, 0, TAU, true);
      g.fillStyle = shade(color, 0); g.fill('evenodd');
      break;
    }
    case 'berry': {
      // paler shoulders under the leaves
      const f = g.createRadialGradient(0, -1.0, 0.05, 0, -0.9, 0.6);
      f.addColorStop(0, shade(color, 24, 0.75)); f.addColorStop(1, shade(color, 12, 0));
      g.fillStyle = f; g.fillRect(-2, -2, 4, 4);
      break;
    }
  }
}

function text(g, str, x, y, weight, size) {
  // canvas fonts misbehave below 1px, so draw big and scale down
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100);
  g.font = `${weight} 100px "Zen Maru Gothic", system-ui, sans-serif`;
  g.fillText(str, 0, 0); g.restore();
}
