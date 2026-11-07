const PHONE = matchMedia('(max-width: 820px)');
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const SLIDE_MS = 400; // matches the rail's transform transition in layout.css

/**
 * Collapses the options panel so the squishy gets the whole screen.
 *
 * Desktop animates with transforms only:
 *   closing: the panel slides out → closed: its grid column is removed
 *   opening: the column comes back with the panel still off-screen → open: it slides in
 * The squishy glides into the new space on the canvas side (Renderer.tick).
 * Phone: the bottom sheet drops to its handle; tapping the handle brings it back.
 * Press O to toggle from the keyboard.
 */
export function bindPanelToggle({ app, rail, button, handle, initialOpen = true, onChange = () => {} }) {
  let open = initialOpen;
  let timer = 0;

  const label = () => {
    rail.inert = !open && !PHONE.matches; // on phones the handle stays reachable to reopen
    const text = open ? 'Hide options (O)' : 'Show options (O)';
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', text);
    button.title = text;
  };
  const settle = (state) => { clearTimeout(timer); app.dataset.panel = state; };

  const apply = (animate) => {
    label();
    if (!animate || PHONE.matches || REDUCED.matches) return settle(open ? 'open' : 'closed');
    if (open) {
      settle('opening');                                    // column back, panel still off-screen
      // skip it if the panel was closed again in these two frames, or it would reopen a closed panel
      requestAnimationFrame(() => requestAnimationFrame(() => { if (open) settle('open'); }));
    } else {
      settle('closing');                                    // slide out first…
      timer = setTimeout(() => settle('closed'), SLIDE_MS); // …then give the space to the squishy
    }
  };
  const set = (next) => {
    if (next === open) return;
    open = next;
    apply(true);
    onChange(open);
  };
  apply(false);

  button.addEventListener('click', () => set(!open));

  // on phones a closed panel leaves only the sheet's handle; tapping it reopens the panel (not the full sheet)
  handle.addEventListener('click', (e) => {
    if (open) return;
    e.stopImmediatePropagation();
    set(true);
  }, { capture: true });

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'o' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    set(!open);
  });
  PHONE.addEventListener?.('change', () => apply(false));

  return set;
}
