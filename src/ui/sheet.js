/**
 * The phone options sheet. It rests in two places: peeking (closed) and pulled up (open).
 * While a finger is down the sheet sits exactly under it. When the finger lifts, a quick
 * flick or the nearer rest position decides where it goes, and CSS finishes the move.
 * A tap on the handle still toggles it. On desktop the rail is a plain column and none of this runs.
 */
const PHONE = matchMedia('(max-width: 820px)');
const DRAG_START_PX = 6;   // movement before a press counts as a drag (below this it is a tap)
const FLICK = 0.11;        // px per ms: faster than this and the direction decides, not the distance
const RESIST = 0.2;        // past a rest position the sheet moves a fifth as far as the finger
const SNAP_MS = 200;

/** Where the sheet sits for a finger at `y` (0 = open, closedY = peeking). */
export function rubberBand(y, closedY) {
  if (y < 0) return y * RESIST;
  if (y > closedY) return closedY + (y - closedY) * RESIST;
  return y;
}

/** Whether a released sheet goes to open. `velocity` is px per ms, negative when moving up. */
export function settlesOpen({ y, closedY, velocity }) {
  if (Math.abs(velocity) > FLICK) return velocity < 0;
  return y < closedY / 2;
}

export function bindSheet({ sheet, handle, stage }) {
  const set = (open) => {
    sheet.dataset.open = String(open);
    handle.setAttribute('aria-expanded', String(open));
    handle.setAttribute('aria-label', open ? 'Hide options' : 'Show all options');
  };
  set(false);

  let drag = null;        // { id, startY, baseY, closedY, lastY, lastT, velocity, moving }
  let swallowClick = false;

  // a drag that ends on the handle or a card must not also count as a tap on it
  sheet.addEventListener('click', (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    e.stopPropagation();
    e.preventDefault();
  }, { capture: true });
  handle.addEventListener('click', () => set(sheet.dataset.open !== 'true'));
  stage.addEventListener('pointerdown', () => { if (PHONE.matches && sheet.dataset.open === 'true') set(false); });

  const currentY = () => new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42;
  const closedY = () => {
    const css = getComputedStyle(sheet);
    const peek = parseFloat(css.getPropertyValue('--peek')) || 0;
    const safe = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
    return Math.max(1, sheet.offsetHeight - peek - safe);
  };

  const begin = (e) => {
    if (drag || !PHONE.matches || e.button > 0) return;                  // one finger at a time
    if (sheet.closest('.app')?.dataset.panel === 'closed') return;       // collapsed: the handle only reopens it
    if (sheet.dataset.open === 'true' && sheet.scrollTop > 0) return;    // scrolled content scrolls first
    // start from where the sheet is right now, so it can be caught while it is still moving
    drag = { id: e.pointerId, startY: e.clientY, baseY: currentY(), closedY: closedY(), lastY: e.clientY, lastT: e.timeStamp, velocity: 0, moving: false };
  };

  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.startY;
    if (!drag.moving) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      drag.moving = true;
      sheet.setPointerCapture?.(drag.id);
      sheet.style.transition = 'none';
    }
    const dt = e.timeStamp - drag.lastT;
    if (dt > 0) drag.velocity = (e.clientY - drag.lastY) / dt;
    drag.lastY = e.clientY;
    drag.lastT = e.timeStamp;
    sheet.style.transform = `translateY(${rubberBand(drag.baseY + dy, drag.closedY)}px)`;
  };

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moving) return;
    swallowClick = e.type === 'pointerup';
    setTimeout(() => { swallowClick = false; }, 250);   // the tap that follows a touch can arrive a moment later
    const wasOpen = sheet.dataset.open === 'true';
    // a finger that stopped before lifting is not a flick
    const velocity = e.type === 'pointerup' && e.timeStamp - d.lastT < 80 ? d.velocity : 0;
    const open = e.type === 'pointerup'
      ? settlesOpen({ y: d.baseY + (d.lastY - d.startY), closedY: d.closedY, velocity })
      : wasOpen;
    // going back to where it started is a quick snap; changing position keeps the sheet's own timing
    if (open === wasOpen) {
      sheet.dataset.snap = '';
      setTimeout(() => { delete sheet.dataset.snap; }, SNAP_MS);
    }
    sheet.style.transition = '';
    sheet.style.transform = '';
    set(open);
  };

  for (const el of [handle, sheet.querySelector('.sheet-peek')]) el?.addEventListener('pointerdown', begin);
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  return set;
}
