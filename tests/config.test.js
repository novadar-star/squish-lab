import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SQUISHIES } from '../src/config/squishies.js';
import { FILLINGS } from '../src/config/fillings.js';
import { shade, hexToHsl } from '../src/render/color.js';

const LAYERS = new Set([null, 'stretch', 'squeak', 'sigh', 'juice', 'knock', 'beat']);
const DECOS = new Set([null, 'flour', 'butter', 'bun', 'donut', 'paw', 'berry', 'cube']);

test('every squishy has the fields the physics, renderer and audio rely on', () => {
  for (const [key, t] of Object.entries(SQUISHIES)) {
    for (const field of ['name', 'desc', 'color', 'shape', 'rise', 'k', 'z', 'snd']) assert.ok(t[field] != null, `${key}.${field}`);
    for (const field of ['lp', 'pf', 'pq', 'pg', 'thumpF', 'sqMul']) assert.equal(typeof t.snd[field], 'number', `${key}.snd.${field}`);
    assert.ok(LAYERS.has(t.snd.layer), `${key} has unknown sound layer ${t.snd.layer}`);
    assert.ok(DECOS.has(t.deco), `${key} has unknown decoration ${t.deco}`);
    if (['stretch', 'squeak'].includes(t.snd.layer)) assert.equal(t.snd.squeak?.length, 2, `${key} needs a squeak range`);
    assert.match(t.color, /^#[0-9a-f]{6}$/i);
  }
});

test('crunchy fillings define a full grain recipe; wet ones define bubbles', () => {
  for (const [key, f] of Object.entries(FILLINGS)) {
    for (const field of ['k', 'z', 'give', 'spread', 'gloss', 'soft', 'sq', 'sqF', 'sqQ']) assert.equal(typeof f[field], 'number', `${key}.${field}`);
    if (f.crunch) for (const field of ['fr', 'q', 'dur', 'cl', 'gap', 'cg']) assert.ok(f[field] != null, `${key}.${field}`);
    if (f.bub) for (const field of ['bf', 'bRise', 'bd']) assert.ok(f[field] != null, `${key}.${field}`);
    assert.ok(f.minCoat > 0 && f.minCoat <= 1, `${key}.minCoat`);
  }
});

test('shade keeps the hue and clamps lightness', () => {
  const [h] = hexToHsl('#f7a8c4');
  assert.match(shade('#f7a8c4', 10), new RegExp(`^hsla\\(${h.toFixed(1)},`));
  assert.match(shade('#ffffff', 50), /,97\.0%,1\)$/);
});

test('slow-rise slider maps to a rise multiplier from 1x down to 0.06x', async () => {
  const { riseScaleFor } = await import('../src/core/settings.js');
  assert.equal(riseScaleFor(0), 1);
  assert.ok(Math.abs(riseScaleFor(1) - 0.06) < 1e-9);
  assert.ok(riseScaleFor(0.5) < 1 && riseScaleFor(0.5) > 0.06);
  assert.equal(riseScaleFor(5), riseScaleFor(1)); // clamped
});
