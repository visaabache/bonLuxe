// Two-step verification (authenticator app codes) for the admin, and the HTTPS redirect.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { handleAdmin, totpCode, checkTotp, base32, unbase32 } from '../src/admin.js';

test('TOTP codes match the RFC 6238 reference values', async () => {
  const key = new TextEncoder().encode('12345678901234567890');
  // RFC 6238, SHA-1, 8 digits: T=59s -> 94287082, T=1111111109s -> 07081804, T=20000000000s -> 65353130.
  assert.equal(await totpCode(key, Math.floor(59 / 30), 8), '94287082');
  assert.equal(await totpCode(key, Math.floor(1111111109 / 30), 8), '07081804');
  assert.equal(await totpCode(key, Math.floor(20000000000 / 30), 8), '65353130');
  assert.equal(await totpCode(key, Math.floor(59 / 30)), '287082', '6-digit codes are the last six digits');
  assert.deepEqual([...unbase32(base32(key))], [...key]);
  assert.equal(unbase32('not base32!'), null);
});

test('a code is accepted once, within one step of clock drift, and never replayed', async () => {
  const secret = base32(crypto.getRandomValues(new Uint8Array(20)));
  const bytes = unbase32(secret);
  const now = 1_800_000_000_000;
  const step = Math.floor(now / 30000);
  const code = await totpCode(bytes, step);
  assert.equal(await checkTotp(secret, code, 0, now), step);
  assert.equal(await checkTotp(secret, code.slice(0, 3) + ' ' + code.slice(3), 0, now), step, 'a space in the middle is fine');
  assert.equal(await checkTotp(secret, code, step, now), -1, 'the same code twice is refused');
  assert.equal(await checkTotp(secret, await totpCode(bytes, step - 1), 0, now), step - 1, '30 s late still works');
  assert.equal(await checkTotp(secret, await totpCode(bytes, step - 3), 0, now), -1, '90 s late does not');
  assert.equal(await checkTotp(secret, '000000', 0, now) === step && code !== '000000', false);
  assert.equal(await checkTotp(secret, 'abcdef', 0, now), -1);
});

// Minimal D1 stand-in for the sign-in, password and two-step verification queries.
function fakeDb() {
  const state = { auth: null, tfa: null, hits: [] };
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async first() {
      if (sql.startsWith('SELECT hash, env_fp FROM admin_auth')) return state.auth;
      if (sql.startsWith('SELECT secret, env_fp, last_step FROM admin_2fa')) return state.tfa;
      if (sql.startsWith('SELECT COUNT(*) AS n FROM rate_hits')) return { n: state.hits.filter((h) => h.bucket === args[0] && h.at > args[1]).length };
      return null;
    },
    async all() {
      return { results: [] };
    },
    async run() {
      if (sql.startsWith('INSERT INTO admin_2fa')) state.tfa = { secret: args[0], env_fp: args[1], last_step: args[2] };
      if (sql.startsWith('UPDATE admin_2fa SET last_step')) state.tfa.last_step = args[0];
      if (sql.startsWith('DELETE FROM admin_2fa')) state.tfa = null;
      if (sql.startsWith('INSERT INTO admin_auth')) state.auth = { hash: args[0], env_fp: args[1] };
      if (sql.startsWith('INSERT INTO rate_hits')) state.hits.push({ bucket: args[0], at: args[1] });
      if (sql.startsWith('DELETE FROM rate_hits WHERE bucket')) state.hits = state.hits.filter((h) => h.bucket !== args[0]);
      return {};
    },
  });
  return { state, prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const call = (env, path, { method = 'GET', body, cookie } = {}) => {
  const url = new URL(`https://bonluxe.store/api/admin${path}`);
  const headers = { 'user-agent': 'Mozilla/5.0' };
  if (body) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  return handleAdmin(new Request(url, { method, headers, body: body ? JSON.stringify(body) : undefined }), env, url, {});
};
const sessionOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
const codeFor = async (secret, offset = 0) => totpCode(unbase32(secret), Math.floor(Date.now() / 30000) + offset);

test('two-step verification: switch on, sign in with password + code, switch off', async () => {
  const DB = fakeDb();
  const env = { ADMIN_PASSWORD: 'sample-secret-1', DB };
  const s1 = sessionOf(await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } }));
  const other = sessionOf(await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } }));

  const { secret, uri } = await (await call(env, '/2fa/start', { method: 'POST', cookie: s1, body: {} })).json();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.match(uri, /^otpauth:\/\/totp\/BonLuxe%3Aadmin\?secret=[A-Z2-7]{32}&issuer=BonLuxe/);
  assert.equal(DB.state.tfa, null, 'nothing is stored before the app proves it works');

  // Confirming needs the right password and a right code.
  assert.equal((await call(env, '/2fa/enable', { method: 'POST', cookie: s1, body: { secret, code: await codeFor(secret), password: 'nope' } })).status, 403);
  assert.equal((await (await call(env, '/2fa/enable', { method: 'POST', cookie: s1, body: { secret, code: '000000', password: 'sample-secret-1' } })).json()).error, 'wrong_code');
  const on = await call(env, '/2fa/enable', { method: 'POST', cookie: s1, body: { secret, code: await codeFor(secret), password: 'sample-secret-1' } });
  assert.equal(on.status, 200);
  const s2 = sessionOf(on);
  assert.equal((await (await call(env, '/me', { cookie: s2 })).json()).two_factor, true);
  assert.equal((await call(env, '/me', { cookie: other })).status, 401, 'other devices are signed out');

  // Sign-in now needs the code.
  const noCode = await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } });
  assert.equal(noCode.status, 401);
  assert.equal((await noCode.json()).error, 'code_required');
  assert.equal((await (await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1', code: '123456' } })).json()).error, 'wrong_code');
  assert.equal((await call(env, '/login', { method: 'POST', body: { password: 'wrong', code: await codeFor(secret, 1) } })).status, 401, 'a code never rescues a wrong password');
  const next = await codeFor(secret, 1);
  const ok = await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1', code: next } });
  assert.equal(ok.status, 200);
  assert.equal((await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1', code: next } })).status, 401, 'a used code cannot be replayed');

  // Switching off needs password + a fresh code.
  assert.equal((await call(env, '/2fa/disable', { method: 'POST', cookie: sessionOf(ok), body: { password: 'sample-secret-1', code: '111111' } })).status, 403);
  // Two steps ahead of the code just used (the window allows one step of drift; the server clock may be at the next step).
  DB.state.tfa.last_step = Math.floor(Date.now() / 30000) - 2;
  const off = await call(env, '/2fa/disable', { method: 'POST', cookie: sessionOf(ok), body: { password: 'sample-secret-1', code: await codeFor(secret) } });
  assert.equal(off.status, 200);
  assert.equal(DB.state.tfa, null);
  assert.equal((await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } })).status, 200);
});

test('lost phone: a new ADMIN_PASSWORD secret in Cloudflare turns two-step verification off', async () => {
  const DB = fakeDb();
  const env = { ADMIN_PASSWORD: 'sample-secret-1', DB };
  const s = sessionOf(await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } }));
  const { secret } = await (await call(env, '/2fa/start', { method: 'POST', cookie: s, body: {} })).json();
  await call(env, '/2fa/enable', { method: 'POST', cookie: s, body: { secret, code: await codeFor(secret), password: 'sample-secret-1' } });
  assert.equal((await (await call(env, '/login', { method: 'POST', body: { password: 'sample-secret-1' } })).json()).error, 'code_required');
  const reset = { ...env, ADMIN_PASSWORD: 'sample-secret-2' };
  assert.equal((await call(reset, '/login', { method: 'POST', body: { password: 'sample-secret-2' } })).status, 200);
});

test('plain HTTP is sent to HTTPS with a permanent redirect', async () => {
  const env = { SITE_URL: 'https://bonluxe.store', ASSETS: { fetch: () => new Response('asset') } };
  const res = await worker.fetch(new Request('http://bonluxe.store/fr/shop?q=sac', { headers: { 'user-agent': 'Mozilla/5.0', 'cf-visitor': '{"scheme":"http"}' } }), env, {});
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://bonluxe.store/fr/shop?q=sac');
  // Visitors on HTTPS, and local development (no Cloudflare headers), are not redirected.
  const secure = await worker.fetch(new Request('https://bonluxe.store/robots.txt', { headers: { 'user-agent': 'Mozilla/5.0', 'cf-visitor': '{"scheme":"https"}' } }), env, {});
  assert.equal(secure.status, 200);
  const local = await worker.fetch(new Request('http://localhost:8787/robots.txt', { headers: { 'user-agent': 'Mozilla/5.0' } }), env, {});
  assert.equal(local.status, 200);
});
