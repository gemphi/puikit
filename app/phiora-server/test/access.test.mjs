import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { drawFrom } from '../src/lottery.mjs';

const ORIGIN = 'http://localhost:3101';

/** A stand-in Phione's mail door: it keeps every letter Phiora hands it. */
async function fakeMail() {
  const heard = [];
  const server = createServer((req, res) => {
    let text = ''; req.on('data', (c) => { text += c; });
    req.on('end', () => { heard.push(JSON.parse(text)); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); });
  });
  await new Promise((ok) => server.listen(0, ok));
  return { server, heard, at: 'http://127.0.0.1:' + server.address().port + '/mail' };
}

/** A Phiora with Noor as its administrator, a download on disk, and every letter kept by a stand-in Phione. */
async function start() {
  const mail = await fakeMail();
  const root = mkdtempSync(join(tmpdir(), 'phiora-access-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  mkdirSync(join(root, 'downloads')); writeFileSync(join(root, 'downloads', 'phiogy-windows.zip'), 'ZIPBYTES');
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_DOWNLOAD_DIR: join(root, 'downloads'), PHI_MACHINE_DIR: join(root, 'work'), PHI_MAIL_WEBHOOK: mail.at }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const bytes = Buffer.from(await r.arrayBuffer()); let json; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* a file */ }
    return { status: r.status, body: json, bytes, headers: r.headers }; }; };
  /** A new account: a guest that registers. */
  const join_ = async (handle, email) => { const c = client(); await c('GET', '/me'); const r = await c('POST', '/auth/register', { handle, name: handle, password: 'a long enough password 42', ...(email ? { email } : {}) }); assert.equal(r.status, 200, JSON.stringify(r.body)); return c; };
  const admin = client(); await admin('GET', '/me'); await admin('POST', '/auth/demo', { userId: 'u_noor' });
  const close = () => Promise.all([new Promise((ok) => phiora.server.close(ok)), new Promise((ok) => mail.server.close(ok))]);
  return { phiora, client, join: join_, admin, mail, close };
}

const keyOf = (link) => link.split('/review/')[1];

test('signing up is asking: the person is told, the house is mailed a page to approve or reject, and nobody is in by signing in', async () => {
  const { join, mail, client, close } = await start();
  try {
    const ana = await join('ana.ask', 'ana@example.com');
    const stand = (await ana('GET', '/access')).body;
    assert.deepEqual([stand.state, stand.via, stand.code, stand.review], ['asked', 'signup', undefined, undefined], 'asking; no code or key shown');
    assert.equal((await ana('GET', '/download/phiogy-windows.zip')).status, 403);
    const told = mail.heard.find((m) => m.look === 'asked'); const house = mail.heard.find((m) => m.look === 'review');
    assert.equal(told.to, 'ana@example.com'); assert.match(told.text, /unprecedented/);
    assert.equal(house.to, 'hello@phiogy.com'); assert.match(house.values.link, /^https:\/\/one\.phiogy\.com\/#\/review\/[\w-]{20,}$/);
    const page = await client()('GET', '/access/review/' + keyOf(house.values.link));
    assert.deepEqual([page.status, page.body.email, page.body.state], [200, 'ana@example.com', 'asked'], 'the link is the key: no sign-in needed');
    assert.equal((await client()('GET', '/access/review/not-a-key')).status, 404);
  } finally { await close(); }
});

test('approving mails a code that lets them in once; a wrong code does not; rejecting tells nobody', async () => {
  const { join, mail, client, close } = await start();
  try {
    const ana = await join('ana.yes', 'ana@example.com'); await ana('GET', '/access');
    const bo = await join('bo.no', 'bo@example.com'); await bo('GET', '/access');
    const key = (who) => keyOf(mail.heard.find((m) => m.look === 'review' && m.values.email === who).values.link);
    const anon = client();
    assert.equal((await anon('POST', '/access/review', { token: key('ana@example.com'), decision: 'approve' })).body.state, 'invited');
    const invited = mail.heard.find((m) => m.look === 'invited' && m.to === 'ana@example.com');
    assert.match(invited.values.code, /^\d{8}$/); assert.equal(invited.values.days, '4');
    assert.equal((await ana('GET', '/access')).body.code, undefined, 'the code is only in the letter');
    assert.equal((await ana('POST', '/access/redeem', { code: '00000000' })).status, 400);
    assert.equal((await ana('POST', '/access/redeem', { code: invited.values.code.replace(/(\d{4})/, '$1 ') })).body.state, 'in', 'spaces allowed');
    assert.equal((await ana('GET', '/download/phiogy-windows.zip')).status, 200);
    assert.equal((await anon('POST', '/access/review', { token: key('ana@example.com'), decision: 'reject' })).status, 404, 'a review link works once');
    const before = mail.heard.length;
    assert.equal((await anon('POST', '/access/review', { token: key('bo@example.com'), decision: 'reject' })).body.state, 'refused');
    assert.equal(mail.heard.length, before, 'rejecting sends no letter');
    assert.equal((await bo('GET', '/access')).body.state, 'refused');
  } finally { await close(); }
});

test('the lottery invites its count of the people asking, never anyone refused or in; an administrator draws now', async () => {
  const people = [{ id: 'a', state: 'asked' }, { id: 'b', state: 'asked' }, { id: 'c', state: 'refused' }, { id: 'd', state: 'in' }, { id: 'e', state: 'asked' }];
  assert.deepEqual(drawFrom(people, 2, () => 0).map((p) => p.id).sort(), ['b', 'e'], 'a fair shuffle, then the count');
  assert.equal(drawFrom(people, 99).length, 3);
  const { join, admin, mail, close } = await start();
  try {
    for (const h of ['one.a', 'two.b', 'three.c']) { const c = await join(h, h + '@example.com'); await c('GET', '/access'); }
    const drawn = await admin('POST', '/access/draw');
    assert.deepEqual([drawn.status, drawn.body.drawn], [200, 3]);
    assert.equal(mail.heard.filter((m) => m.look === 'invited').length, 3);
    const seen = (await admin('GET', '/access/people')).body;
    assert.ok(seen.lottery.next > Date.now() && seen.lottery.count > 0);
    assert.ok(seen.people.every((p) => p.code === undefined && p.review === undefined), 'codes and keys never leave');
  } finally { await close(); }
});

test('every app on invitation, and a members\' app, is only for people who are in; signed in is not enough', async () => {
  const { phiora, client, join: register, admin, close } = await start();
  const app = (key, more) => { const at = join_dir(phiora, key); writeFileSync(join(at, key + '.json'), JSON.stringify({ app: key, ...more, nav: [{ id: 'home', label: 'Home', icon: 'home' }], views: { home: { title: 'Home', blocks: [] } } })); };
  try {
    app('club', { members: true }); app('open', {}); app('phipad', {});
    const look = async (c, key) => [(await c('GET', '/app/' + key)).status, (await c('GET', '/access/in/' + key)).status];
    const guest = client(); await guest('GET', '/me');
    assert.deepEqual(await look(guest, 'phipad'), [401, 401], 'a stranger is asked to sign in');
    assert.deepEqual(await look(client(), 'phipad'), [401, 401], 'with no cookie at all');
    assert.deepEqual(await look(guest, 'open'), [200, 204], 'any other app is anyone\'s');
    const ana = await register('ana.club');
    assert.deepEqual(await look(ana, 'phipad'), [403, 403], 'signed in but not let in: refused');
    assert.deepEqual(await look(ana, 'club'), [403, 403]);
    assert.equal((await ana('GET', '/tree/rows?kind=person')).status, 401, 'nor the records about people');
    const id = (await ana('GET', '/me')).body.id;
    await admin('POST', '/access/decide', { id, state: 'in' });
    assert.equal((await ana('GET', '/access')).body.state, 'invited', 'an administrator letting in sends a code');
    assert.deepEqual(await look(admin, 'club'), [200, 204], 'an administrator is in');
  } finally { await close(); }
});

/** The folder an app's own file is read from, under the apps folder Phiora was given. */
function join_dir(phiora, key) {
  const at = join(phiora.appsDir, key, 'public', 'data'); mkdirSync(at, { recursive: true }); return at;
}
