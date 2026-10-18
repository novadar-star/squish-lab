import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeShape, radiusAt, SHAPE_RES } from '../src/core/shape.js';
import { SQUISHIES } from '../src/config/squishies.js';

test('every squishy shape fills all angles and is normalized to mean radius 1', () => {
  for (const [key, type] of Object.entries(SQUISHIES)) {
    const r = makeShape(type.shape);
    assert.equal(r.length, SHAPE_RES, key);
    assert.ok(r.every((v) => v > 0.3 && v < 2), `${key} has a missing or extreme radius`);
    const mean = r.reduce((s, v) => s + v, 0) / r.length;
    assert.ok(Math.abs(mean - 1) < 1e-4, `${key} mean radius is ${mean}`);
  }
});

test('a circle is uniform', () => {
  const r = makeShape({ kind: 'super', ax: 1, ay: 1, n: 2 });
  assert.ok(Math.max(...r) - Math.min(...r) < 0.02);
});

test('radiusAt interpolates between samples and wraps around', () => {
  const table = new Float32Array([1, 2, 3, 4]);
  assert.equal(radiusAt(table, 0), 1);
  assert.equal(radiusAt(table, Math.PI / 4), 1.5);   // halfway between samples 0 and 1
  assert.equal(radiusAt(table, Math.PI * 1.75), 2.5); // between the last sample and the first
});
