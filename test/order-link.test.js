// The "Suivre ma commande" link of the admin's test email must open a real page, never a 404.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

// Empty store: no settings, no categories, no orders.
const db = {
  prepare: () => {
    const s = { bind: () => s, first: async () => null, all: async () => ({ results: [] }), run: async () => ({}) };
    return s;
  },
  batch: async () => [],
};
const env = { SITE_URL: 'https://bonluxe.store', DB: db, ASSETS: { fetch: () => new Response('asset') } };
const get = (path) => worker.fetch(new Request('https://bonluxe.store' + path, { headers: { 'user-agent': 'Mozilla/5.0' } }), env, { waitUntil() {} });

test('the test email sample order opens a sample order page, without telling the ad pixels about a purchase', async () => {
  const res = await get('/fr/order/TEST-0000?t=test');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /TEST-0000/);
  assert.match(html, /Exemple de commande/);
  assert.doesNotMatch(html, /"Purchase"/);
  assert.match(html, /noindex/);
});

test('an unknown order, or the sample number with a wrong token, is still a 404', async () => {
  assert.equal((await get('/fr/order/BL-9999?t=nope')).status, 404);
  assert.equal((await get('/fr/order/TEST-0000?t=wrong')).status, 404);
});
