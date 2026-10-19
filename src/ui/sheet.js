const PHONE = matchMedia('(max-width: 820px)');
const SWIPE_PX = 30;

/**
 * On phones the control rail becomes a bottom sheet: the squishy row peeks out,
 * tap the handle or swipe up to open everything, swipe down or tap the stage to close.
 */
export function bindSheet({ sheet, handle, stage }) {
  const set = (open) => {
    sheet.dataset.open = String(open);
    handle.setAttribute('aria-expanded', String(open));
    handle.setAttribute('aria-label', open ? 'Hide options' : 'Show all options');
  };
  set(false);

  handle.addEventListener('click', () => set(sheet.dataset.open !== 'true'));
  stage.addEventListener('pointerdown', () => { if (PHONE.matches && sheet.dataset.open === 'true') set(false); });

  let startY = null;
  const begin = (e) => { startY = e.clientY; };
  const end = (e) => {
    if (startY == null) return;
    const dy = e.clientY - startY;
    startY = null;
    if (dy < -SWIPE_PX) set(true);
    else if (dy > SWIPE_PX && sheet.scrollTop <= 0) set(false);
  };
  handle.addEventListener('pointerdown', begin);
  sheet.querySelector('.sheet-peek')?.addEventListener('pointerdown', begin);
  window.addEventListener('pointerup', end);

  return set;
}
