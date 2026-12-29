import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Goals, GOALS, goalFor, slimeOfTheDay, dayNumber } from '../src/core/goals.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';

const memory = (text) => ({ text, getItem() { return this.text ?? null; }, setItem(_, v) { this.text = v; } });
const make = (o = {}) => { const got = []; return { got, goals: new Goals({ squishies: SQUISHIES, fillings: FILLINGS, storage: memory(), onDone: (d) => got.push(d), today: () => 3, ...o }) }; };

test('every pair has a goal, and slimes in their own filling ask for the toppings', () => {
  for (const f of Object.keys(FILLINGS)) assert.ok(GOALS[f], f);
  assert.match(goalFor(SQUISHIES.honey, FILLINGS.butter).text, /toppings/);
  assert.match(goalFor(SQUISHIES.honey, FILLINGS.wax).text, /wax/);
});

test('wax finishes only when it is all off, once', () => {
  const { goals, got } = make();
  goals.set('mochi', 'wax');
  goals.update(0.1, { held: true, waxLeft: 0.4 });
  assert.equal(got.length, 0);
  goals.update(0.1, { held: true, waxLeft: 0 });
  goals.update(0.1, { held: true, waxLeft: 0 });
  assert.equal(got.length, 1);
  assert.equal(got[0].first, true);
});

test('a new coat restarts the goal, but the pair is not new twice', () => {
  const { goals, got } = make();
  goals.set('mochi', 'wax'); goals.update(0.1, { waxLeft: 0 }); goals.restart(); goals.update(0.1, { waxLeft: 0 });
  assert.deepEqual(got.map((d) => d.first), [true, false]);
});

test('kneading counts only while held', () => {
  const { goals, got } = make();
  goals.set('mochi', 'butter');
  goals.update(30, { held: false }); assert.equal(got.length, 0);
  goals.update(21, { held: true }); assert.equal(got.length, 1);
});

test('the slime of the day gives one stamp a day and changes every day', () => {
  const day = 3, type = slimeOfTheDay(SQUISHIES, day), { goals, got } = make();
  goals.set(type.key, type.start);
  for (let i = 0; i < 300; i++) goals.count('crunch');
  goals.restart(); for (let i = 0; i < 300; i++) goals.count('crunch');
  assert.deepEqual(got.map((d) => d.stamp), [true, false]);
  assert.notEqual(slimeOfTheDay(SQUISHIES, day + 1), type);
  assert.equal(dayNumber(new Date(2026, 11, 30, 23, 59)) - dayNumber(new Date(2026, 11, 30, 0, 1)), 0);
});

test('damaged saves are ignored', () => {
  const { goals } = make({ storage: memory('{"done":["nope+wax","mochi+wax"],"stamps":["x",4,4]}') });
  assert.deepEqual([...goals.done], ['mochi+wax']); assert.deepEqual(goals.stamps, [4]);
  assert.doesNotThrow(() => make({ storage: memory('{{{') }));
});
