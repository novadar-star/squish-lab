import { clamp } from '../core/math.js';

/**
 * Mouse, touch and pen input. Every pointer becomes its own contact, so two
 * fingers squeeze from two sides. The Space key squishes for keyboard users.
 *
 * @param canvas     the stage canvas
 * @param squishy    core/squishy.js instance
 * @param toLocal    (clientX, clientY) => [x, y, spot?] in squishy space; spot is the 3D surface point, null = missed
 * @param beforePress  called first on every press (start audio inside the gesture)
 */
export function bindPointerInput(canvas, squishy, toLocal, beforePress = () => {}) {
  const reach = (e) => squishy.reach?.(id(e), e.clientX, e.clientY);
  const id = (e) => 'pointer' + e.pointerId;
  const pressure = (e) => (e.pointerType === 'pen' && e.pressure ? clamp(e.pressure * 1.4, 0.2, 1) : 1);

  canvas.addEventListener('pointerdown', (e) => {
    beforePress();
    const at = toLocal(e.clientX, e.clientY);
    if (!squishy.hits(...at)) return; // clicks on the empty background don't squish
    canvas.setPointerCapture(e.pointerId);
    const [x, y, spot] = at;
    squishy.press(id(e), x, y, pressure(e), undefined, spot);
    reach(e);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!squishy.isHeld(id(e))) return;
    reach(e); // two fingers may pull well past the edge
    const [x, y, spot] = toLocal(e.clientX, e.clientY);
    if (spot === null) return; // slid off the edge: the dent stays where it last was
    squishy.move(id(e), x, y, e.pointerType === 'pen' ? pressure(e) : null, undefined, spot);
  });
  const end = (e) => squishy.release(id(e));
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Space squishes only when focus isn't on a control (so it doesn't hijack buttons)
  const forStage = (e) => e.code === 'Space' && (e.target === document.body || e.target === canvas);
  window.addEventListener('keydown', (e) => {
    if (!forStage(e)) return;
    e.preventDefault();
    if (squishy.isHeld('key')) return;
    beforePress();
    const spread = squishy.R * 0.3;
    squishy.press('key', (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, 1);
  });
  // release on any Space keyup, wherever focus moved while it was held,
  // and when the window loses focus, because then the keyup never arrives
  window.addEventListener('keyup', (e) => { if (e.code === 'Space') squishy.release('key'); });
  window.addEventListener('blur', () => squishy.release('key'));
}
