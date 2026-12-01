import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { ORIGIN, startPhiora } from './start.mjs';

let ph;
before(async () => { ph = await startPhiora(); });
after(() => ph.close());
const client = (...a) => ph.client(...a);
const member = () => ph.member();

test('register upgrades the guest in place: purchases and state carry over', async () => {
  const c = client();
  await c.put('/state/follow', { c_opal: 1 });
  await c.post('/shop/buy', { lookIds: ['lk2'] });
  const r = await c.post('/auth/register', { handle: 'Ada.Lace', name: 'Ada', password: 'correct horse' });
  assert.equal(r.status, 200); assert.equal(r.body.handle, 'ada.lace'); assert.equal(r.body.guest, false);
  assert.equal(r.body.passwordHash, undefined);
  assert.deepEqual((await c.get('/state/follow')).body, { c_opal: 1 });
  assert.ok((await c.get('/state/owned')).body.lk2);
  assert.equal((await c.get('/state/wallet')).body.usd, 1900);
  assert.equal((await c.post('/auth/register', { handle: 'other', name: 'x', password: 'password1' })).body.error, 'signed_in');
});

test('register validates and refuses taken or seeded handles', async () => {
  assert.equal((await client().post('/auth/register', { handle: 'ab', name: 'x', password: 'password1' })).body.error, 'bad_handle');
  assert.equal((await client().post('/auth/register', { handle: 'okname', name: '', password: 'password1' })).body.error, 'bad_name');
  assert.equal((await client().post('/auth/register', { handle: 'okname', name: 'x', password: 'short' })).body.error, 'bad_password');
  assert.equal((await client().post('/auth/register', { handle: 'noor.hale', name: 'x', password: 'password1' })).body.error, 'handle_taken');
  const a = client(); await a.post('/auth/register', { handle: 'twin', name: 'A', password: 'password1' });
  assert.equal((await client().post('/auth/register', { handle: 'twin', name: 'B', password: 'password1' })).body.error, 'handle_taken');
});

test('sign in from another browser reaches the same account; sign out starts a new guest', async () => {
  const a = client();
  await a.post('/auth/register', { handle: 'mira', name: 'Mira', password: 'pass-word-1' });
  await a.put('/state/votes', { p9: 'for' });
  const b = client();
  assert.equal((await b.post('/auth/signin', { handle: 'mira', password: 'nope-nope' })).status, 401);
  const ok = await b.post('/auth/signin', { handle: 'MIRA', password: 'pass-word-1' });
  assert.equal(ok.status, 200); assert.equal(ok.body.name, 'Mira');
  assert.deepEqual((await b.get('/state/votes')).body, { p9: 'for' });
  await b.post('/auth/logout');
  const after = await b.get('/me');
  assert.equal(after.body.guest, true); assert.notEqual(after.body.id, ok.body.id);
});

test('passwords are stored hashed, never in clear', async () => {
  const c = client();
  const r = await c.post('/auth/register', { handle: 'hashcheck', name: 'H', password: 'super-secret-pw' });
  const raw = JSON.stringify(ph.phiora.store.user(r.body.id));
  assert.ok(!raw.includes('super-secret-pw')); assert.match(ph.phiora.store.user(r.body.id).passwordHash, /^scrypt\$/);
});

test('repeated wrong passwords are throttled', async () => {
  const a = client(); await a.post('/auth/register', { handle: 'locked', name: 'L', password: 'right-password' });
  const b = client(); let last;
  for (let i = 0; i < 9; i++) last = await b.post('/auth/signin', { handle: 'locked', password: 'wrong-' + i });
  assert.equal(last.status, 429);
  assert.equal((await b.post('/auth/signin', { handle: 'locked', password: 'right-password' })).status, 429);
});

test('demo users are listed when demo sign-in is on', async () => {
  const r = await client().get('/auth/demo-users');
  assert.deepEqual(r.body, [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }]);
  assert.equal((await client().get('/me')).body.canDemo, true);
});

const tokenOf = (link, param) => new URL(link).searchParams.get(param);

test('register with an email sends a verify link; the link works once', async () => {
  const c = client();
  const r = await c.post('/auth/register', { handle: 'vera', name: 'Vera', password: 'password-v', email: 'Vera@Example.com' });
  assert.equal(r.status, 200); assert.equal(r.body.email, 'vera@example.com'); assert.equal(r.body.emailVerified, false);
  assert.match(r.body.devLink, /^http:\/\/localhost:3101\/\?phi_verify=/);
  const t = tokenOf(r.body.devLink, 'phi_verify');
  const ok = await c.post('/auth/verify', { token: t });
  assert.equal(ok.status, 200); assert.equal(ok.body.me.emailVerified, true);
  assert.equal((await c.get('/me')).body.emailVerified, true);
  assert.equal((await c.post('/auth/verify', { token: t })).body.error, 'bad_token');
  assert.equal((await client().post('/auth/register', { handle: 'vera2', name: 'V', password: 'password-v', email: 'vera@example.com' })).body.error, 'email_taken');
  assert.equal((await client().post('/auth/register', { handle: 'vera3', name: 'V', password: 'password-v', email: 'not-an-email' })).body.error, 'bad_email');
});

test('sign in with email as well as handle', async () => {
  const b = client();
  const r = await b.post('/auth/signin', { handle: 'VERA@example.com', password: 'password-v' });
  assert.equal(r.status, 200); assert.equal(r.body.handle, 'vera');
});

test('forgot → reset: new password works, old one and old sessions do not', async () => {
  const a = client(); await a.post('/auth/register', { handle: 'rex', name: 'Rex', password: 'old-password', email: 'rex@example.com' });
  const f = await client().post('/auth/forgot', { login: 'rex@example.com' });
  assert.equal(f.status, 200); assert.equal(f.body.ok, true); assert.match(f.body.devLink, /phi_reset=/);
  const b = client();
  assert.equal((await b.post('/auth/reset', { token: tokenOf(f.body.devLink, 'phi_reset'), password: 'short' })).body.error, 'bad_password');
  const r = await b.post('/auth/reset', { token: tokenOf(f.body.devLink, 'phi_reset'), password: 'new-password' });
  assert.equal(r.status, 200); assert.equal(r.body.handle, 'rex'); assert.equal(r.body.emailVerified, true);
  assert.equal((await b.get('/me')).body.handle, 'rex');
  assert.equal((await a.get('/me')).body.guest, true);
  assert.equal((await b.post('/auth/reset', { token: tokenOf(f.body.devLink, 'phi_reset'), password: 'another-one' })).body.error, 'bad_token');
  assert.equal((await client().post('/auth/signin', { handle: 'rex', password: 'old-password' })).status, 401);
  assert.equal((await client().post('/auth/signin', { handle: 'rex', password: 'new-password' })).status, 200);
});

test('forgot never reveals whether an account exists', async () => {
  const r = await client().post('/auth/forgot', { login: 'nobody@example.com' });
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true });
});

test('change password needs the current one and signs out other browsers', async () => {
  const a = client(); await a.post('/auth/register', { handle: 'pia', name: 'Pia', password: 'first-pass' });
  const b = client(); await b.post('/auth/signin', { handle: 'pia', password: 'first-pass' });
  assert.equal((await a.post('/auth/password', { current: 'wrong-pass', password: 'second-pass' })).status, 401);
  assert.equal((await a.post('/auth/password', { current: 'first-pass', password: 'second-pass' })).status, 200);
  assert.equal((await a.get('/me')).body.handle, 'pia');
  assert.equal((await b.get('/me')).body.guest, true);
  assert.equal((await client().post('/auth/password', { current: 'x', password: 'yyyyyyyy' })).status, 401);
});

test('add an email later, then verify it', async () => {
  const c = client(); await c.post('/auth/register', { handle: 'late', name: 'Late', password: 'late-pass-1' });
  assert.equal((await c.post('/auth/email', { email: 'vera@example.com' })).body.error, 'email_taken');
  const r = await c.post('/auth/email', { email: 'late@example.com' });
  assert.equal(r.status, 200); assert.equal(r.body.emailVerified, false);
  assert.equal((await c.post('/auth/verify', { token: tokenOf(r.body.devLink, 'phi_verify') })).status, 200);
  assert.equal((await client().post('/auth/email', { email: 'g@example.com' })).body.error, 'sign_in');
});

test('outbox keeps the mails in dev', async () => {
  const { readFileSync } = await import('node:fs');
  const lines = readFileSync(join(ph.root, 'data', 'outbox.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(lines.some((m) => m.to === 'rex@example.com' && /Reset/.test(m.subject)));
  assert.ok(lines.every((m) => !/password-/.test(m.text)));
});

test('forgot is throttled per address', async () => {
  let last; for (let i = 0; i < 6; i++) last = await client().post('/auth/forgot', { login: 'x' + i });
  assert.equal(last.status, 429);
});

test('list signed-in browsers and sign one out', async () => {
  const a = client(); await a.post('/auth/register', { handle: 'sana', name: 'Sana', password: 'sana-pass-1' });
  const b = client('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1');
  await b.post('/auth/signin', { handle: 'sana', password: 'sana-pass-1' });
  const list = (await a.get('/auth/sessions')).body;
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((x) => x.browser).sort(), ['Chrome on Windows', 'Safari on iOS']);
  assert.equal(list.filter((x) => x.current).length, 1);
  assert.ok(list.every((x) => x.id.length === 16 && !('sid' in x)));
  const other = list.find((x) => !x.current);
  assert.equal((await a.post('/auth/sessions/revoke', { id: other.id })).body.revoked, 1);
  assert.equal((await b.get('/me')).body.guest, true);
  assert.equal((await a.post('/auth/sessions/revoke', { id: 'nope' })).status, 404);
  assert.equal((await a.get('/me')).body.handle, 'sana');
});

test('export your data (never the password hash)', async () => {
  const c = client(); await c.post('/auth/register', { handle: 'exa', name: 'Exa', password: 'exa-pass-1' }); await c.put('/state/votes', { p1: 'for' });
  const r = await c.get('/me/export');
  assert.equal(r.status, 200); assert.match(r.headers.get('content-disposition'), /phiace-exa\.json/);
  assert.deepEqual(r.body.user.docs.votes, { p1: 'for' }); assert.equal(r.body.user.passwordHash, undefined); assert.ok(r.body.user.wallet);
});

test('delete the account: confirm with handle + password; the handle is free again', async () => {
  const c = client(); await c.post('/auth/register', { handle: 'gone', name: 'Gone', password: 'gone-pass-1', email: 'gone@example.com' });
  assert.equal((await c.post('/auth/delete', { password: 'gone-pass-1', confirm: 'nope' })).body.error, 'confirm');
  assert.equal((await c.post('/auth/delete', { password: 'wrong-pass', confirm: 'gone' })).status, 401);
  assert.equal((await c.post('/auth/delete', { password: 'gone-pass-1', confirm: 'gone' })).body.ok, true);
  assert.equal((await client().post('/auth/signin', { handle: 'gone', password: 'gone-pass-1' })).status, 401);
  const again = await client().post('/auth/register', { handle: 'gone', name: 'New', password: 'new-pass-12', email: 'gone@example.com' });
  assert.equal(again.status, 200);
  assert.equal((await client().post('/auth/delete', {})).body.ok, true, 'a guest can drop its own data');
});

test('sessions expire after the idle window', async () => {
  const idle = createPhiora({ env: { PHI_SESSION_IDLE_DAYS: String(0.6 / 86400), PHI_QUIET: '1', PHI_STORE: 'json' }, dataDir: join(ph.root, 'idle'), appsDir: join(ph.root, 'apps'), shopDataDir: join(ph.root, 'shop') });
  await new Promise((ok) => idle.server.listen(0, ok));
  const at = () => 'http://localhost:' + idle.server.address().port;
  try {
    const c = client(undefined, at); await c.post('/auth/register', { handle: 'idler', name: 'Idle', password: 'idle-pass-1' });
    assert.equal((await c.get('/me')).body.handle, 'idler');
    await new Promise((ok) => setTimeout(ok, 800));
    assert.equal((await c.get('/me')).body.guest, true);
  } finally { await new Promise((ok) => idle.server.close(ok)); }
});
