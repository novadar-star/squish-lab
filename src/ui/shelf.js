import { CHARACTERS, CHARACTER_BY_ID, clueFor, BEFRIEND_SQUISHES, seriesNumber } from '../characters/roster.js';
import { drawThumbnail } from '../render/thumbnail.js';

/**
 * The collection: every character as a carded toy on a pegboard. Found ones show their face
 * (and make their squished face when you point at them); the rest are silhouettes with a clue.
 * Below the board, the selected character's card back: who they are, where they live, and
 * which of their quirks you've seen.
 */
export function bindShelf({ dialog, button, count, grid, progress, profile, collection, squishies, fillings, onVisit, onCard, current = () => null }) {
  let selected = null;
  const spots = new Map();

  const silhouette = () => getComputedStyle(dialog).getPropertyValue('--sage-grey').trim() || '#90a39c';
  const met = (c) => collection.has(c.id) || current()?.id === c.id;
  const portrait = (canvas, c, size, pressed = false) => {
    const type = squishies[c.home.type];
    if (met(c)) drawThumbnail(canvas, type, { size, expr: pressed ? c.press : c.idle, filling: c.home.filling });
    else drawThumbnail(canvas, type, { size, silhouette: silhouette() });
  };

  CHARACTERS.forEach((c, i) => {
    const spot = document.createElement('button');
    spot.type = 'button';
    spot.className = 'spot';
    spot.innerHTML = '<span class="spot-no" aria-hidden="true"></span><canvas aria-hidden="true"></canvas><span class="spot-name"></span>';
    spot.querySelector('.spot-no').textContent = String(i + 1).padStart(2, '0');
    spot.addEventListener('click', () => select(c.id));
    // a preview of the squish: found characters pull their squished face while you point at them
    const canvas = spot.querySelector('canvas');
    const squish = (on) => { if (collection.has(c.id)) portrait(canvas, c, 64, on); };
    spot.addEventListener('pointerenter', () => squish(true));
    spot.addEventListener('pointerleave', () => squish(false));
    spot.addEventListener('pointerdown', () => squish(true));
    spot.addEventListener('pointerup', () => squish(false));
    grid.append(spot);
    spots.set(c.id, spot);
  });

  function paint() {
    for (const c of CHARACTERS) {
      const spot = spots.get(c.id), found = collection.has(c.id);
      spot.dataset.found = String(found);
      spot.setAttribute('aria-pressed', String(selected === c.id));
      spot.setAttribute('aria-label', found ? `${c.name}, ${c.archetype.toLowerCase()}` : `${seriesNumber(c.id)}, not found yet. ${clueFor(c, { squishies, fillings })}`);
      spot.querySelector('.spot-name').textContent = found ? c.name : '?';
      portrait(spot.querySelector('canvas'), c, 64);
    }
    const n = collection.count, total = collection.total;
    progress.textContent = n === total ? `All ${total} found` : `${n} of ${total} found`;
    count.textContent = `${n}/${total}`;
    button.setAttribute('aria-label', `Collection: ${n} of ${total} characters found`);
    renderProfile();
  }

  const h = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };

  function head(c, { known }) {
    const el = h('div', 'profile-head');
    const canvas = h('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    portrait(canvas, c, 76);
    el.append(canvas, h('h3', 'profile-name', known ? c.name : 'Not found yet'), h('span', 'profile-no', `${seriesNumber(c.id)} of ${String(CHARACTERS.length).padStart(2, '0')}`));
    if (known) el.append(h('span', 'profile-arch', c.archetype));
    return el;
  }

  function renderProfile() {
    const c = CHARACTER_BY_ID[selected];
    if (!c) { profile.hidden = true; return; }
    profile.hidden = false;
    const found = collection.has(c.id);
    profile.dataset.found = String(found);
    profile.dataset.known = String(met(c));
    profile.replaceChildren();
    const home = `${squishies[c.home.type].name} with ${fillings[c.home.filling].name.toLowerCase()}`;
    if (found) {
      const facts = h('dl', 'profile-facts');
      facts.append(h('dt', null, 'Lives in'), h('dd', null, home), h('dt', null, 'Favorite'), h('dd', null, c.favorite));
      const seen = collection.seenCount(c.id);
      const qHead = h('p', 'profile-quirks-head', 'Quirks');
      qHead.append(h('span', null, `${seen} of ${c.quirks.length} seen`));
      const quirks = h('ul', 'profile-quirks');
      for (const q of c.quirks) {
        const saw = collection.saw(c.id, q.id);
        const li = h('li');
        li.dataset.seen = String(saw);
        const text = h('span');
        if (saw) text.textContent = q.text[0].toUpperCase() + q.text.slice(1);
        else { text.textContent = 'Not seen yet'; text.append(h('small', null, q.hint)); }
        li.append(text);
        quirks.append(li);
      }
      const actions = h('div', 'profile-actions');
      const visit = h('button', 'btn primary press', `Visit ${c.name}`);
      visit.type = 'button';
      visit.addEventListener('click', () => { dialog.close(); onVisit(c.id); });
      actions.append(visit);
      if (onCard) {
        const card = h('button', 'btn press', 'Share card');
        card.type = 'button';
        card.addEventListener('click', () => onCard(c.id));
        actions.append(card);
      }
      profile.append(head(c, { known: true }), h('p', 'profile-blurb', c.blurb), facts, qHead, quirks, actions);
    } else if (current()?.id === c.id) {
      // met, not befriended yet: you know who it is now
      const left = BEFRIEND_SQUISHES - current().befriend;
      profile.append(head(c, { known: true }), h('p', 'profile-blurb', c.blurb), h('p', 'profile-how', `Squish ${c.name} ${left} more ${left === 1 ? 'time' : 'times'} to add them to your collection.`));
    } else {
      profile.append(
        head(c, { known: false }),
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

  /** Opens the collection on a character (or the first found one, or the first spot). */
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
  return { open, refresh: paint, get isOpen() { return dialog.open; } };
}

/**
 * The blister label under the squishy. A character's label carries its name, who it is,
 * its series number, and how close you are to befriending it (filled vs empty marks, not
 * color alone). A plain squishy's label is just the squishy and its filling.
 */
export function renderTag(el, { character, typeName, befriend, collected, canReturn }) {
  const kind = character ? 'character' : 'plain';
  const changed = el.dataset.who !== (character?.id ?? `plain:${typeName}`);
  el.dataset.kind = kind;
  el.dataset.who = character?.id ?? `plain:${typeName}`;
  const name = el.querySelector('.tag-name');
  name.textContent = character ? character.name : typeName;
  name.setAttribute('aria-label', character ? `${character.name}, ${character.archetype.toLowerCase()}. Open in your collection` : `Squishy: ${typeName}. Change squishy`);
  el.querySelector('.tag-no').textContent = character ? seriesNumber(character.id) : '';
  el.querySelector('.tag-arch').textContent = character?.archetype ?? '';
  const dots = el.querySelector('.tag-dots');
  if (!character || collected) {
    dots.replaceChildren();
    dots.removeAttribute('aria-label');
  } else {
    if (dots.children.length !== BEFRIEND_SQUISHES) dots.replaceChildren(...Array.from({ length: BEFRIEND_SQUISHES }, () => document.createElement('i')));
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i < befriend));
    dots.setAttribute('aria-label', `Befriending: ${befriend} of ${BEFRIEND_SQUISHES} squishes`);
  }
  el.querySelector('.plate-back').hidden = !canReturn;
  return changed;
}
