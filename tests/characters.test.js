import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';
import { CHARACTERS, characterFor, clueFor, BEFRIEND_SQUISHES } from '../src/characters/roster.js';
import { Mood, clampLook } from '../src/characters/mood.js';
import { Collection, parseCollection, COLLECTION_KEY } from '../src/characters/collection.js';

const EYES = new Set(['open', 'wide', 'sparkle', 'squint', 'happy', 'closed', 'dizzy']);
const MOUTHS = new Set(['smile', 'o', 'grin', 'tongue', 'flat', 'frown', 'wobble', 'tiny']);
const validExpr = (e) => (Array.isArray(e.eyes) ? e.eyes : [e.eyes]).every((x) => EYES.has(x)) && MOUTHS.has(e.mouth);

test('every character is complete, unique, and lives somewhere with a face', () => {
  const ids = new Set(), homes = new Set();
  for (const c of CHARACTERS) {
    assert.ok(c.id && c.name && c.archetype && c.blurb && c.quirks.length >= 2, c.id);
    assert.ok(!ids.has(c.id)); ids.add(c.id);
    const home = `${c.home.type}+${c.home.filling}`;
    assert.ok(!homes.has(home), `two characters share ${home}`); homes.add(home);
    assert.ok(SQUISHIES[c.home.type]?.face, `${c.id} needs a body with a face`);
    assert.ok(FILLINGS[c.home.filling], c.id);
    for (const key of ['idle', 'press', 'hard']) if (c[key]) assert.ok(validExpr(c[key]), `${c.id}.${key}`);
    for (const key of ['release', 'afterHard']) if (c[key]) assert.ok(validExpr(c[key][0]) && c[key][1] > 0, `${c.id}.${key}`);
  }
  assert.ok(CHARACTERS.length >= 6 && CHARACTERS.length <= 8);
});

test('characterFor finds the resident, and only on the exact pair', () => {
  assert.equal(characterFor('mochi', 'jelly').id, 'pip');
  assert.equal(characterFor('mochi', 'wax'), null);
  assert.equal(characterFor('paw', 'jelly'), null);
  assert.equal(characterFor('nope', 'nope'), null);
});

test('clues name the squishy and describe the filling by its sound', () => {
  const pip = characterFor('mochi', 'jelly');
  assert.equal(clueFor(pip, { squishies: SQUISHIES, fillings: FILLINGS }), 'Mochi, sounds like “bubbly slap”');
});

test('plain face: open at rest, squints when pressed, opens its mouth when pressed hard', () => {
  const m = new Mood(null, { still: true });
  assert.equal(m.update(0, 0.016, 0).eyes, 'open');
  assert.equal(m.update(0.1, 0.016, 0.5).eyes, 'squint');
  assert.equal(m.update(0.2, 0.016, 0.9).mouth, 'o');
});

test('characters react differently to the same squish', () => {
  const faces = CHARACTERS.map((c) => {
    const m = new Mood(c, { still: true });
    const idle = m.update(0, 0.016, 0);
    m.press(1, 10);
    const pressed = m.update(1.1, 0.016, 0.5);
    m.release(1.2);
    const after = m.update(1.3, 0.016, 0);
    return JSON.stringify([idle.eyes, idle.mouth, pressed.eyes, pressed.mouth, after.eyes, after.mouth, idle.lid > 0.3, idle.look]);
  });
  assert.equal(new Set(faces).size, CHARACTERS.length);
});

test('reactions end and the face returns to rest, even after rapid squishes', () => {
  const pip = new Mood(characterFor('mochi', 'jelly'), { still: true });
  for (let i = 0; i < 20; i++) { pip.press(i * 0.05); pip.update(i * 0.05, 0.016, 0.6); pip.release(i * 0.05 + 0.02); }
  assert.equal(pip.update(1.5, 0.016, 0).eyes, 'closed');      // just let go: shuts its eyes
  const rest = pip.update(4, 0.016, 0);
  assert.equal(rest.eyes, 'open');
  assert.ok(rest.lid > 0.5);                                    // back to sleepy, not stuck
});

test('Berrice faints only after a hard squish', () => {
  const b = new Mood(characterFor('berry', 'vaseline'), { still: true });
  b.press(0); b.update(0.1, 0.016, 0.5); b.release(0.2);
  assert.equal(b.update(0.3, 0.016, 0).eyes, 'wide');
  b.press(1); b.update(1.1, 0.016, 0.95); b.release(1.2);
  assert.equal(b.update(1.3, 0.016, 0).eyes, 'dizzy');
  assert.equal(b.update(3, 0.016, 0).eyes, 'sparkle');
});

test('Pip dozes off when left alone and wakes up startled', () => {
  const pip = new Mood(characterFor('mochi', 'jelly'));
  pip.update(0, 0.016, 0);
  assert.equal(pip.update(10, 0.016, 0).eyes, 'closed');
  pip.press(10.5); pip.update(10.6, 0.016, 0.1); pip.release(10.6);
  // release shows closed eyes briefly; then the wake-up stare
  assert.ok(pip.asleep === false);
});

test('Crusty warms up after a dozen squishes', () => {
  const c = new Mood(characterFor('bun', 'wax'), { still: true });
  assert.equal(c.update(0, 0.016, 0).mouth, 'frown');
  for (let i = 0; i < 12; i++) { c.press(i); c.release(i + 0.1); }
  assert.equal(c.update(30, 0.016, 0).mouth, 'smile');
});

test('Pom looks away from where you touched; Pat follows the pointer', () => {
  const pom = new Mood(characterFor('heart', 'floam'), { still: true });
  pom.press(0, 40); pom.release(0.2);
  assert.ok(pom.update(0.3, 0.016, 0).look[0] < 0);
  const pat = new Mood(characterFor('butter', 'wax'), { still: true });
  assert.ok(pat.update(0, 0.016, 0, [0.8, 0]).look[0] > 0.5);
  assert.deepEqual(clampLook([3, 4]), [0.6, 0.8]);
});

test('Wobble bounces once per release', () => {
  const w = new Mood(characterFor('butter', 'jelly'), { still: true });
  w.press(0); w.release(0.1);
  assert.equal(w.takeBounce(), true);
  assert.equal(w.takeBounce(), false);
});

class MemoryStorage { constructor(v) { this.v = v; } getItem() { return this.v ?? null; } setItem(_, v) { this.v = v; } }

test('collection survives reloads and ignores junk', () => {
  const store = new MemoryStorage();
  const a = new Collection(store);
  assert.equal(a.add('pip'), true);
  assert.equal(a.add('pip'), false);          // no duplicates
  assert.equal(a.add('nobody'), false);
  assert.equal(new Collection(store).count, 1);
  assert.deepEqual(parseCollection('{"found":["pip","pip",3,"ghost","bao"]}'), ['pip', 'bao']);
  assert.deepEqual(parseCollection('not json'), []);
  assert.deepEqual(parseCollection(null), []);
  assert.deepEqual(parseCollection('{"found":"pip"}'), []);
  assert.equal(new Collection({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }).add('pip'), true);
  assert.ok(COLLECTION_KEY && BEFRIEND_SQUISHES > 0);
});
