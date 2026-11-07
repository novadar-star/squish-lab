import { test } from 'node:test';
import assert from 'node:assert/strict';

// the browser pieces these modules touch, as plain stand-ins
globalThis.window = new EventTarget();
globalThis.document = { body: {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let frames = [];
globalThis.requestAnimationFrame = (fn) => frames.push(fn);
const nextFrame = () => { const f = frames; frames = []; f.forEach((fn) => fn()); };

const { bindPointerInput } = await import('../src/input/pointer.js');
const { bindPanelToggle } = await import('../src/ui/panel.js');

const fakeSquishy = () => {
  const held = new Set();
  return {
    R: 100, held,
    press: (id) => held.add(id),
    release: (id) => held.delete(id),
    move() {},
    isHeld: (id) => held.has(id),
  };
};
const key = (type, code, target) => {
  const e = new Event(type, { cancelable: true });
  Object.defineProperty(e, 'code', { value: code });
  Object.defineProperty(e, 'target', { value: target });
  return e;
};

test('a held Space lets go when the window loses focus', () => {
  const squishy = fakeSquishy();
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} });
  bindPointerInput(canvas, squishy, () => [0, 0]);
  window.dispatchEvent(key('keydown', 'Space', canvas));
  assert.ok(squishy.isHeld('key'));
  window.dispatchEvent(new Event('blur'));
  assert.equal(squishy.isHeld('key'), false);
});

test('a held Space lets go even if focus moved to a button before the key came up', () => {
  const squishy = fakeSquishy();
  const canvas = Object.assign(new EventTarget(), { setPointerCapture() {} });
  bindPointerInput(canvas, squishy, () => [0, 0]);
  window.dispatchEvent(key('keydown', 'Space', canvas));
  window.dispatchEvent(key('keyup', 'Space', { tagName: 'BUTTON' }));
  assert.equal(squishy.isHeld('key'), false);
});

test('closing the panel right after opening it leaves it closed', () => {
  const el = () => Object.assign(new EventTarget(), { setAttribute() {}, dataset: {} });
  const app = el();
  const button = el();
  bindPanelToggle({ app, rail: el(), button, handle: el(), initialOpen: false });
  button.dispatchEvent(new Event('click'));   // open: waits two frames before sliding in
  button.dispatchEvent(new Event('click'));   // close again before those frames
  nextFrame(); nextFrame();
  assert.notEqual(app.dataset.panel, 'open');
});
