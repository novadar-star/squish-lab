import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, characterFor, quirkFor, quirkSentence, seriesNumber } from '../src/characters/roster.js';
import { Mood } from '../src/characters/mood.js';
import { Collection, parseSeen, COLLECTION_KEY } from '../src/characters/collection.js';

const steady = () => 0.5;

/** Drives a mood through time with small steps, collecting every event it emits. */
function run(mood, from, to, { depth = 0, pointer = null } = {}) {
  const out = [];
  for (let t = from; t <= to; t += 0.05) { mood.update(t, 0.05, depth, pointer); out.push(...mood.takeEvents()); }
  return out;
}

/** A script that should reveal every quirk of a character. */
const SCRIPTS = {
  pip(m) { const e = []; m.press(0); m.release(0.2); e.push(...m.takeEvents(), ...run(m, 0.2, 10)); m.press(10.5); e.push(...m.takeEvents()); return e; },
  bao(m) { const e = []; m.press(0); m.release(0.2); e.push(...m.takeEvents(), ...run(m, 0.2, 17)); return e; },
  crusty(m) { const e = []; for (let i = 0; i < 12; i++) { m.press(i); m.release(i + 0.1); } e.push(...m.takeEvents()); return e; },
  sprinkle(m) { const e = []; m.press(0); m.release(0.2); e.push(...m.takeEvents(), ...run(m, 0.2, 12)); return e; },
  berrice(m) { const e = []; m.press(0); m.update(0.1, 0.05, 0.95); m.release(0.2); e.push(...m.takeEvents()); return e; },
  pom(m) { const e = []; m.press(0, 40); m.release(0.2); e.push(...m.takeEvents(), ...run(m, 0.2, 8)); return e; },
  pat(m) { const e = []; m.press(0); m.release(0.2); e.push(...m.takeEvents(), ...run(m, 1, 2, { pointer: [0.5, 0] })); return e; },
  wobble(m) { const e = []; for (let i = 0; i < 10; i++) { m.press(i * 0.2); m.release(i * 0.2 + 0.05); } e.push(...m.takeEvents()); return e; },
};

test('every quirk in the roster can actually happen', () => {
  for (const c of CHARACTERS) {
    const events = new Set(SCRIPTS[c.id](new Mood(c, { still: true, random: steady })));
    for (const q of c.quirks) assert.ok(events.has(q.id), `${c.id} never shows "${q.id}"`);
  }
});

test('quirks are well formed: unique ids, a sentence that reads after the name, a hint', () => {
  for (const c of CHARACTERS) {
    assert.equal(new Set(c.quirks.map((q) => q.id)).size, c.quirks.length, c.id);
    for (const q of c.quirks) {
      assert.ok(q.text && q.hint, `${c.id}.${q.id}`);
      assert.equal(q.text[0], q.text[0].toLowerCase(), `${c.id}.${q.id} should read after the name`);
    }
    assert.ok(c.favorite, c.id);
  }
  assert.equal(quirkSentence(CHARACTERS[0], CHARACTERS[0].quirks[1]), 'Pip dozes off if you leave it alone');
  assert.equal(seriesNumber('pip'), 'No. 01');
  assert.equal(seriesNumber('wobble'), 'No. 08');
  assert.equal(quirkFor('pip', 'giddy'), null);
});

test('a plain squishy emits nothing', () => {
  const m = new Mood(null, { still: true });
  m.press(0); m.release(0.1); run(m, 0, 20);
  assert.deepEqual(m.takeEvents(), []);
});

test('time-based quirks happen once per stretch of being left alone', () => {
  const bao = new Mood(characterFor('bun', 'butter'), { still: true });
  const first = run(bao, 0, 40);
  assert.equal(first.filter((e) => e === 'dream').length, 1);
  bao.press(41); bao.release(41.1); bao.takeEvents();
  assert.equal(run(bao, 41.1, 60).filter((e) => e === 'dream').length, 1);   // a new stretch, a new daydream
});

test('Wobble only gets giddy when the squishes are quick', () => {
  const slow = new Mood(characterFor('butter', 'jelly'), { still: true });
  for (let i = 0; i < 10; i++) { slow.press(i); slow.release(i + 0.1); }
  assert.ok(!slow.takeEvents().includes('giddy'));
  const fast = new Mood(characterFor('butter', 'jelly'), { still: true });
  for (let i = 0; i < 10; i++) { fast.press(i * 0.2); fast.release(i * 0.2 + 0.05); }
  assert.ok(fast.takeEvents().includes('giddy'));
  assert.equal(fast.update(2.2, 0.016, 0).eyes, 'sparkle');
});

class MemoryStorage { constructor(v) { this.v = v; } getItem() { return this.v ?? null; } setItem(_, v) { this.v = v; } }

test('seen quirks are saved, survive reloads, and old saves still load', () => {
  const store = new MemoryStorage(JSON.stringify({ found: ['pip'] }));   // a save from before quirks were tracked
  const a = new Collection(store);
  assert.equal(a.count, 1);
  assert.equal(a.see('pip', 'doze'), true);
  assert.equal(a.see('pip', 'doze'), false);       // once
  assert.equal(a.see('pip', 'giddy'), false);      // not Pip's quirk
  assert.equal(a.see('pip', 'purr'), false);       // a voice, not a quirk
  const b = new Collection(store);
  assert.equal(b.saw('pip', 'doze'), true);
  assert.equal(b.seenCount('pip'), 1);
  assert.equal(b.count, 1);
  assert.deepEqual(parseSeen('{"seen":{"pip":["doze","nope",4],"ghost":["x"]}}'), { pip: new Set(['doze']) });
  assert.deepEqual(parseSeen('garbage'), {});
  assert.equal(COLLECTION_KEY, 'squishlab:shelf:v1');  // same key: nobody loses their collection
});
