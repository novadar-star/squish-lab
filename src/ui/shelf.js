import { CHARACTERS, CHARACTER_BY_ID, clueFor, BEFRIEND_SQUISHES } from '../characters/roster.js';
import { drawThumbnail } from '../render/thumbnail.js';

/**
 * The shelf: every character as a little toy on a ledge. Found ones show their face and can be
 * visited; the rest are silhouettes with a clue. Below the ledges, the selected character's profile.
 */
export function bindShelf({ dialog, button, count, grid, progress, profile, collection, squishies, fillings, onVisit, current = () => null }) {
  let selected = null;
  const spots = new Map();

  const silhouette = () => getComputedStyle(dialog).getPropertyValue('--spot-empty').trim() || '#c9d3ce';

  for (const c of CHARACTERS) {
    const spot = document.createElement('button');
    spot.type = 'button';
    spot.className = 'spot';
    spot.innerHTML = '<canvas aria-hidden="true"></canvas><span class="spot-name"></span>';
    spot.addEventListener('click', () => select(c.id));
    grid.append(spot);
    spots.set(c.id, spot);
  }

  function paint() {
    const empty = silhouette();
    for (const c of CHARACTERS) {
      const spot = spots.get(c.id), found = collection.has(c.id), type = squishies[c.home.type];
      spot.dataset.found = String(found);
      spot.setAttribute('aria-pressed', String(selected === c.id));
      spot.setAttribute('aria-label', found ? `${c.name}, ${c.archetype.toLowerCase()}` : `Not found yet. ${clueFor(c, { squishies, fillings })}`);
      spot.querySelector('.spot-name').textContent = found ? c.name : '?';
      drawThumbnail(spot.querySelector('canvas'), type, found ? { size: 64, expr: c.idle } : { size: 64, silhouette: empty });
    }
    const n = collection.count, total = collection.total;
    progress.textContent = n === total ? `All ${total} found` : `${n} of ${total} found`;
    count.textContent = `${n}/${total}`;
    button.setAttribute('aria-label', `Shelf: ${n} of ${total} characters found`);
    renderProfile();
  }

  function renderProfile() {
    const c = CHARACTER_BY_ID[selected];
    if (!c) { profile.hidden = true; return; }
    profile.hidden = false;
    const found = collection.has(c.id);
    profile.dataset.found = String(found);
    profile.replaceChildren();
    const h = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };
    if (found) {
      const head = h('div', 'profile-head');
      head.append(h('h3', 'profile-name', c.name), h('span', 'profile-arch', c.archetype));
      const quirks = h('ul', 'profile-quirks');
      for (const q of c.quirks) quirks.append(h('li', null, q));
      const visit = h('button', 'btn primary press', `Visit ${c.name}`);
      visit.type = 'button';
      visit.addEventListener('click', () => { dialog.close(); onVisit(c.id); });
      profile.append(head, h('p', 'profile-blurb', c.blurb), quirks, visit);
    } else if (current()?.id === c.id) {
      // met, not befriended yet: you know who it is now
      const left = BEFRIEND_SQUISHES - current().befriend;
      const head = h('div', 'profile-head');
      head.append(h('h3', 'profile-name', c.name), h('span', 'profile-arch', c.archetype));
      profile.append(head, h('p', 'profile-blurb', c.blurb), h('p', 'profile-how', `Squish ${c.name} ${left} more ${left === 1 ? 'time' : 'times'} to add it to your shelf.`));
    } else {
      profile.append(
        h('h3', 'profile-name', 'Not found yet'),
        h('p', 'profile-clue', clueFor(c, { squishies, fillings })),
        h('p', 'profile-how', `Make that squishy, then squish it ${BEFRIEND_SQUISHES} times.`),
      );
    }
  }

  function select(id) {
    selected = id;
    for (const [cid, spot] of spots) spot.setAttribute('aria-pressed', String(cid === id));
    renderProfile();
  }

  /** Opens the shelf on a character (or the first found one, or the first spot). */
  function open(id = null) {
    selected = id ?? CHARACTERS.find((c) => collection.has(c.id))?.id ?? CHARACTERS[0].id;
    paint();
    if (!dialog.open) dialog.showModal();
    spots.get(selected)?.focus({ preventScroll: true });
  }

  button.addEventListener('click', () => open());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
  paint();
  return { open, refresh: paint };
}

/**
 * The name plate under the squishy when it's a character: name, who they are, and how close
 * you are to befriending them (filled vs empty dots, not color alone).
 */
export function renderNameplate(el, { character, befriend, collected, canReturn }) {
  el.hidden = !character;
  if (!character) return;
  el.querySelector('.plate-name').textContent = character.name;
  el.querySelector('.plate-arch').textContent = character.archetype;
  const dots = el.querySelector('.plate-dots');
  dots.hidden = collected;
  if (!collected) {
    if (dots.children.length !== BEFRIEND_SQUISHES) dots.replaceChildren(...Array.from({ length: BEFRIEND_SQUISHES }, () => document.createElement('i')));
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i < befriend));
    dots.setAttribute('aria-label', `Befriending: ${befriend} of ${BEFRIEND_SQUISHES} squishes`);
  }
  el.querySelector('.plate-back').hidden = !canReturn;
}
