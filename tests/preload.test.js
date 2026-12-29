import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

test('the page asks for every script at once', () => {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.startsWith('vendor/')) return;
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)[^;]*?from '(\.[^']+)'/gms)) walk(posix.join(posix.dirname(file), from));
  };
  walk('src/main.js'); walk('src/render3d/studio.js'); // the second one loads a moment later
  seen.delete('src/main.js');
  const listed = [...readFileSync('index.html', 'utf8').matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), [...seen].sort());
});
