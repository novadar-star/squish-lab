/**
 * The characters who live in Squish Lab. Each one lives in exactly one squishy + filling pair
 * (its "home"): make that pair and you meet it, squish it a few times and it joins your collection.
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
 *   quirk     the idle behavior mood.js implements: doze | drift | glance | follow | shy | bounce | warm
 *
 * Quirks are things a visitor can witness. Each has an id that mood.js emits when it happens
 * (and audio/characterVoices.js may voice), the text shown once it's been seen, and a hint
 * shown until then. `text` reads after the name: "Pip dozes off…". Secret quirks take some
 * curiosity to find, so the page marks their discovery; the rest are seen on the first squish.
 */
export const BEFRIEND_SQUISHES = 5;

export const CHARACTERS = [
  {
    id: 'pip', name: 'Pip', archetype: 'The sleepy one', home: { type: 'mochi', filling: 'jelly' },
    blurb: 'Would like five more minutes. Nods off whenever you leave it alone.',
    favorite: 'Jelly. The bubbles sound like snoring.',
    quirks: [
      { id: 'shut', text: 'shuts its eyes after every squish', hint: 'Squish Pip, then watch its face.' },
      { id: 'doze', secret: true, text: 'dozes off if you leave it alone', hint: 'Leave Pip be for a little while.' },
      { id: 'startle', secret: true, text: 'wakes up with a squeak', hint: 'Squish Pip while it sleeps.' },
    ],
    quirk: 'doze',
    idle: { eyes: 'open', lid: 0.55, mouth: 'tiny' },
    press: { eyes: 'squint', mouth: 'o' },
    release: [{ eyes: 'closed', mouth: 'tiny' }, 1600],
  },
  {
    id: 'bao', name: 'Bao', archetype: 'The daydreamer', home: { type: 'bun', filling: 'butter' },
    blurb: 'Usually somewhere else, thinking about clouds. Very easy to please.',
    favorite: 'Butter slime, soft as a cloud.',
    quirks: [
      { id: 'starry', text: 'goes starry-eyed after a squish', hint: 'Give Bao a squish.' },
      { id: 'gaze', secret: true, text: 'gazes off at the clouds', hint: 'Wait a moment between squishes.' },
      { id: 'dream', secret: true, text: 'falls into a daydream and hums', hint: 'Leave Bao alone for a long while.' },
    ],
    quirk: 'drift',
    idle: { eyes: 'open', lid: 0.15, mouth: 'smile', look: [-0.5, -0.6] },
    press: { eyes: 'happy', mouth: 'smile' },
    release: [{ eyes: 'sparkle', mouth: 'smile', look: [0, -0.4] }, 1300],
  },
  {
    id: 'crusty', name: 'Crusty', archetype: 'The grump', home: { type: 'bun', filling: 'wax' },
    blurb: 'Does not like being squished. Secretly likes being squished.',
    favorite: 'Wax coat. The crunchier the better, apparently.',
    quirks: [
      { id: 'frown', text: 'grumbles at every squish', hint: 'Squish Crusty. It will complain.' },
      { id: 'warm', secret: true, text: 'starts purring after a dozen squishes', hint: 'Keep squishing. It’s warming up.' },
    ],
    quirk: 'warm',
    idle: { eyes: 'open', lid: 0.42, tilt: 1, mouth: 'frown' },
    press: { eyes: 'squint', mouth: 'frown' },
    release: [{ eyes: 'open', lid: 0.5, tilt: 1, mouth: 'flat' }, 900],
  },
  {
    id: 'sprinkle', name: 'Sprinkle', archetype: 'The gremlin', home: { type: 'donut', filling: 'sugar' },
    blurb: 'Chaos in a glaze. Always up to something, never says what.',
    favorite: 'Sugar scrub, for the gritty chaos.',
    quirks: [
      { id: 'tongue', text: 'blows a raspberry when squished', hint: 'Squish Sprinkle.' },
      { id: 'wink', text: 'winks and giggles when you let go', hint: 'Squish, then let go.' },
      { id: 'fidget', secret: true, text: 'wriggles when no one is touching it', hint: 'Hands off for a few seconds.' },
    ],
    quirk: 'glance',
    idle: { eyes: 'open', mouth: 'grin', look: [0.6, 0] },
    press: { eyes: 'squint', mouth: 'tongue' },
    release: [{ eyes: ['open', 'happy'], mouth: 'tongue' }, 900],
  },
  {
    id: 'berrice', name: 'Berrice', archetype: 'The drama queen', home: { type: 'berry', filling: 'vaseline' },
    blurb: 'Every squish is the worst thing that has ever happened to her. She loves it.',
    favorite: 'Vaseline. The wetter the squelch, the bigger the scene.',
    quirks: [
      { id: 'gasp', text: 'gasps at every squish', hint: 'Squish Berrice.' },
      { id: 'faint', secret: true, text: 'faints after a hard squish', hint: 'Squish Berrice as hard as you can.' },
    ],
    idle: { eyes: 'sparkle', mouth: 'smile', blush: 1.2 },
    press: { eyes: 'wide', mouth: 'o' },
    hard: { eyes: 'wide', mouth: 'o', blush: 1.6 },
    release: [{ eyes: 'wide', mouth: 'o' }, 600],
    afterHard: [{ eyes: 'dizzy', mouth: 'o' }, 1500],
  },
  {
    id: 'pom', name: 'Pom', archetype: 'The shy one', home: { type: 'heart', filling: 'floam' },
    blurb: 'Blushes at everything. Pretends it didn’t notice you.',
    favorite: 'Floam. Quiet little pops, nothing loud.',
    quirks: [
      { id: 'blush', text: 'squeaks and blushes when squished', hint: 'Squish Pom.' },
      { id: 'away', secret: true, text: 'looks away from where you touched', hint: 'Squish one side, then watch its eyes.' },
      { id: 'peek', secret: true, text: 'sneaks a peek when it thinks you’ve gone', hint: 'Stop squishing and wait.' },
    ],
    quirk: 'shy',
    idle: { eyes: 'open', mouth: 'tiny', look: [0, 0.6], blush: 1.4 },
    press: { eyes: 'happy', mouth: 'smile', blush: 2 },
    release: [{ eyes: 'open', mouth: 'tiny', blush: 1.8 }, 1600],
  },
  {
    id: 'pat', name: 'Pat', archetype: 'The curious one', home: { type: 'butter', filling: 'wax' },
    blurb: 'Wants to know what you’re doing. Watches your every move.',
    favorite: 'Wax coat, to hear every crack up close.',
    quirks: [
      { id: 'oh', text: 'says “oh!” at every squish', hint: 'Squish Pat.' },
      { id: 'follow', secret: true, text: 'follows your finger with its eyes', hint: 'Touch near Pat, then hold still.' },
    ],
    quirk: 'follow',
    idle: { eyes: 'wide', mouth: 'o' },
    press: { eyes: 'squint', mouth: 'o' },
    release: [{ eyes: 'wide', mouth: 'o' }, 600],
  },
  {
    id: 'wobble', name: 'Wobble', archetype: 'The optimist', home: { type: 'butter', filling: 'jelly' },
    blurb: 'Thinks every squish is the best squish. Bounces back every time.',
    favorite: 'Jelly, the bounciest filling there is.',
    quirks: [
      { id: 'bounce', text: 'boings back after every squish', hint: 'Squish Wobble, then let go.' },
      { id: 'giddy', secret: true, text: 'gets giddy after ten quick squishes', hint: 'Squish Wobble ten times, fast.' },
    ],
    quirk: 'bounce',
    idle: { eyes: 'happy', mouth: 'grin' },
    press: { eyes: 'squint', mouth: 'grin' },
    release: [{ eyes: 'happy', mouth: 'grin' }, 800],
  },
];

export const CHARACTER_BY_ID = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));

/** "No. 03": a character's number in the series (roster order). */
export function seriesNumber(id) {
  const i = CHARACTERS.findIndex((c) => c.id === id);
  return i < 0 ? '' : `No. ${String(i + 1).padStart(2, '0')}`;
}

/** The quirk entry for a character's event id, or null when the event isn't one of its quirks. */
export function quirkFor(characterId, quirkId) {
  return CHARACTER_BY_ID[characterId]?.quirks.find((q) => q.id === quirkId) ?? null;
}

/** "Pip dozes off if you leave it alone" */
export const quirkSentence = (character, quirk) => `${character.name} ${quirk.text}`;

/** The character living in this squishy + filling, or null. */
export function characterFor(type, filling) {
  return CHARACTERS.find((c) => c.home.type === type && c.home.filling === filling) ?? null;
}

/**
 * The clue for an undiscovered character: the squishy is named, the filling is
 * described by how it sounds, so finding it is a short, fair search.
 */
export function clueFor(character, { squishies, fillings }) {
  const body = squishies[character.home.type].name;
  const sound = fillings[character.home.filling].desc;
  return `${body}, sounds like “${sound}”`;
}
