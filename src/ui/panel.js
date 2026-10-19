const PHONE = matchMedia('(max-width: 820px)');

/**
 * Collapses the options panel so the squishy gets the whole screen.
 * Desktop: the side panel slides out and the stage widens.
 * Phone: the bottom sheet drops away, leaving only its handle; tapping the handle brings it back.
 * Press O to toggle from the keyboard.
 */
export function bindPanelToggle({ app, rail, button, handle, initialOpen = true, onChange = () => {} }) {
  let open = initialOpen;

  const apply = () => {
    app.dataset.panel = open ? 'open' : 'closed';
    rail.inert = !open && !PHONE.matches; // on phones the handle stays reachable to reopen
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Hide options (O)' : 'Show options (O)');
    button.title = open ? 'Hide options (O)' : 'Show options (O)';
  };
  const set = (next) => {
    if (next === open) return;
    open = next;
    apply();
    onChange(open);
  };
  apply();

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
  PHONE.addEventListener?.('change', apply);

  return set;
}
