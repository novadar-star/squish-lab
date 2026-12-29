/** Rail panels whose content depends on the current squishy/filling or on camera state. */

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

/** What to do next, right on the camera picture (see guideFor in input/handTracker.js). */
export function renderGuide(el, guide) {
  el.hidden = !guide?.text;
  if (!guide) return;
  el.dataset.step = guide.step;
  if (guide.text) el.firstElementChild.textContent = guide.text;
  el.lastElementChild.style.transform = `scaleX(${guide.share ?? 0})`;
}
