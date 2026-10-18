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
  assert.ok(depth(slow) > depth(fast) * 3);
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
