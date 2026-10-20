import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../api/visit.js';
import { VisitorCounter } from '../src/ui/visitors.js';

/** A fake Upstash REST endpoint backed by a Map. */
function fakeRedis() {
  const db = new Map();
  const fetchImpl = async (url, { body }) => {
    const results = JSON.parse(body).map(([cmd, key, n]) => {
      if (cmd === 'GET') return { result: db.get(key) ?? null };
      if (cmd === 'INCR') db.set(key, (db.get(key) ?? 0) + 1);
      if (cmd === 'INCRBY') db.set(key, (db.get(key) ?? 0) + n);
      return { result: db.get(key) };
    });
    return { ok: true, json: async () => results };
  };
  return { db, fetchImpl };
}
const env = { url: 'https://redis.test', token: 't' };
const post = (body) => new Request('https://x/api/visit', { method: 'POST', body: JSON.stringify(body) });

test('the API counts a visitor once and adds squishes in batches', async () => {
  const { fetchImpl } = fakeRedis();
  let r = await (await handle(post({ first: true, squishes: 5 }), env, fetchImpl)).json();
  assert.deepEqual(r, { visitors: 1, squishes: 5 });
  r = await (await handle(post({ squishes: 3 }), env, fetchImpl)).json();
  assert.deepEqual(r, { visitors: 1, squishes: 8 });
  r = await (await handle(new Request('https://x/api/visit'), env, fetchImpl)).json();
  assert.deepEqual(r, { visitors: 1, squishes: 8 });
});

test('the API clamps bad or huge batches and reports when storage is missing', async () => {
  const { fetchImpl } = fakeRedis();
  let r = await (await handle(post({ squishes: 1e9 }), env, fetchImpl)).json();
  assert.equal(r.squishes, 300);
  r = await (await handle(post({ squishes: -50, first: 'yes' }), env, fetchImpl)).json();
  assert.deepEqual(r, { visitors: 0, squishes: 300 });
  assert.deepEqual(await (await handle(post({}), {}, fetchImpl)).json(), { connected: false });
  assert.equal((await handle(new Request('https://x/api/visit', { method: 'DELETE' }), env, fetchImpl)).status, 405);
});

test('the browser counter marks a device as seen only after a successful count', async () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const { fetchImpl: redisFetch } = fakeRedis();
  let online = false;
  const fetchImpl = (url, init) => (online ? handle(new Request('https://x' + url, init), env, redisFetch) : Promise.reject(new Error('offline')));
  const totals = [];
  const make = () => new VisitorCounter({ storage, fetchImpl, onTotals: (t) => totals.push(t) });

  const offlineVisit = make();
  assert.equal(await offlineVisit.start(), false);
  clearInterval(offlineVisit.timer);
  assert.equal(store.get('squishlab:visitor'), undefined, 'not marked while offline');

  online = true;
  const visit = make();
  await visit.start();
  clearInterval(visit.timer);
  visit.add(); visit.add(); visit.add();
  await visit.flush();
  assert.equal(store.get('squishlab:visitor'), '1');
  assert.deepEqual(totals.at(-1), { visitors: 1, squishes: 3 });

  const again = make();          // same device comes back
  await again.start();
  clearInterval(again.timer);
  assert.equal(totals.at(-1).visitors, 1, 'a returning device is not counted twice');
});

test('the visitor count reads like a packaging serial', async () => {
  const { formatSerial } = await import('../src/ui/visitors.js');
  assert.equal(formatSerial(7), '00007');
  assert.equal(formatSerial(1204), '01204');
  assert.equal(formatSerial(99999), '99999');
  assert.equal(formatSerial(123456), (123456).toLocaleString());
});
