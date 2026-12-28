import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickMimeType, extensionFor, clipFileName, formatSample, formatCountdown, canRecord, MIME_PREFERENCE } from '../src/media/recorder.js';
import { mixHex, cropRect, SoundStrip } from '../src/media/clip.js';

test('prefers mp4, falls back to webm, null when nothing records', () => {
  assert.equal(pickMimeType(() => true), MIME_PREFERENCE[0]);
  assert.equal(pickMimeType((t) => t.startsWith('video/webm')), 'video/webm;codecs=vp9,opus');
  assert.equal(pickMimeType(() => false), null);
  assert.equal(pickMimeType(undefined), null);
  assert.equal(pickMimeType(() => { throw new Error('x'); }), null);
});

test('file names are slugged and carry the right extension', () => {
  assert.equal(extensionFor('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(extensionFor('video/webm'), 'webm');
  assert.equal(clipFileName('Slow-Rise Bun', 'Wax Coat', 4, 'video/mp4'), 'squish-lab-slow-rise-bun-wax-coat-004.mp4');
  assert.equal(clipFileName('Crème Paw!', 'Jelly', 12, 'video/webm'), 'squish-lab-creme-paw-jelly-012.webm');
});

test('sample numbers and countdown', () => {
  assert.equal(formatSample(1), '001');
  assert.equal(formatSample(0), '001');
  assert.equal(formatSample('x'), '001');
  assert.equal(formatSample(1204), '1204');
  assert.equal(formatCountdown(10), '0:10');
  assert.equal(formatCountdown(6.2), '0:07');
  assert.equal(formatCountdown(-1), '0:00');
});

test('canRecord needs MediaRecorder, canvas capture and a container', () => {
  assert.equal(canRecord({}), false);
  class Canvas {} Canvas.prototype.captureStream = () => {};
  const MediaRecorder = { isTypeSupported: (t) => t === 'video/webm' };
  assert.equal(canRecord({ MediaRecorder, HTMLCanvasElement: Canvas }), true);
  assert.equal(canRecord({ MediaRecorder: { isTypeSupported: () => false }, HTMLCanvasElement: Canvas }), false);
  assert.equal(canRecord({ MediaRecorder, HTMLCanvasElement: class {} }), false);
});

test('mixHex blends colors', () => {
  assert.equal(mixHex('#ffffff', '#000000', 0.5), '#808080');
  assert.equal(mixHex('#ff0000', '#00ff00', 1), '#ff0000');
});

test('crop stays inside the canvas and follows the squishy', () => {
  const r = cropRect([400, 300], 100, 2, 1600, 1200);
  assert.equal(r.size, 600);
  assert.ok(r.sx >= 0 && r.sx + r.size <= 1600);
  assert.ok(r.sy >= 0 && r.sy + r.size <= 1200);
  const edge = cropRect([20, 20], 400, 1, 500, 500);
  assert.equal(edge.size, 500);
  assert.deepEqual([edge.sx, edge.sy], [0, 0]);
});

test('sound strip keeps the loudest moment per slice and fills left to right', () => {
  const strip = new SoundStrip(10, 10);
  assert.equal(strip.push(0.2, 0.3), 0);
  strip.push(0.5, 0.8);
  strip.push(0.9, 0.1);
  assert.ok(Math.abs(strip.bars[0] - 0.8) < 1e-6);
  assert.equal(strip.push(9.9, 1), 9);
  assert.equal(strip.push(30, 1), 9); // past the end stays on the last bar
});

test('on the bench, a clip is a tall piece of the stage that stays inside it', async () => {
  const { sceneRect } = await import('../src/media/clip.js');
  for (const [w, h, center, radius, dpr] of [[780, 1424, [195, 290], 120, 2], [908, 800, [454, 380], 245, 1], [600, 300, [300, 150], 70, 1]]) {
    const r = sceneRect(center, radius, dpr, w, h);
    assert.ok(Math.abs(r.sw / r.sh - 9 / 16) < 1e-9);
    assert.ok(r.sx >= 0 && r.sy >= 0 && r.sx + r.sw <= w + 1e-6 && r.sy + r.sh <= h + 1e-6);
  }
});
