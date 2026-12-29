/**
 * The kitchen corner behind the squishy, painted once onto a canvas: a window onto a garden with linen
 * curtains, a shelf of jars and mugs, a small lamp and some plants. It is slightly out of focus, like the
 * background of a photo, but clear enough to know where you are. After sunset the garden goes dark and
 * the lamp and string lights come on.
 *
 * Lengths are stage units (config/stage3d.js); x = 0 is behind the squishy, y = 0 is the table.
 */
export const ROOM = { width: 20, height: 6, below: 0.5 };
const UNIT = 128; // pixels

const DAY = {
  wall: ['#fbf1e1', '#f3e2cb'], panel: '#f1e1ca', groove: 'rgba(158,122,86,.30)', sky: ['#e8f3f2', '#f6f3dc'],
  leaves: ['#a9c79a', '#8fb487', '#c4d8a4', '#7fa67c'], frame: '#fffaf1', curtain: ['#fffdf8', '#eadac6'], lamp: 0.22, lights: 0.5,
};
const EVENING = {
  wall: ['#f3dcbc', '#dcb68e'], panel: '#dfbd97', groove: 'rgba(110,70,44,.34)', sky: ['#4d5a86', '#e2a08c'],
  leaves: ['#4c5278', '#565a80', '#474c70', '#61628a'], frame: '#f6e3c8', curtain: ['#f3dfc4', '#c9a785'], lamp: 1, lights: 1,
};

/** Lamps on from six in the evening until six in the morning. */
export const isEvening = (hour) => hour >= 18 || hour < 6;

export function paintRoom(evening) {
  const c = evening ? EVENING : DAY, W = ROOM.width * UNIT, H = ROOM.height * UNIT;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.setTransform(UNIT, 0, 0, -UNIT, W / 2, H - ROOM.below * UNIT); // from here on: stage units, y up
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = (x, y, w, h, fill, r = 0) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const oval = (x, y, rx, ry, fill, turn = 0) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, turn, 0, 7); g.fill(); };
  const across = (x0, x1, ...stops) => { const s = g.createLinearGradient(x0, 0, x1, 0); stops.forEach((v, i) => s.addColorStop(i / (stops.length - 1), v)); return s; };
  const up = (y0, y1, ...stops) => { const s = g.createLinearGradient(0, y0, 0, y1); stops.forEach((v, i) => s.addColorStop(i / (stops.length - 1), v)); return s; };
  const glow = (x, y, r, color, a) => { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(${color},${a})`); s.addColorStop(1, `rgba(${color},0)`); g.fillStyle = s; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  // round things get lighter on the window side (left) and darker on the other
  const round = (x, w, light, base, dark) => across(x, x + w, base, light, base, dark);
  const shadow = (blur, a, draw) => { g.save(); g.shadowColor = `rgba(112,72,44,${a})`; g.shadowBlur = blur * UNIT; g.shadowOffsetX = blur * UNIT * 0.5; g.shadowOffsetY = blur * UNIT * 0.4; draw(); g.restore(); };

  // ---- wall: painted above, wooden panelling below ----
  box(-10, -0.5, 20, 6, across(-10, 10, c.wall[0], c.wall[0], c.wall[1]));
  box(-10, -0.5, 20, 1.42, c.panel);
  for (let x = -10; x < 10; x += 0.36) { box(x, -0.5, 0.025, 1.42, c.groove); box(x + 0.025, -0.5, 0.02, 1.42, 'rgba(255,255,255,.30)'); }
  shadow(0.05, 0.4, () => box(-10, 0.90, 20, 0.09, c.frame));

  // ---- the window, left of the middle, where the light comes from ----
  const wx = -2.5, wy = 0.62, ww = 3.0, wh = 3.6;
  shadow(0.12, 0.35, () => box(wx - 0.14, wy - 0.14, ww + 0.28, wh + 0.28, c.frame, 0.04));
  g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
  box(wx, wy, ww, wh, up(wy, wy + wh, c.sky[1], c.sky[0]));
  if (!evening) glow(wx + 0.9, wy + 2.4, 2, '255,250,220', 0.9);
  for (let i = 0; i < 70; i++) {
    const t = rnd(), y = wy + t * t * 2.3, r = 0.12 + rnd() * 0.30;
    g.globalAlpha = 0.45 + rnd() * 0.4;
    oval(wx + rnd() * ww, y, r, r * 0.9, c.leaves[Math.floor(rnd() * 4)]);
  }
  for (let i = 0; i < 16; i++) { g.globalAlpha = 0.30; oval(wx + rnd() * ww, wy + 0.3 + rnd() * 2.6, 0.07 + rnd() * 0.10, 0.07 + rnd() * 0.10, evening ? '#ffd79a' : '#fffdf0'); }
  g.globalAlpha = 1;
  g.restore();
  for (const x of [wx + ww / 2]) box(x - 0.045, wy, 0.09, wh, c.frame);
  for (const y of [wy + 1.25, wy + 2.5]) box(wx, y, ww, 0.07, c.frame);
  // sill with herbs on it
  shadow(0.08, 0.45, () => box(wx - 0.3, wy - 0.18, ww + 0.6, 0.14, c.frame, 0.02));
  pot(wx + 0.62, wy - 0.04, 0.34, '#d98d6c', '#c1704f', 'bush');
  pot(wx + 1.22, wy - 0.04, 0.26, '#fbf3e6', '#dfcdb4', 'sprig');
  pot(wx + 2.36, wy - 0.04, 0.32, '#e7b0ae', '#cf8f8e', 'bush');
  // linen curtains, tied back
  for (const side of [-1, 1]) {
    const edge = side < 0 ? wx - 0.42 : wx + ww + 0.42, inner = edge - side * 0.80;
    shadow(0.10, 0.28, () => {
      g.fillStyle = across(Math.min(edge, inner), Math.max(edge, inner), ...[0, 1, 0, 1, 0, 1, 0].map((k) => c.curtain[k]));
      g.beginPath(); g.moveTo(edge, 5.5); g.lineTo(inner - side * 0.16, 5.5);
      g.quadraticCurveTo(inner, 3.2, edge - side * 0.30, 1.75); g.quadraticCurveTo(edge - side * 0.50, 1.2, edge - side * 0.46, 0.72); g.lineTo(edge + side * 0.10, 0.72); g.closePath(); g.fill();
    });
    box(edge - side * 0.16 - 0.19, 1.70, 0.38, 0.09, '#d99a93', 0.04);
  }

  // ---- shelves on the right ----
  const wood = up(0, 0.12, '#b98253', '#d9a877');
  for (const [y, x, w] of [[1.38, 1.25, 3.1], [2.62, 1.25, 3.1]]) {
    g.save(); g.translate(0, y - 0.12);
    shadow(0.16, 0.45, () => box(x, 0, w, 0.12, wood, 0.02));
    for (const bx of [x + 0.35, x + w - 0.45]) box(bx, -0.22, 0.07, 0.22, '#a87246', 0.02);
    g.restore();
  }
  jar(1.42, 1.38, 0.36, 0.50, ['#f4a9b8', '#fbe3a0', '#bfe0cf', '#fff']);
  jar(1.86, 1.38, 0.32, 0.38, ['#f6dca2', '#eec06f']);
  mug(2.30, 1.38, '#8fb0a0', '#6f9384'); mug(2.68, 1.38, '#f7ead6', '#dcc4a4');
  books(3.12, 1.38);
  pot(1.58, 2.62, 0.36, '#fbf3e6', '#dcc7aa', 'trail');
  jar(2.08, 2.62, 0.34, 0.44, ['#cdb4e0', '#f7c4d0', '#fff']);
  // a framed picture of a heart squishy
  shadow(0.08, 0.4, () => box(2.62, 2.62, 0.72, 0.86, '#c08e60', 0.02));
  box(2.69, 2.69, 0.58, 0.72, '#fffaf0');
  heart(2.98, 3.06, 0.17, '#f09bb0');
  pot(3.80, 2.62, 0.38, '#d98d6c', '#b9684a', 'bush');

  // ---- the lamp on the table, and what stands further out on wide screens ----
  glow(4.95, 1.55, 2.6, '255,206,128', 0.75 * c.lamp);
  shadow(0.08, 0.35, () => { box(4.88, 0, 0.14, 1.0, round(4.88, 0.14, '#e8c9a0', '#c9996a', '#946540')); oval(4.95, 0.04, 0.30, 0.09, '#b98253'); });
  g.fillStyle = evening ? up(0.9, 1.75, '#fff0c4', '#ffd38a') : up(0.9, 1.75, '#fff3dc', '#f0d6ae');
  g.beginPath(); g.moveTo(4.45, 0.92); g.lineTo(5.45, 0.92); g.lineTo(5.22, 1.72); g.lineTo(4.68, 1.72); g.closePath(); g.fill();
  pot(6.4, 0, 0.72, '#f3e4cd', '#cfb28c', 'tall');
  shadow(0.12, 0.35, () => box(7.6, 1.4, 1.5, 1.9, '#c08e60', 0.02)); box(7.74, 1.54, 1.22, 1.62, '#fff8ec'); heart(8.35, 2.3, 0.34, '#f2b36f');
  pot(-4.2, 0, 0.70, '#d98d6c', '#b9684a', 'tall');
  shadow(0.14, 0.45, () => box(-9, 1.5, 3.8, 0.13, '#cb9767', 0.02));
  for (let i = 0; i < 4; i++) mug(-8.6 + i * 0.5, 1.63, ['#f2b8bd', '#8fb0a0', '#f7ead6', '#e7b36c'][i], ['#d78f97', '#6f9384', '#dcc4a4', '#c28c44'][i]);
  books(-6.4, 1.63);

  // ---- string lights along the top of the window and shelves ----
  g.strokeStyle = 'rgba(120,86,58,.55)'; g.lineWidth = 0.018; g.beginPath();
  const line = (x) => 4.05 - 0.26 * Math.sin(((((x + 10) % 2.4) + 2.4) % 2.4) / 2.4 * Math.PI) - 0.2;
  for (let x = -10; x <= 10; x += 0.05) x === -10 ? g.moveTo(x, line(x)) : g.lineTo(x, line(x));
  g.stroke();
  for (let x = -9.9; x < 10; x += 0.4) { glow(x, line(x) - 0.06, 0.30, '255,205,120', 0.75 * c.lights); oval(x, line(x) - 0.06, 0.045, 0.06, evening ? '#fff4d0' : '#ffe9b8'); }

  // light coming in from the window, and the shade where the wall meets the table
  if (!evening) { g.fillStyle = across(-3, 5, 'rgba(255,250,232,.30)', 'rgba(255,250,232,0)'); g.fillRect(-10, -0.5, 20, 6); }
  g.fillStyle = up(0, 0.55, 'rgba(120,76,50,.42)', 'rgba(120,76,50,0)'); g.fillRect(-10, 0, 20, 0.55);

  return soften(canvas, 2);

  // ---- small things ----
  function leafy(x, y, r, n, colors) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r, lx = x + Math.cos(a) * d, ly = y + Math.sin(a) * d * 0.85;
      oval(lx, ly, r * 0.30, r * 0.15, colors[Math.min(2, Math.floor((0.5 - (lx - x) / r * 0.5 + rnd() * 0.5) * 2.2))] ?? colors[0], a);
    }
  }
  function pot(x, y, w, light, dark, plant) {
    const h = w * 0.95, green = evening ? ['#4f6e50', '#658561', '#83a06f'] : ['#5f8f5f', '#7dab70', '#a5c886'];
    const stem = (points) => { g.strokeStyle = green[0]; g.lineWidth = w * 0.05; g.beginPath(); g.moveTo(...points[0]); g.quadraticCurveTo(...points[1], ...points[2]); g.stroke(); };
    if (plant === 'bush') leafy(x, y + h + w * 0.38, w * 0.66, 46, green);
    if (plant === 'sprig') for (const k of [-0.5, 0, 0.45]) { const tip = [x + k * w, y + h + w * (1.5 - Math.abs(k))]; stem([[x, y + h], [x + k * w * 0.2, y + h + w * 0.8], tip]); for (let i = 1; i < 6; i++) { const t = i / 5; oval(x + (tip[0] - x) * t * t + w * 0.10 * (i % 2 ? 1 : -1), y + h + (tip[1] - y - h) * t, w * 0.13, w * 0.07, green[i % 3], i % 2 ? 0.6 : 2.5); } }
    if (plant === 'tall') for (let i = 0; i < 9; i++) {
      const k = (i - 4) / 4, tip = [x + k * w * 1.25, y + h + w * (2.1 - k * k * 1.1)];
      stem([[x, y + h], [x + k * w * 0.3, y + h + w * 1.2], tip]); oval(...tip, w * 0.46, w * 0.20, green[i % 3], 1.57 - k * 1.1); 
    }
    shadow(w * 0.14, 0.4, () => { g.fillStyle = round(x - w / 2, w, light, light, dark); g.beginPath(); g.moveTo(x - w * 0.36, y); g.lineTo(x + w * 0.36, y); g.lineTo(x + w * 0.46, y + h); g.lineTo(x - w * 0.46, y + h); g.closePath(); g.fill(); });
    box(x - w * 0.52, y + h * 0.80, w * 1.04, h * 0.24, round(x - w / 2, w, light, light, dark), w * 0.05);
    if (plant === 'trail') { leafy(x, y + h + w * 0.14, w * 0.52, 26, green); for (const k of [-0.42, 0.10, 0.50]) for (let i = 0; i < 9; i++) oval(x + k * w + Math.sin(i * 1.3 + k) * w * 0.10, y + h - i * w * 0.24 * (1 - Math.abs(k) * 0.4), w * 0.13, w * 0.08, green[(i + 1) % 3], i); }
  }
  function jar(x, y, w, h, colors) {
    shadow(0.06, 0.3, () => box(x, y, w, h, 'rgba(255,255,255,.70)', 0.05));
    g.save(); g.beginPath(); g.roundRect(x, y, w, h * 0.72, 0.04); g.clip();
    box(x, y, w, h, colors[0]);
    for (let i = 0; i < 90; i++) oval(x + rnd() * w, y + rnd() * h * 0.72, 0.028, 0.022, colors[i % colors.length], rnd() * 3);
    g.restore();
    box(x, y, w, h, across(x, x + w, 'rgba(255,255,255,.1)', 'rgba(255,255,255,.55)', 'rgba(255,255,255,.05)', 'rgba(130,90,60,.22)'), 0.05);
    box(x + w * 0.06, y + h - 0.02, w * 0.88, 0.10, round(x, w, '#e3b98a', '#cb9767', '#a06f45'), 0.02);
  }
  function mug(x, y, light, dark) {
    g.strokeStyle = dark; g.lineWidth = 0.045; g.beginPath(); g.ellipse(x + 0.30, y + 0.15, 0.075, 0.085, 0, 0, 7); g.stroke();
    shadow(0.05, 0.35, () => box(x, y, 0.29, 0.31, round(x, 0.29, light, light, dark), 0.05));
    oval(x + 0.145, y + 0.30, 0.135, 0.028, dark);
  }
  function books(x, y) {
    let at = x;
    for (const [w, h, color] of [[0.13, 0.62, '#d98d7f'], [0.10, 0.55, '#f1dfc3'], [0.15, 0.66, '#8fae9e'], [0.11, 0.58, '#e8bd74'], [0.12, 0.63, '#b8a3c9'], [0.14, 0.52, '#e6b0b4']]) {
      shadow(0.04, 0.35, () => box(at, y, w, h, color, 0.015)); box(at, y + h * 0.76, w, 0.03, 'rgba(255,255,255,.55)'); at += w + 0.012;
    }
  }
  function heart(x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.moveTo(x, y - r); g.bezierCurveTo(x - r * 2.1, y + r * 0.3, x - r, y + r * 1.5, x, y + r * 0.55); g.bezierCurveTo(x + r, y + r * 1.5, x + r * 2.1, y + r * 0.3, x, y - r); g.fill(); }
}

/** Shrinks and grows the picture, which blurs it the same way in every browser. */
function soften(from, by) {
  const copy = (src, w, h) => { const n = document.createElement('canvas'); n.width = w; n.height = h; const k = n.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(src, 0, 0, w, h); return n; };
  const { width: w, height: h } = from;
  return copy(copy(copy(from, w / by, h / by), w / by / 1.6, h / by / 1.6), w / by, h / by);
}
