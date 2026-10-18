/** Small, reusable control bindings. Each returns a setter so main.js can sync state. */

export function bindToggle(button, initial, onChange) {
  const set = (on) => button.setAttribute('aria-pressed', String(on));
  set(initial);
  button.addEventListener('click', () => {
    const next = button.getAttribute('aria-pressed') !== 'true';
    set(next);
    onChange(next);
  });
  return set;
}

/** Two-option segmented control with a sliding pill (the pill follows `data-v` in CSS). */
export function bindSegmented(container, initial, onChange) {
  const set = (value) => {
    container.dataset.v = value;
    container.querySelectorAll('button[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === value)));
  };
  set(initial);
  container.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b || b.dataset.v === container.dataset.v) return;
    set(b.dataset.v);
    onChange(b.dataset.v);
  });
  return set;
}

export function bindRange(input, initial, onChange) {
  input.value = initial;
  input.addEventListener('input', () => onChange(Number(input.value)));
}
