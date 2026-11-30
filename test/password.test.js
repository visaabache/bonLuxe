// Changing the admin password from Réglages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleAdmin, hashPassword, checkHash, secretFingerprint, PASSWORD_MIN } from '../src/admin.js';

// A tiny stand-in for D1 that knows the few queries sign-in and the password change run.
function fakeDb() {
  const state = { auth: null, hits: [] };
  const stmt = (sql, args = []) => ({
    sql,
    args,
    bind: (...a) => stmt(sql, a),
    async first() {
      if (sql.startsWith('SELECT hash, env_fp FROM admin_auth')) return state.auth;
      if (sql.startsWith('SELECT COUNT(*) AS n FROM rate_hits')) return { n: state.hits.filter((h) => h.bucket === args[0] && h.at > args[1]).length };
      return null;
    },
    async all() {
      return { results: [] };
    },
    async run() {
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
const login = async (env, password) => call(env, '/login', { method: 'POST', body: { password } });

test('password hashes: salted, verifiable, and never the password itself', async () => {
  const a = await hashPassword('Correct-Horse-9');
  const b = await hashPassword('Correct-Horse-9');
  assert.match(a, /^pbkdf2\$100000\$[\w-]+\$[\w-]+$/);
  assert.notEqual(a, b, 'a random salt makes every hash different');
  assert.ok(!a.includes('Correct-Horse-9'));
  assert.equal(await checkHash('Correct-Horse-9', a), true);
  assert.equal(await checkHash('correct-horse-9', a), false);
  assert.equal(await checkHash('Correct-Horse-9', 'garbage'), false);
  assert.equal(await checkHash('x', 'pbkdf2$999999999$AAAA$AAAA'), false, 'refuses absurd round counts');
  assert.notEqual(await secretFingerprint('one'), await secretFingerprint('two'));
  assert.equal(PASSWORD_MIN, 10);
});

test('change the password in the admin: the new one works, the old one and other sessions stop working', async () => {
  const DB = fakeDb();
  const env = { ADMIN_PASSWORD: 'old-pass-1', DB };

  const first = await login(env, 'old-pass-1');
  assert.equal(first.status, 200);
  const otherDevice = sessionOf(await login(env, 'old-pass-1'));
  const me = await (await call(env, '/me', { cookie: sessionOf(first) })).json();
  assert.equal(me.weak_password, true);
  assert.equal(me.custom_password, false);

  // Wrong current password: refused with 403 (stays on the page) and counted like a failed sign-in.
  const wrong = await call(env, '/password', { method: 'POST', cookie: sessionOf(first), body: { current: 'nope', next: 'Bon-Luxe-2026!' } });
  assert.equal(wrong.status, 403);
  assert.equal((await wrong.json()).error, 'wrong_password');
  assert.equal(DB.state.hits.length, 1);

  // Too short, or unchanged.
  assert.equal((await (await call(env, '/password', { method: 'POST', cookie: sessionOf(first), body: { current: 'old-pass-1', next: 'short' } })).json()).error, 'password_short');
  assert.equal((await (await call(env, '/password', { method: 'POST', cookie: sessionOf(first), body: { current: 'old-pass-1', next: 'old-pass-1' } })).json()).error, 'password_same');

  // The real change.
  const changed = await call(env, '/password', { method: 'POST', cookie: sessionOf(first), body: { current: 'old-pass-1', next: 'Bon-Luxe-2026!' } });
  assert.equal(changed.status, 200);
  assert.ok(DB.state.auth.hash.startsWith('pbkdf2$'), 'only a hash is stored');
  assert.ok(!JSON.stringify(DB.state).includes('Bon-Luxe-2026!'));
  const fresh = sessionOf(changed);
  assert.equal((await call(env, '/me', { cookie: fresh })).status, 200, 'this device stays signed in');
  assert.equal((await call(env, '/me', { cookie: otherDevice })).status, 401, 'other devices are signed out');
  assert.equal((await call(env, '/me', { cookie: sessionOf(first) })).status, 401, 'the old session cookie no longer works');
  assert.equal((await (await call(env, '/me', { cookie: fresh })).json()).custom_password, true);

  assert.equal((await login(env, 'old-pass-1')).status, 401, 'the old password is refused');
  assert.equal((await login(env, 'Bon-Luxe-2026!')).status, 200, 'the new password works');
});

test('forgot the password: a new ADMIN_PASSWORD secret in Cloudflare always lets the seller back in', async () => {
  const DB = fakeDb();
  const env = { ADMIN_PASSWORD: 'first-secret-123', DB };
  const s = sessionOf(await login(env, 'first-secret-123'));
  await call(env, '/password', { method: 'POST', cookie: s, body: { current: 'first-secret-123', next: 'chosen-in-admin' } });
  assert.equal((await login(env, 'first-secret-123')).status, 401);

  const reset = { ...env, ADMIN_PASSWORD: 'new-secret-456' };
  assert.equal((await login(reset, 'chosen-in-admin')).status, 401, 'the forgotten password stops counting');
  assert.equal((await login(reset, 'new-secret-456')).status, 200, 'the new secret works');
});

test('changing the password needs a signed-in session', async () => {
  const env = { ADMIN_PASSWORD: 'old-pass-1', DB: fakeDb() };
  const res = await call(env, '/password', { method: 'POST', body: { current: 'old-pass-1', next: 'Bon-Luxe-2026!' } });
  assert.equal(res.status, 401);
  assert.equal(env.DB.state.auth, null);
});
