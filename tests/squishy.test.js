import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Squishy } from '../src/core/squishy.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';

const make = (type = 'mochi', filling = 'wax') => {
  const s = new Squishy(SQUISHIES[type], FILLINGS[filling]);
  s.R = 100;
  return s;
};
const run = (s, seconds) => { for (let t = 0; t < seconds; t += 1 / 120) s.step(1 / 120); };

test('pressing sinks in, releasing recovers, and finished contacts are removed', () => {
  const s = make();
  s.press('a', 0, 0, 1);
  run(s, 1);
  assert.ok(s.totalDepth > 0.9, `depth ${s.totalDepth}`);
  assert.ok(s.squash > 0.5);
  s.release('a');
  run(s, 2);
  assert.equal(s.contacts.size, 0);
  assert.ok(Math.abs(s.squash) < 0.05);
});

test('slow-rise bodies recover slower than mochi', () => {
  const fast = make('mochi'), slow = make('bun');
  for (const s of [fast, slow]) { s.press('a', 0, 0, 1); run(s, 1); s.release('a'); run(s, 0.3); }
  const depth = (s) => [...s.contacts.values()].reduce((d, c) => d + c.depth, 0);
  assert.ok(depth(slow) > depth(fast) * 2);
});

test('two contacts press at once and add up', () => {
  const s = make();
  s.press('left', -40, 0, 1);
  s.press('right', 40, 0, 1);
  run(s, 1);
  assert.equal(s.contacts.size, 2);
  assert.ok(s.totalDepth > 1.8);
});

test('presses outside the body are pulled onto it', () => {
  const s = make();
  const [x, y] = s.clampToBody(1000, 0);
  assert.ok(Math.hypot(x, y) < s.R);
});

test('press and release events fire once per contact', () => {
  const s = make(), seen = [];
  s.on('press', (c) => seen.push(`press:${c.id}`));
  s.on('release', (c) => seen.push(`release:${c.id}`));
  s.press('a', 0, 0);
  s.release('a');
  s.release('a'); // already released, no second event
  assert.deepEqual(seen, ['press:a', 'release:a']);
});

test('switching filling or refreshing restores a fresh coat', () => {
  const s = make();
  s.wear.coat = 0.2;
  s.setFilling(FILLINGS.sugar);
  assert.equal(s.wear.coat, 1);
  s.wear.skin = 0.3;
  s.refreshSurface();
  assert.equal(s.wear.skin, 1);
});

test('a lower rise scale keeps dents longer', () => {
  const snappy = make(), slow = make();
  snappy.riseScale = 1;
  slow.riseScale = 0.1;
  for (const s of [snappy, slow]) { s.press('a', 0, 0, 1); run(s, 1); s.release('a'); run(s, 0.5); }
  assert.equal(snappy.contacts.size, 0);
  assert.ok(slow.totalDepth > 0.3, `slow depth ${slow.totalDepth}`);
});

test('kneading leaves imprints that rise on their own, capped in number', () => {
  const s = make();
  s.press('a', -60, 0, 1);
  run(s, 0.5);
  let t = 0;
  for (let x = -60; x <= 60; x += 5) { s.move('a', x, Math.sin(x) * 30, null, (t += 30)); run(s, 1 / 60); }
  const imprints = [...s.contacts.values()].filter((c) => c.imprint);
  assert.ok(imprints.length >= 3, `only ${imprints.length} imprints`);
  assert.ok(imprints.every((c) => !c.held));
  for (let i = 0; i < 40; i++) { s.move('a', (i % 2 ? -50 : 50), i * 2 - 40, null, (t += 30)); run(s, 1 / 60); }
  assert.ok([...s.contacts.values()].filter((c) => c.imprint).length <= 20);
});

test('a worn coat heals while the squishy rests, but not while held', () => {
  const s = make('donut', 'wax');
  s.press('a', 0, 0, 1);
  s.wear.coat = 0.2;
  s.wear.skin = 0.3;
  run(s, 1);
  assert.equal(s.wear.coat, 0.2, 'no healing mid-squeeze');
  s.release('a');
  run(s, 3);
  assert.ok(s.wear.coat > 0.9, `coat ${s.wear.coat}`);
  assert.ok(s.wear.skin > 0.9, `skin ${s.wear.skin}`);
});

test('cracks fade away once the coat has healed', () => {
  const s = make('mochi', 'wax');
  for (let i = 0; i < 10; i++) s.addCrack();
  s.wear.coat = 1;
  for (let t = 0; t < 3; t += 1 / 60) s.fadeCracks(1 / 60);
  assert.equal(s.cracks.length, 0);
});

test('each squishy knows its real outline extent for fitting on screen', () => {
  const butter = make('butter'), berry = make('berry'), mochi = make('mochi');
  assert.ok(butter.extent.x > butter.extent.y, 'butter is wide');
  assert.ok(berry.extent.y > berry.extent.x, 'berry is tall, crown included');
  assert.ok(Math.abs(mochi.extent.x - mochi.extent.y) < 0.2, 'mochi is roundish');
});

const twoFingers = (from, to, key = 'cube') => {
  const s = new Squishy(SQUISHIES[key], FILLINGS.jelly); s.R = 100; s.stretchy = true;
  s.press('pointer1', -40, 0, 1, 0); s.press('pointer2', 40, 0, 1, 0);
  for (let i = 0; i <= 20; i++) {
    const d = from + ((to - from) * i) / 20;
    s.reach('pointer1', -d, 0, i * 16); s.reach('pointer2', d, 0, i * 16);
    for (let k = 0; k < 4; k++) s.step(1 / 120);
  }
  return s;
};

test('two fingers pulling apart stretch it, pushing together squeeze it, within limits', () => {
  const wide = twoFingers(40, 400), tight = twoFingers(60, 10);
  assert.ok(wide.stretch.amount > 0.25 && wide.stretch.amount < 0.45, `${wide.stretch.amount}`);
  assert.ok(tight.stretch.amount < -0.15 && tight.stretch.amount > -0.35, `${tight.stretch.amount}`);
});

test('a stretched squishy wobbles back past its shape, then rests', () => {
  const s = twoFingers(40, 200); let lowest = 1;
  s.release('pointer1'); s.release('pointer2');
  for (let i = 0; i < 120 * 12; i++) { s.step(1 / 120); lowest = Math.min(lowest, s.stretch.amount); }
  assert.ok(lowest < -0.05, 'swings past');
  assert.ok(Math.abs(s.stretch.amount) < 0.003, 'comes to rest');
});

test('one finger never stretches', () => {
  const s = new Squishy(SQUISHIES.mochi, FILLINGS.jelly); s.R = 100; s.stretchy = true;
  s.press('pointer1', 0, 0, 1, 0);
  for (let i = 0; i < 30; i++) { s.reach('pointer1', i * 10, 0, i * 16); s.step(1 / 120); }
  assert.equal(s.stretch.goal, 0);
});
