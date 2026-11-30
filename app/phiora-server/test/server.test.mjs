import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { ORIGIN, startPhiora } from './start.mjs';

let ph;
before(async () => { ph = await startPhiora(); });
after(() => ph.close());
const client = (...a) => ph.client(...a);
const member = () => ph.member();

test('health reports catalog and model', async () => {
  const r = await client().get('/health');
  assert.equal(r.status, 200); assert.equal(r.body.looks, 3); assert.equal(r.body.model.configured, true);
  assert.equal(r.body.store, 'sqlite'); assert.equal(r.body.mail, 'outbox');
});

test('serves app content to people who have signed in', async () => {
  assert.equal((await client().get('/apps/demo')).status, 401);
  const c = await member();
  assert.equal((await c.get('/apps/demo')).body.app, 'demo');
  assert.equal((await c.get('/apps/nope')).status, 404);
});

test('CORS: allowed origin echoed with credentials; others refused for writes', async () => {
  const c = client();
  const ok = await c.get('/me');
  assert.equal(ok.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal(ok.headers.get('access-control-allow-credentials'), 'true');
  const bad = await c.post('/wallet/spend', { coin: 'usd', amt: 1 }, 'https://evil.example');
  assert.equal(bad.status, 403);
});

test('each visitor gets their own guest session and state', async () => {
  const a = client(), b = client();
  assert.equal((await a.put('/state/follow', { c_opal: 1 })).status, 204);
  assert.deepEqual((await a.get('/state/follow')).body, { c_opal: 1 });
  assert.equal((await b.get('/state/follow')).status, 404);
  const me = await a.get('/me'); assert.equal(me.body.guest, true);
});

test('wallet, history and owned are server-owned', async () => {
  const c = client();
  assert.equal((await c.get('/state/wallet')).body.usd, 2500);
  const r = await c.put('/state/wallet', { usd: 1e9, egg: 0, sum: 0, eth: 0 });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'server_owned');
  assert.equal((await c.get('/state/wallet')).body.usd, 2500);
});

test('swap uses the shared rates and fee', async () => {
  const c = client();
  const r = await c.post('/wallet/swap', { amt: 400, from: 'egg', to: 'usd' });
  assert.equal(r.status, 200);
  assert.equal(r.body.got, 99.7); // 400 × 0.25 × (1 − 0.003)
  assert.equal(r.body.wallet.egg, 11600); assert.equal(r.body.wallet.usd, 2599.7);
  assert.equal(r.body.history.length, 2);
  assert.equal((await c.post('/wallet/swap', { amt: 1e9, from: 'egg', to: 'usd' })).body.error, 'insufficient');
  assert.equal((await c.post('/wallet/swap', { amt: 1, from: 'egg', to: 'egg' })).body.error, 'bad_pair');
});

test('spend refuses overdrafts and junk', async () => {
  const c = client();
  assert.equal((await c.post('/wallet/spend', { coin: 'usd', amt: 3000 })).status, 409);
  assert.equal((await c.post('/wallet/spend', { coin: 'usd', amt: -5 })).body.error, 'bad_amount');
  assert.equal((await c.post('/wallet/spend', { coin: 'gold', amt: 1 })).body.error, 'bad_coin');
  assert.equal((await c.post('/wallet/spend', { coin: 'usd', amt: 500, what: 'Ticket' })).body.wallet.usd, 2000);
});

test('earn is capped (demo faucet)', async () => {
  const c = client();
  assert.equal((await c.post('/wallet/earn', { coin: 'usd', amt: 40000 })).status, 200);
  assert.equal((await c.post('/wallet/earn', { coin: 'usd', amt: 20000 })).body.error, 'earn_cap');
});

test('shop buy prices from data, not the client, and records ownership', async () => {
  const c = client();
  await c.put('/state/cartOffers', { cart: ['lk1', 'lk2'], offers: [] });
  const r = await c.post('/shop/buy', { lookIds: ['lk1', 'lk2'], usd: 1 });
  assert.equal(r.status, 200); assert.equal(r.body.total, 1600);
  assert.equal(r.body.wallet.usd, 900);
  assert.ok(r.body.owned.lk1 && r.body.owned.lk2);
  assert.deepEqual(r.body.cartOffers.cart, []);
  assert.equal((await c.post('/shop/buy', { lookIds: ['lk1'] })).body.error, 'already_owned');
  assert.equal((await c.post('/shop/buy', { lookIds: ['lk3'] })).body.error, 'insufficient');
  assert.equal((await c.post('/shop/buy', { lookIds: ['nope'] })).body.error, 'unknown_look');
});

test('offers: below floor pends, at floor pays', async () => {
  const c = client();
  const low = await c.post('/shop/offer', { lookId: 'lk2', usd: 100 });
  assert.equal(low.body.status, 'pending'); assert.equal(low.body.wallet.usd, 2500);
  const hit = await c.post('/shop/offer', { lookId: 'lk2', usd: 500 });
  assert.equal(hit.body.status, 'accepted'); assert.equal(hit.body.wallet.usd, 2000); assert.ok(hit.body.owned.lk2);
  assert.equal(hit.body.cartOffers.offers.filter((o) => o.status === 'pending').length, 0);
});

test('sell an owned look at floor', async () => {
  const c = client();
  assert.equal((await c.post('/shop/sell', { lookId: 'lk2' })).body.error, 'not_owned');
  await c.post('/shop/buy', { lookIds: ['lk2'] });
  const r = await c.post('/shop/sell', { lookId: 'lk2' });
  assert.equal(r.body.usd, 500); assert.equal(r.body.wallet.usd, 2400); assert.equal(r.body.owned.lk2, undefined);
});

test('state persists across restarts (disk)', async () => {
  const c = client();
  await c.put('/state/votes', { p1: 'for' });
  ph.phiora.store.user; // same process; reload a fresh store from disk
  const { createStore } = await import('../src/store.mjs');
  const fresh = createStore(join(ph.root, 'data'));
  const me = await c.get('/me');
  assert.deepEqual(fresh.user(me.body.id).docs.votes, { p1: 'for' });
});

test('demo sign-in switches the session to a seeded user', async () => {
  const c = client();
  assert.equal((await c.post('/auth/login', { userId: 'nobody' })).status, 404);
  const r = await c.post('/auth/login', { userId: 'u_noor' });
  assert.equal(r.body.name, 'Noor Hale');
  assert.equal((await c.get('/me')).body.id, 'u_noor');
});

test('delegation: the signed-in user is vouched for to Phient, and checked', async () => {
  const c = client();
  await c.post('/auth/login', { userId: 'u_noor' });
  assert.equal((await c.post('/auth/delegation', { audience: 'elsewhere' })).status, 400);
  const d = await c.post('/auth/delegation', { audience: 'phient' });
  assert.equal(d.status, 200);
  assert.equal(d.body.claims.sub, 'u_noor'); assert.equal(d.body.claims.aud, 'phient'); assert.equal(d.body.claims.name, 'Noor Hale');
  assert.ok(d.body.expiresAt > Date.now());
  assert.equal(d.body.token.split('.').length, 3);
  // A service checks it without any cookie, and a tampered token fails.
  const svc = client();
  const ok = await svc.post('/auth/delegation/verify', { token: d.body.token, audience: 'phient' }, '');
  assert.equal(ok.status, 200); assert.equal(ok.body.claims.handle, 'noor.hale');
  assert.equal((await svc.post('/auth/delegation/verify', { token: d.body.token, audience: 'phione' }, '')).body.error, 'audience');
  const [h, , sig] = d.body.token.split('.');
  const forged = h + '.' + Buffer.from(JSON.stringify({ ...d.body.claims, sub: 'u_admin' })).toString('base64url') + '.' + sig;
  assert.equal((await svc.post('/auth/delegation/verify', { token: forged }, '')).body.error, 'signature');
});

test('chat goes to the model with persona and trimmed history', async () => {
  const c = client(); ph.modelCalls.length = 0;
  const r = await c.post('/chat', { app: 'phiegg', persona: 'ag_ponte', messages: [{ role: 'assistant', text: 'Hi' }, { role: 'user', text: 'What to wear?' }] });
  assert.equal(r.status, 200); assert.equal(r.body.text, 'Wear the sash.');
  assert.equal(ph.modelCalls[0].url, 'http://model.test/v1/chat/completions');
  assert.match(ph.modelCalls[0].body.messages[0].content, /ag_ponte/);
  assert.equal(ph.modelCalls[0].body.messages.at(-1).content, 'What to wear?');
});

test('rejects bad names, bad JSON and oversized bodies', async () => {
  const c = client();
  assert.equal((await c.get('/state/..%2Fetc')).status, 400);
  const bad = await fetch(ph.base + '/state/x', { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{nope' });
  assert.equal(bad.status, 400);
  const big = await fetch(ph.base + '/state/x', { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify('x'.repeat(300 * 1024)) });
  assert.equal(big.status, 413);
});

test('singular names are the API, plural spellings still answer', async () => {
  const { singular } = await import('../src/server.mjs');
  assert.equal(singular('/apps/demo'), '/app/demo');
  assert.equal(singular('/items/themes'), '/item/theme');
  assert.equal(singular('/items/lk1/theme'), '/item/lk1/theme');
  assert.equal(singular('/auth/sessions/revoke'), '/auth/session/revoke');
  assert.equal(singular('/auth/demo-users'), '/auth/demo-user');
  assert.equal(singular('/app/demo'), '/app/demo');
  const c = await member();
  assert.equal((await c.get('/app/demo')).body.app, 'demo');
  assert.equal((await c.get('/apps/demo')).body.app, 'demo');
  assert.equal((await c.get('/item/theme')).status, 200);
});
