import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { rubberBand, settlesOpen } = await import('../src/ui/sheet.js');

test('between its two rest positions the sheet sits exactly under the finger', () => {
  assert.equal(rubberBand(120, 400), 120);
  assert.equal(rubberBand(0, 400), 0);
  assert.equal(rubberBand(400, 400), 400);
});

test('past either rest position the sheet resists instead of stopping dead', () => {
  assert.equal(rubberBand(-100, 400), -20);
  assert.equal(rubberBand(500, 400), 420);
});

test('a slow drag settles on whichever side of halfway it was let go', () => {
  assert.equal(settlesOpen({ y: 150, closedY: 400, velocity: 0 }), true);
  assert.equal(settlesOpen({ y: 250, closedY: 400, velocity: 0 }), false);
});

test('a quick flick wins over distance', () => {
  assert.equal(settlesOpen({ y: 360, closedY: 400, velocity: -0.5 }), true, 'flicked up from near the bottom');
  assert.equal(settlesOpen({ y: 40, closedY: 400, velocity: 0.5 }), false, 'flicked down from near the top');
});
