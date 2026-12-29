import { test } from 'node:test';
import assert from 'node:assert/strict';

// just enough of a page for the renderer
const page = Object.assign(new EventTarget(), { hidden: false });
globalThis.document = page;
globalThis.window = Object.assign(new EventTarget(), { devicePixelRatio: 2 });
globalThis.matchMedia = () => ({ matches: false });
globalThis.ResizeObserver = class { observe() {} };
const { Renderer, STEPS } = await import('../src/render/renderer.js');

const make = () => {
  const ctx = new Proxy({}, { get: () => () => {} });
  const r = new Renderer({ getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 712 }) });
  const studio = { seen: [], setDetail(d) { this.seen.push(d); }, loose: { moving: false } };
  r.useStudio(studio); r.real = true;
  return { r, studio };
};
const frames = (r, dt, seconds) => { for (let t = 0; t < seconds; t += dt) { r.keepPace(dt); r.real = !!r.studio; } };

test('a slow device gives up sharpness, then shadows, then background, then loose pieces', () => {
  const { r, studio } = make();
  frames(r, 1 / 20, 40);
  assert.equal(r.level, STEPS.length - 1);
  assert.ok(r.studio, 'still 3D: slow is not the same as impossible');
  const changed = studio.seen.map((s, i) => Object.keys(s).find((k) => String(s[k]) !== String(STEPS[i][k])));
  assert.deepEqual(changed, ['density', 'density', 'shadow', 'plain', 'loose', 'density']);
});

test('a smooth device keeps everything', () => {
  const { r } = make();
  frames(r, 1 / 60, 30);
  assert.equal(r.level, 0);
});

test('slow frames while loading, one long pause, and coming back to the tab do not count', () => {
  const { r } = make();
  frames(r, 0.2, 1.8);
  frames(r, 1 / 60, 5);
  r.keepPace(4);
  page.hidden = true; frames(r, 1, 20);
  page.hidden = false; page.dispatchEvent(new Event('visibilitychange'));
  frames(r, 0.2, 1.8);
  frames(r, 1 / 60, 5);
  assert.equal(r.level, 0);
});

test('when 3D really cannot run it rests in 2D, and tries again later', () => {
  const { r, studio } = make();
  frames(r, 0.4, 22);
  assert.equal(r.studio, null);
  frames(r, 1 / 60, 20);
  assert.equal(r.studio, null, 'not right away');
  frames(r, 1 / 60, 12);
  assert.equal(r.studio, studio);
});

test('a device where every frame is very long is slow, not paused', () => {
  const { r } = make();
  frames(r, 0.9, 12);
  assert.ok(r.level > 0);
});
