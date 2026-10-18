/** Rail panels whose content depends on the current squishy/filling or on camera state. */

/**
 * The wear meter tracks the filling's crunch coat when it has one,
 * otherwise the body's own surface (donut glaze, bun crust).
 */
export function wearSource(type, filling) {
  if (filling.wear) return { kind: 'coat', label: 'Crunch coating', action: 'Fresh coat',
    note: 'Real crunch coats break down as you squeeze. Recoat to bring the first-crack sound back.' };
  const skin = type.snd.skin;
  if (skin?.wear) {
    const name = skin.name.toLowerCase();
    return { kind: 'skin', label: `${skin.name} left`, action: `Fresh ${name}`,
      note: `The ${name} cracks a little more with every squeeze. Refresh it for the first-crack sound.` };
  }
  return null;
}

export function renderWearPanel(els, source) {
  els.group.hidden = !source;
  if (!source) return;
  els.label.textContent = source.label;
  els.action.textContent = source.action;
  els.note.textContent = source.note;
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
    el.querySelector('span').textContent = h.seen ? `${Math.round(h.grip * 100)}%` : 'not seen';
    el.querySelector('i').style.transform = `scaleX(${h.seen ? h.grip : 0})`;
  }
}
