import test from 'node:test';
import assert from 'node:assert/strict';
import { Coat } from '../src/core/coat.js';
import { Loose, MAX_LOOSE } from '../src/render3d/loose.js';
import { cover, seeded } from '../src/render3d/pieces.js';
import { solidFor } from '../src/render3d/solid.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { TRAY } from '../src/config/stage3d.js';

const points = cover(solidFor('butter', SQUISHIES.butter), 420, 0.075, 77).points;
const flake = (over = {}) => ({ kind: 'flake', shape: 0, at: [0, 1, 0.6], out: [0, 0.4, 0.9], speed: 1, size: [0.1, 0.1, 0.012], tint: [1, 1, 1], ...over });

test('wax comes off where you press, ends clean, and a new coat brings it back', () => {
  const coat = new Coat(points), rand = seeded(4), finger = [0, 0, 0.62];
  assert.equal(coat.left, 1);
  for (let i = 0; i < 6; i++) { const c = coat.chip(finger, rand); assert.ok(Math.hypot(c.at[0], c.at[1], c.at[2] - 0.62) < 0.7, 'breaks near the finger'); }
  assert.ok(coat.left < 1 && coat.left > 0.7);
  let chips = 6;
  while (coat.chip(finger, rand)) chips++;
  assert.equal(coat.left, 0);
  assert.ok(chips > 40 && chips < 300, `${chips} chips for a whole coat`);
  assert.ok(coat.bytes.every((v) => v === 255));
  coat.renew();
  assert.equal(coat.left, 1);
  assert.ok(coat.bytes.every((v) => v === 0));
});

test('loose pieces come to rest on the tray and never fall through it', () => {
  const loose = new Loose(), rand = seeded(9);
  for (const kind of ['flake', 'crystal', 'bead']) for (let i = 0; i < 20; i++) loose.add(flake({ kind, out: [rand() * 2 - 1, 0.3, rand()], speed: 2, size: [0.05, 0.05, 0.05] }), null, rand);
  for (let t = 0; t < 7 * 60; t++) {
    loose.step(1 / 60, null);
    for (const p of loose.pieces) assert.ok(p.at[1] > 0, 'above the tray floor');
  }
  assert.equal(loose.moving, false);
  for (const p of loose.pieces) assert.ok(Math.abs(p.at[0]) < TRAY.x && Math.abs(p.at[2]) < TRAY.z && p.at[1] < 0.15);
});

test('the oldest pieces are reused past the limit, and go back where they came from', () => {
  const loose = new Loose(); let home = 0;
  for (let i = 0; i < MAX_LOOSE + 30; i++) loose.add(flake({ home: () => home++ }), null);
  assert.equal(loose.pieces.length, MAX_LOOSE);
  assert.equal(home, 30);
});

test('with reduced motion, pieces are simply there, at rest', () => {
  const loose = new Loose(); loose.still = true;
  loose.add(flake(), null);
  assert.equal(loose.moving, false);
  assert.ok(loose.pieces[0].at[1] < 0.1);
});
