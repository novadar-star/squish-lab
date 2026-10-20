import { test } from 'node:test';
import assert from 'node:assert/strict';
import { warpPoint } from '../src/render/frame.js';
import { cameraErrorMessage } from '../src/input/handTracker.js';
import { Squishy } from '../src/core/squishy.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';

test('the surface is pulled toward a finger, strongly nearby and not at all far away', () => {
  const finger = [{ x: 100, y: 100, strength: 0.3 }];
  const near = warpPoint([130, 100], finger, 40);
  const far = warpPoint([400, 100], finger, 40);
  assert.ok(near[0] < 130 && near[0] > 100, `near point moved to ${near[0]}`);
  assert.equal(near[1], 100);
  assert.ok(Math.abs(far[0] - 400) < 1e-6, 'far point stays put');
  assert.deepEqual(warpPoint([5, 5], [], 40), [5, 5]);
});

test('camera errors name the real cause', () => {
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }), /blocked/);
  assert.match(cameraErrorMessage({ name: 'NotFoundError' }), /No camera found/);
  assert.match(cameraErrorMessage({ name: 'NotReadableError' }), /busy/);
  assert.match(cameraErrorMessage(new Error('unsupported')), /can’t use the camera/);
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }, false), /can’t use the camera/);
});

test('the squishy reports when it has come to rest, so drawing can pause', () => {
  const s = new Squishy(SQUISHIES.mochi, FILLINGS.wax);
  s.R = 100;
  assert.ok(s.settled, 'starts at rest');
  s.press('a', 0, 0, 1);
  for (let i = 0; i < 30; i++) s.step(1 / 120);
  assert.ok(!s.settled, 'not at rest while pressed');
  s.release('a');
  for (let i = 0; i < 120 * 6; i++) s.step(1 / 120);
  assert.ok(s.settled, 'back at rest after it recovers');
});

test('surface details shrink under a finger and keep their size elsewhere', async () => {
  const { squeezeAt } = await import('../src/render/frame.js');
  const finger = [{ x: 0, y: 0, strength: 0.3 }];
  assert.ok(squeezeAt([0, 0], finger, 40) < 0.6);
  assert.ok(squeezeAt([500, 0], finger, 40) > 0.999);
  assert.ok(squeezeAt([0, 0], [{ x: 0, y: 0, strength: 0.85 }, { x: 0, y: 0, strength: 0.85 }], 40) >= 0.35, 'never vanishes');
});
