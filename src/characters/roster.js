/**
 * The characters who live in Squish Lab. Each one lives in exactly one squishy + filling pair
 * (its "home"): make that pair and you meet it, squish it a few times and it joins your shelf.
 * Any color works; the pair is what makes it them.
 *
 * Expressions are data for render/expression.js:
 *   eyes   open | wide | sparkle | squint | happy | closed | dizzy, or [left, right]
 *   lid    0..1 how far the eyelids are down (open eyes only); tilt makes them cross (grumpy)
 *   mouth  smile | o | grin | tongue | flat | frown | wobble | tiny
 *   look   [x, y] where the eyes point, -1..1
 *   blush  multiplier on the cheek color (1 = the usual)
 *
 * Reactions (see mood.js):
 *   idle      resting face
 *   press     while being squished
 *   hard      while squished hard (optional)
 *   release   the face for a moment after letting go: [expression, ms]
 *   afterHard the face after a hard squish instead of `release` (optional)
 *   quirk     one named behavior mood.js implements: doze | drift | glance | follow | shy | bounce | warm
 */
export const BEFRIEND_SQUISHES = 5;

export const CHARACTERS = [
  {
    id: 'pip', name: 'Pip', archetype: 'The sleepy one', home: { type: 'mochi', filling: 'jelly' },
    blurb: 'Would like five more minutes. Squishes back very slowly.',
    quirks: ['Dozes off if you leave it alone', 'Wakes up startled', 'Shuts its eyes after every squish'],
    quirk: 'doze',
    idle: { eyes: 'open', lid: 0.55, mouth: 'tiny' },
    press: { eyes: 'squint', mouth: 'o' },
    release: [{ eyes: 'closed', mouth: 'tiny' }, 1600],
  },
  {
    id: 'bao', name: 'Bao', archetype: 'The daydreamer', home: { type: 'bun', filling: 'butter' },
    blurb: 'Usually somewhere else, thinking about clouds. Very easy to please.',
    quirks: ['Gazes off into the distance', 'Goes starry-eyed after a squish'],
    quirk: 'drift',
    idle: { eyes: 'open', lid: 0.15, mouth: 'smile', look: [-0.5, -0.6] },
    press: { eyes: 'happy', mouth: 'smile' },
    release: [{ eyes: 'sparkle', mouth: 'smile', look: [0, -0.4] }, 1300],
  },
  {
    id: 'crusty', name: 'Crusty', archetype: 'The grump', home: { type: 'bun', filling: 'wax' },
    blurb: 'Does not like being squished. Secretly likes being squished.',
    quirks: ['Frowns at first', 'Warms up after a dozen squishes'],
    quirk: 'warm',
    idle: { eyes: 'open', lid: 0.42, tilt: 1, mouth: 'frown' },
    press: { eyes: 'squint', mouth: 'frown' },
    release: [{ eyes: 'open', lid: 0.5, tilt: 1, mouth: 'flat' }, 900],
  },
  {
    id: 'sprinkle', name: 'Sprinkle', archetype: 'The gremlin', home: { type: 'donut', filling: 'sugar' },
    blurb: 'Chaos in a glaze. Always up to something, never says what.',
    quirks: ['Sticks its tongue out when squished', 'Winks when you let go', 'Keeps glancing sideways'],
    quirk: 'glance',
    idle: { eyes: 'open', mouth: 'grin', look: [0.6, 0] },
    press: { eyes: 'squint', mouth: 'tongue' },
    release: [{ eyes: ['open', 'happy'], mouth: 'tongue' }, 900],
  },
  {
    id: 'berrice', name: 'Berrice', archetype: 'The drama queen', home: { type: 'berry', filling: 'vaseline' },
    blurb: 'Every squish is the worst thing that has ever happened to her. She loves it.',
    quirks: ['Gasps at every squish', 'Faints after a hard one'],
    idle: { eyes: 'sparkle', mouth: 'smile', blush: 1.2 },
    press: { eyes: 'wide', mouth: 'o' },
    hard: { eyes: 'wide', mouth: 'o', blush: 1.6 },
    release: [{ eyes: 'wide', mouth: 'o' }, 600],
    afterHard: [{ eyes: 'dizzy', mouth: 'o' }, 1500],
  },
  {
    id: 'pom', name: 'Pom', archetype: 'The shy one', home: { type: 'heart', filling: 'floam' },
    blurb: 'Blushes at everything. Pretends it didn’t notice you.',
    quirks: ['Looks away from where you touched', 'Blushes harder when squished'],
    quirk: 'shy',
    idle: { eyes: 'open', mouth: 'tiny', look: [0, 0.6], blush: 1.4 },
    press: { eyes: 'happy', mouth: 'smile', blush: 2 },
    release: [{ eyes: 'open', mouth: 'tiny', blush: 1.8 }, 1600],
  },
  {
    id: 'pat', name: 'Pat', archetype: 'The curious one', home: { type: 'butter', filling: 'wax' },
    blurb: 'Wants to know what you’re doing. Watches your every move.',
    quirks: ['Follows your finger with its eyes', 'Says “oh!” a lot'],
    quirk: 'follow',
    idle: { eyes: 'wide', mouth: 'o' },
    press: { eyes: 'squint', mouth: 'o' },
    release: [{ eyes: 'wide', mouth: 'o' }, 600],
  },
  {
    id: 'wobble', name: 'Wobble', archetype: 'The optimist', home: { type: 'butter', filling: 'jelly' },
    blurb: 'Thinks every squish is the best squish. Bounces back every time.',
    quirks: ['Never stops smiling', 'Bounces when you let go'],
    quirk: 'bounce',
    idle: { eyes: 'happy', mouth: 'grin' },
    press: { eyes: 'squint', mouth: 'grin' },
    release: [{ eyes: 'happy', mouth: 'grin' }, 800],
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

/** The character living in this squishy + filling, or null. */
export function characterFor(type, filling) {
  return CHARACTERS.find((c) => c.home.type === type && c.home.filling === filling) ?? null;
}

/**
 * The clue on an undiscovered character's shelf spot: the squishy is named, the filling is
 * described by how it sounds, so finding it is a short, fair search.
 */
export function clueFor(character, { squishies, fillings }) {
  const body = squishies[character.home.type].name;
  const sound = fillings[character.home.filling].desc;
  return `${body}, sounds like “${sound}”`;
}
