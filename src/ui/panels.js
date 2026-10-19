/** Rail panels whose content depends on the current squishy/filling or on camera state. */

/**
 * The wear meter tracks the filling's crunch coat when it has one,
 * otherwise the body's own surface (donut glaze, bun crust).
 */
export function wearSource(type, filling) {
  if (filling.wear) return { kind: 'coat', label: 'Coating' };
  const skin = type.snd.skin;
  if (skin?.wear) return { kind: 'skin', label: skin.name };
  return null;
}

export function renderWearPanel(els, source) {
  els.group.hidden = !source;
  if (!source) return;
  els.label.textContent = source.label;
}

export function renderCameraStatus(el, message, isError = false) {
  el.hidden = !message;
  el.textContent = message || '';
  el.dataset.tone = isError ? 'bad' : '';
}

/** Per-hand grip meters under the camera button. */
export function renderHands(elements, hands) {
  for (const [key, el] of Object.entries(elements)) {
    const h = hands[key];
    el.dataset.seen = String(h.seen);
    el.querySelector('span').textContent = h.seen ? `${Math.round(h.grip * 100)}%` : 'No hand';
    el.querySelector('i').style.transform = `scaleX(${h.seen ? h.grip : 0})`;
  }
}
