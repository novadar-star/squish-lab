import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeShare, decodeShare } from '../src/ui/share.js';
import { SquishCounter, isMilestone, milestoneMessage, dayKey } from '../src/ui/counter.js';
import { inAppBrowser } from '../src/ui/environment.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';

const catalog = { squishies: SQUISHIES, fillings: FILLINGS };

test('a shared squishy survives the round trip through the link', () => {
  const original = { type: 'berry', filling: 'vaseline', color: '#E9455A', look: 'toon', face: true };
  const decoded = decodeShare('#' + encodeShare(original), catalog);
  assert.deepEqual(decoded, { type: 'berry', filling: 'vaseline', color: '#e9455a', look: 'toon', face: true });
});

test('share links ignore unknown or malformed values', () => {
  assert.equal(decodeShare('', catalog), null);
  assert.equal(decodeShare('#top', catalog), null);
  assert.equal(decodeShare('#s=unicorn&f=lava', catalog), null);
  const partial = decodeShare('#s=mochi&f=lava&c=not-a-color', catalog);
  assert.equal(partial.type, 'mochi');
  assert.equal(partial.filling, undefined);
  assert.equal(partial.color, undefined);
});

function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
}

test('the counter tracks today and all-time, and resets today at midnight', () => {
  let now = new Date(2026, 9, 20, 23, 59);
  const storage = memoryStorage();
  const counter = new SquishCounter({ storage, now: () => now });
  for (let i = 0; i < 30; i++) counter.add();
  assert.equal(counter.today, 30);
  now = new Date(2026, 9, 21, 0, 1);
  assert.equal(counter.today, 0);
  assert.equal(counter.total, 30);
  counter.add();
  // a fresh instance reads the same saved state
  const again = new SquishCounter({ storage, now: () => now });
  assert.equal(again.today, 1);
  assert.equal(again.total, 31);
});

test('milestones fire at the listed counts and every 1,000 after', () => {
  const storage = memoryStorage();
  const counter = new SquishCounter({ storage, now: () => new Date(2026, 9, 20) });
  const hits = [];
  for (let i = 0; i < 3000; i++) { const m = counter.add(); if (m) hits.push(m); }
  assert.deepEqual(hits, [25, 100, 250, 500, 1000, 2000, 3000]);
  assert.ok(!isMilestone(26));
  assert.match(milestoneMessage(1000), /^1,000 squishes today\./);
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

test('in-app browsers are recognized so the camera hint can show', () => {
  assert.equal(inAppBrowser('Mozilla/5.0 (iPhone) [FBAN/FBIOS;FBAV/450.0]'), 'Facebook');
  assert.equal(inAppBrowser('Mozilla/5.0 (Linux; Android 14) Instagram 320.0'), 'Instagram');
  assert.equal(inAppBrowser('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36'), null);
});
