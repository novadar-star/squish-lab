import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickShuffle } from '../src/ui/shuffle.js';
import { silentWav, isIOS } from '../src/audio/unlock.js';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';
import { SWATCHES } from '../src/config/palette.js';

const catalog = { squishies: SQUISHIES, fillings: FILLINGS, swatches: SWATCHES };

test('shuffle always changes both the squishy and the filling', () => {
  let current = { type: 'mochi', filling: 'wax' };
  for (let i = 0; i < 200; i++) {
    const next = pickShuffle(current, catalog);
    assert.notEqual(next.type, current.type);
    assert.notEqual(next.filling, current.filling);
    assert.ok(SQUISHIES[next.type] && FILLINGS[next.filling]);
    assert.match(next.color, /^#[0-9a-f]{6}$/i);
    current = next;
  }
});

test('shuffle can reach every squishy and filling', () => {
  const types = new Set(), fills = new Set();
  for (let i = 0; i < 500; i++) {
    const n = pickShuffle({ type: 'mochi', filling: 'wax' }, catalog);
    types.add(n.type); fills.add(n.filling);
  }
  assert.equal(types.size, Object.keys(SQUISHIES).length - 1);
  assert.equal(fills.size, Object.keys(FILLINGS).length - 1);
});

test('the silent clip is a valid, silent WAV', () => {
  const buf = silentWav(0.5, 8000), v = new DataView(buf);
  const tag = (o) => String.fromCharCode(...new Uint8Array(buf, o, 4));
  assert.equal(tag(0), 'RIFF');
  assert.equal(tag(8), 'WAVE');
  assert.equal(tag(36), 'data');
  assert.equal(v.getUint32(24, true), 8000);
  assert.equal(buf.byteLength, 44 + 8000);
  assert.ok(new Uint8Array(buf, 44).every((b) => b === 0));
});

test('iPhones and iPads are detected for the silent-switch workaround', () => {
  assert.ok(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)', 'iPhone', 5));
  assert.ok(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 5)); // iPadOS
  assert.ok(!isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'MacIntel', 0));
  assert.ok(!isIOS('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5));
});
