import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';

/** A Phiora with Noor as its administrator, a download on disk, and accounts made before `since` in already. */
async function start(since) {
  const root = mkdtempSync(join(tmpdir(), 'phiora-access-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  mkdirSync(join(root, 'downloads')); writeFileSync(join(root, 'downloads', 'phiogy-windows.zip'), 'ZIPBYTES');
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_ACCESS_SINCE: String(since), PHI_DOWNLOAD_DIR: join(root, 'downloads'), PHI_MACHINE_DIR: join(root, 'work') }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const bytes = Buffer.from(await r.arrayBuffer()); let json; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* a file */ }
    return { status: r.status, body: json, bytes, headers: r.headers }; }; };
  /** A new account, made now: a guest that registers. */
  const join_ = async (handle, email) => { const c = client(); await c('GET', '/me'); const r = await c('POST', '/auth/register', { handle, name: handle, password: 'a long enough password 42', ...(email ? { email } : {}) }); assert.equal(r.status, 200, JSON.stringify(r.body)); return c; };
  const admin = client(); await admin('GET', '/me'); await admin('POST', '/auth/demo', { userId: 'u_noor' });
  return { phiora, client, join: join_, admin };
}

test('Phiegg is joined by invitation or an approved request; only people who are in download', async () => {
  const { phiora, client, join, admin } = await start(1);
  try {
    const DL = '/download/phiogy-windows.zip';
    // a stranger: not signed in, nothing; a guest cannot ask
    const guest = client(); await guest('GET', '/me');
    assert.deepEqual([(await guest('GET', '/access')).body.state, (await guest('GET', DL)).status, (await guest('POST', '/access/request', {})).status], ['guest', 401, 401]);
    // a new account is not in: it asks, and still cannot download until an administrator lets it in
    const ana = await join('ana.new');
    assert.deepEqual([(await ana('GET', '/access')).body.state, (await ana('GET', DL)).status], ['none', 403]);
    assert.equal((await ana('POST', '/access/request', { note: 'I make looks for Bold Cities.' })).body.state, 'asked');
    assert.equal((await ana('GET', DL)).status, 403);
    assert.equal((await ana('GET', '/access/people')).status, 403, 'only an administrator reads the requests');
    const asked = (await admin('GET', '/access/people')).body.people.find((p) => p.handle === 'ana.new');
    assert.deepEqual([asked.state, asked.note], ['asked', 'I make looks for Bold Cities.']);
    assert.equal((await admin('POST', '/access/decide', { id: asked.id, state: 'in' })).body.state, 'in');
    const now = (await ana('GET', '/access')).body;
    assert.deepEqual([now.state, now.downloads.map((d) => d.name)], ['in', ['phiogy-windows.zip']]);
    const file = await ana('GET', DL);
    assert.deepEqual([file.status, file.bytes.toString(), file.headers.get('cache-control')], [200, 'ZIPBYTES', 'private, no-store']);
    assert.equal((await ana('GET', '/download/other.zip')).status, 404, 'only the named downloads');
    // refused: no download, and asking again changes nothing
    const cy = await join('cy.new'); await cy('POST', '/access/request', {});
    const cyId = (await admin('GET', '/access/people')).body.people.find((p) => p.handle === 'cy.new').id;
    await admin('POST', '/access/decide', { id: cyId, state: 'refused' });
    assert.deepEqual([(await cy('GET', DL)).status, (await cy('POST', '/access/request', {})).body.state], [403, 'refused']);
    // an invitation: by email before the account exists, in from its first read; by handle, in at once
    assert.equal((await admin('POST', '/access/invite', { who: 'Bo@Example.com' })).body.in, false);
    const bo = await join('bo.new', 'bo@example.com');
    assert.deepEqual([(await bo('GET', '/access')).body.state, (await bo('GET', DL)).status], ['in', 200]);
    const di = await join('di.new');
    assert.equal((await admin('POST', '/access/invite', { who: '@di.new' })).body.in, true);
    assert.equal((await di('GET', DL)).status, 200);
    assert.equal((await ana('POST', '/access/invite', { who: 'x' })).status, 403);
    // what happened is kept
    const log = (await admin('GET', '/access/people')).body.log.map((l) => l.what);
    for (const what of ['asked to join', 'let in', 'refused', 'invited', 'in by invitation', 'downloaded']) assert.ok(log.includes(what), what);
  } finally { await new Promise((ok) => phiora.server.close(ok)); }
});

test('every account made before the switch-over is in already, and an administrator always is', async () => {
  const { phiora, join, admin } = await start(Date.now() + 60 * 60 * 1000);
  try {
    const old = await join('old.friend');
    assert.deepEqual([(await old('GET', '/access')).body.state, (await old('GET', '/download/phiogy-windows.zip')).status], ['in', 200]);
    assert.equal((await admin('GET', '/access')).body.state, 'in');
  } finally { await new Promise((ok) => phiora.server.close(ok)); }
});

test('an app on invitation (the kit\'s gate.json `app`) gives itself and its files only to people who have signed in, a members\' app only to people who are in, any other app to anyone', async () => {
  const { phiora, client, join: register, admin } = await start(1);
  const app = (key, more) => { const at = join_dir(phiora, key); writeFileSync(join(at, key + '.json'), JSON.stringify({ app: key, ...more, nav: [{ id: 'home', label: 'Home', icon: 'home' }], views: { home: { title: 'Home', blocks: [] } } })); };
  try {
    app('club', { members: true }); app('open', {}); app('phipad', {});
    const look = async (c, key) => [(await c('GET', '/app/' + key)).status, (await c('GET', '/access/in/' + key)).status];
    const guest = client(); await guest('GET', '/me');
    assert.deepEqual(await look(guest, 'club'), [401, 401], 'a stranger is asked to sign in');
    assert.deepEqual(await look(guest, 'phipad'), [401, 401], 'to an app on invitation');
    assert.deepEqual(await look(client(), 'phipad'), [401, 401], 'with no cookie at all');
    assert.deepEqual(await look(guest, 'open'), [200, 204], 'any other app is anyone\'s');
    assert.deepEqual(await look(client(), 'open'), [200, 204], 'even with no cookie');
    const ana = await register('ana.club');
    assert.deepEqual(await look(ana, 'phipad'), [200, 204], 'an app on invitation, not for members, is anyone\'s who has signed in');
    assert.deepEqual(await look(ana, 'club'), [403, 403], 'an account not let in is refused');
    const id = (await ana('GET', '/me')).body.id;
    await admin('POST', '/access/decide', { id, state: 'in' });
    assert.deepEqual(await look(ana, 'club'), [200, 204], 'let in, the app and its files are theirs');
    const doc = await ana('GET', '/app/club');
    assert.deepEqual([doc.body.members, doc.headers.get('cache-control')], [true, 'private, no-cache']);
    assert.deepEqual(await look(admin, 'club'), [200, 204], 'an administrator is in');
  } finally { await new Promise((ok) => phiora.server.close(ok)); }
});

/** The folder an app's own file is read from, under the apps folder Phiora was given. */
function join_dir(phiora, key) {
  const at = join(phiora.appsDir, key, 'public', 'data'); mkdirSync(at, { recursive: true }); return at;
}