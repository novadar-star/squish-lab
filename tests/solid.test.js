import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';
import { BODY3D, FILLING3D } from '../src/config/bodies3d.js';
import { solidFor } from '../src/render3d/solid.js';
import { bodyPieces, fillingPieces } from '../src/render3d/pieces.js';
import { makeShape } from '../src/core/shape.js';
import { Squishy } from '../src/core/squishy.js';
import { Damage } from '../src/core/damage.js';

const make = (type, filling) => { const s = new Squishy(SQUISHIES[type], FILLINGS[filling]); s.R = 100; return s; };
const run = (s, seconds) => { for (let t = 0; t < seconds; t += 1 / 120) s.step(1 / 120); };

test('every squishy and filling has a 3D look', () => {
  assert.deepEqual(Object.keys(BODY3D).sort(), Object.keys(SQUISHIES).sort());
  assert.deepEqual(Object.keys(FILLING3D).sort(), Object.keys(FILLINGS).sort());
});

test('every solid is a closed mesh with clean numbers', () => {
  for (const [key, type] of Object.entries(SQUISHIES)) {
    const { position, normal, index } = solidFor(key, type).mesh(60);
    assert.ok(position.every(Number.isFinite) && normal.every(Number.isFinite), key);
    const edges = new Map();
    for (let t = 0; t < index.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const k = [index[t + a], index[t + b]].sort((x, y) => x - y).join();
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
    assert.ok([...edges.values()].every((n) => n === 2), `${key} has an open or doubled edge`);
  }
});

test('beads, crystals, seeds and sprinkles sit on the body, not beside it', () => {
  for (const [key, type] of Object.entries(SQUISHIES)) {
    const solid = solidFor(key, type);
    const groups = [...bodyPieces(solid, type), ...Object.values(FILLING3D).flatMap((look) => fillingPieces(solid, type, look))];
    for (const { kind, list } of groups) {
      assert.ok(list.length > 0, `${key} has no ${kind}`);
      if (kind === 'leaf' || kind === 'stem') continue;
      for (const { at, up } of list) {
        assert.ok(Math.abs(Math.hypot(...up) - 1) < 1e-6, `${key} ${kind} normal`);
        assert.ok(Math.abs(at[2] - solid.surface(at[0], at[1])) < 0.12 || up[2] < 0.5, `${key} ${kind} floats`);
      }
    }
  }
});

test('boxy outlines have straight sides, with no gaps in the table', () => {
  const r = makeShape(SQUISHIES.cube.shape), n = r.length;
  for (let i = 0; i < n; i++) assert.ok(Math.abs(r[i] - r[(i + 1) % n]) < 0.08, `jump at ${i}`);
});

test('crunchy fillings break where they are pressed, then heal', () => {
  const s = make('mochi', 'wax');
  s.press('a', 40, 0, 1);
  run(s, 1);
  assert.ok(s.damage.at(0.4, 0) > 0.6, `only ${s.damage.at(0.4, 0)}`);
  assert.ok(s.damage.at(-0.8, 0) < 0.05, 'the far side stays whole');
  s.release('a');
  run(s, 8);
  assert.equal(s.damage.any, false);
});

test('damage is stored y up, like the 3D renderer reads it', () => {
  const d = new Damage();
  d.step([{ x: 0, y: -50, depth: 1, held: true }], 100, 1, false, 0.2); // physics is y down: this is above center
  assert.ok(d.at(0, 0.5) > 0.3 && d.at(0, -0.5) < 0.01);
});

test('wet fillings never crack, and wobble more than crunchy ones', () => {
  const swing = (filling) => {
    const s = make('mochi', filling);
    s.press('a', 0, 0, 1); run(s, 1); s.release('a');
    let low = 0;
    for (let i = 0; i < 240; i++) { s.step(1 / 120); low = Math.min(low, s.squash); }
    return { low: -low, s };
  };
  const wet = swing('jelly'), dry = swing('wax');
  assert.equal(wet.s.damage.any, false);
  assert.ok(wet.low > dry.low * 3, `jelly ${wet.low}, wax ${dry.low}`);
});

test('a press on empty background misses, and a press in the donut hole lands on the ring', () => {
  const s = make('mochi', 'wax');
  assert.ok(s.hits(0, 0) && s.hits(80, 0));
  assert.ok(!s.hits(170, 0) && !s.hits(0, -200));
  const ring = make('donut', 'wax');
  assert.ok(Math.hypot(...ring.clampToBody(2, 1)) > 40);
  assert.ok(Math.hypot(...ring.clampToBody(0, 0)) > 40);
});
