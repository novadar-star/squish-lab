import { drawThumbnail } from '../render/thumbnail.js';

/** Tiny sound-shape icons for the filling cards (32×22 viewBox). */
const WAVE_ICONS = {
  crackle: 'M1 11h3l1-6 1 10 1-8 1 5 1-3h2l1-7 1 12 1-9 1 4h3l1-5 1 8 1-4h5',
  ticks: 'M1 11h4v-6v6h5v-8v8h4v-5v5h5v-9v9h4v-4v4h5',
  grit: 'M1 11l2-3 1 5 2-6 1 6 2-4 1 3 2-5 1 6 2-3 1 4 2-5 1 5 2-3 1 2h4',
  wet: 'M1 11c3 0 4-7 7-7s4 12 7 12 4-9 7-9 4 4 7 4',
  bubbles: 'M1 11h4a2 2 0 1 0 4 0h4a3 3 0 1 0 6 0h3a1.5 1.5 0 1 0 3 0h4',
  soft: 'M1 11c4 0 6-4 10-4s6 4 10 4 5-2 8-2',
};

function card(key, item, leading, extraClass = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `card press ${extraClass}`.trim();
  b.dataset.v = key;
  b.innerHTML = `${leading}<span class="t"><span></span><em></em></span>`;
  b.querySelector('.t > span').textContent = item.jar?.label ?? item.name; // the tub's own label is shorter
  b.querySelector('em').textContent = item.desc;
  return b;
}

/** Selection state for any group of [data-v] buttons. */
export function markSelected(container, value) {
  container.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === value)));
  revealSelected(container);
}

/** In a horizontally scrolling row (the phone peek), keep the selected card in view. */
function revealSelected(container) {
  if (container.scrollWidth <= container.clientWidth) return;
  const el = container.querySelector('[aria-pressed="true"]');
  if (!el) return;
  const box = container.getBoundingClientRect(), card = el.getBoundingClientRect();
  const left = container.scrollLeft + (card.left - box.left) - (box.width - card.width) / 2;
  container.scrollTo({ left: Math.max(0, left), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function bindPick(container, onPick) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (b) onPick(b.dataset.v);
  });
}

export function buildSquishyPicker(container, squishies, onPick) {
  let slimes;
  for (const [key, type] of Object.entries(squishies)) {
    if (slimes !== !!type.jar) {
      slimes = !!type.jar;
      const title = document.createElement('h3');
      title.className = 'cards-title'; title.textContent = slimes ? 'Slimes' : 'Squishies';
      container.appendChild(title);
    }
    const b = card(key, type, '<canvas aria-hidden="true"></canvas>');
    container.appendChild(b);
  }
  drawSquishyCards(container, squishies);
  bindPick(container, onPick);
}

/** (Re)draws the pictures on the squishy cards. `gently` spreads them out so the page stays smooth. */
export async function drawSquishyCards(container, squishies, { gently = false } = {}) {
  for (const b of container.querySelectorAll('[data-v]')) {
    if (gently) await new Promise((next) => setTimeout(next, 60));
    drawThumbnail(b.querySelector('canvas'), squishies[b.dataset.v]);
  }
}

export function buildFillingPicker(container, fillings, onPick) {
  for (const [key, filling] of Object.entries(fillings)) {
    const icon = `<svg class="wave" viewBox="0 0 32 22" aria-hidden="true"><path d="${WAVE_ICONS[filling.wave]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    container.appendChild(card(key, filling, icon, 'fill'));
  }
  bindPick(container, onPick);
}

export function buildSwatches(container, swatches, customInput, onPick) {
  for (const color of swatches) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw press';
    b.dataset.v = color;
    b.style.background = color;
    b.setAttribute('aria-label', `Color ${color}`);
    container.insertBefore(b, container.lastElementChild); // keep the custom picker last
  }
  container.addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (b) onPick(b.dataset.v, true); });
  customInput.addEventListener('input', (e) => onPick(e.target.value, false));
}
