// A group room (group.mjs): made by one of its people with the others, read and written by them as a direct room is,
// refused to a stranger, listed latest first, renamed, left; its words and bounds are data/room.json `group`.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3118';
let root, base, phiora;
const put = (dir, file, v) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, file), JSON.stringify(v)); };

before(async () => {
  root = mkdtempSync(join(tmpdir(), 'phiora-group-'));
  const shop = join(root, 'shop'); const data = join(root, 'apps', 'club', 'public', 'data');
  put(shop, 'core.json', { users: [] });
  put(data, 'club.json', { app: 'club', people: 'data/people.json', nav: [{ id: 'direct', label: 'Direct', items: [] }] });
  put(data, 'people.json', { me: 'you', member: [{ id: 'you', name: 'You' }], room: {} });
  phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_SEED: '0', PHI_STORE: 'json' }, dataDir: join(root, 'data'), appsDir: join(root, 'apps'), shopDataDir: shop, itemsDir: join(root, 'none') });
  await new Promise((ok) => phiora.server.listen(0, ok));
  base = 'http://localhost:' + phiora.server.address().port;
  ana = await account('ana'); ben = await account('ben'); cai = await account('cai'); dee = await account('dee');
});
after(() => { phiora.server.close(); try { rmSync(root, { recursive: true, force: true }); } catch { /* the database file may still be open on Windows */ } });

/** A browser: keeps its session cookie, sends Origin. */
const client = () => {
  let cookie = '';
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const text = await r.text(); return { status: r.status, body: text ? JSON.parse(text) : undefined };
  };
  return { get: (p) => call('GET', p), post: (p, b) => call('POST', p, b ?? {}), patch: (p, b) => call('PATCH', p, b ?? {}), del: (p) => call('DELETE', p) };
};
/** An account, signed in. */
const account = async (handle) => {
  const c = client(); const r = await c.post('/auth/register', { handle, name: handle[0].toUpperCase() + handle.slice(1), password: 'correct-horse' });
  assert.equal(r.status, 200); c.id = r.body.id; return c;
};
let ana, ben, cai, dee, walk;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

test('a group is made with its people, with the id the window gives or one made here', async () => {
  const made = await ana.post('/group/club', { room: 'gr-tea', name: 'Tea at four', member: [ben.id, cai.id] });
  assert.equal(made.status, 201);
  assert.deepEqual(made.body, { room: 'gr-tea', name: 'Tea at four', member: [ben.id, cai.id, ana.id], at: made.body.at });
  // The maker is among the members whether named or not; the same id twice is refused.
  const own = await ben.post('/group/club', { name: 'Walk', member: [dee.id, ben.id] });
  assert.equal(own.status, 201); assert.ok(own.body.room.startsWith('gr-')); assert.deepEqual(own.body.member, [dee.id, ben.id]); walk = own.body.room;
  assert.equal((await dee.post('/group/club', { room: 'gr-tea', name: 'Mine now', member: [ana.id] })).status, 409);
  // A group needs a name, two people at least with accounts, and an id of the group kind.
  assert.equal((await ana.post('/group/club', { name: '', member: [ben.id] })).status, 400);
  assert.equal((await ana.post('/group/club', { name: 'Alone', member: [] })).status, 400);
  assert.equal((await ana.post('/group/club', { name: 'Ghosts', member: ['nobody'] })).status, 400);
  assert.equal((await ana.post('/group/club', { room: 'dm-x.y', name: 'Not a group', member: [ben.id] })).status, 400);
  assert.equal((await client().post('/group/club', { name: 'Guest', member: [ben.id] })).status, 401);
  assert.equal((await ana.post('/group/nowhere', { name: 'Lost', member: [ben.id] })).status, 404);
});

test('its people read and write it as a direct room; a stranger reads nothing and writes nothing', async () => {
  const sent = await ana.post('/room/club/gr-tea', { ref: 't1', text: 'Kettle is on, @everyone' });
  assert.equal(sent.status, 201);
  const read = (await ben.get('/room/club/gr-tea')).body;
  assert.equal(read.kind, 'group'); assert.equal(read.name, 'Tea at four');
  assert.deepEqual(read.member, [ben.id, cai.id, ana.id]); assert.deepEqual(read.can, ['see', 'write', 'call', 'pin']);
  assert.deepEqual(read.message.map((x) => x.text), ['Kettle is on, @everyone']);
  assert.deepEqual(read.people.map((p) => p.id).sort(), [ana.id, ben.id, cai.id].sort());
  await cai.post('/room/club/gr-tea/mark', { message: 't1', icon: 'heart', on: true });
  assert.deepEqual((await ana.get('/room/club/gr-tea')).body.mark.t1.mark.heart, { n: 1, mine: false });
  // `@everyone` in a group is news to its people, as in a host's room.
  assert.ok((await cai.get('/news/club')).body.item.some((x) => x.room === 'gr-tea' && x.all));
  const other = (await dee.get('/room/club/gr-tea')).body;
  assert.deepEqual(other.message, []); assert.deepEqual(other.can, []); assert.equal(other.name, undefined); assert.equal(other.member, undefined);
  assert.equal((await dee.post('/room/club/gr-tea', { ref: 'x', text: 'me too' })).status, 403);
  assert.equal((await dee.patch('/group/club/gr-tea', { name: 'Mine' })).status, 403);
  assert.equal((await dee.del('/group/club/gr-tea/me')).status, 403);
  assert.equal((await ana.patch('/group/club/gr-nobody-made', { name: 'Lost' })).status, 404);
});

test('each lists the groups they are in, the latest word first', async () => {
  const before = (await ben.get('/group/club')).body.group;
  assert.deepEqual(before.map((g) => g.name), ['Tea at four', 'Walk'], 'the one spoken in last comes first');
  await sleep(5); await dee.post('/room/club/' + walk, { ref: 'w1', text: 'Boots on' });
  const after = (await ben.get('/group/club')).body.group;
  assert.deepEqual(after.map((g) => g.name), ['Walk', 'Tea at four']);
  assert.deepEqual(after[0].member, [dee.id, ben.id]); assert.ok(after[0].at > before[0].at);
  assert.deepEqual((await dee.get('/group/club')).body.group.map((g) => g.name), ['Walk']);
  assert.equal((await client().get('/group/club')).status, 401);
});

test('a member renames the group or changes who is in it; everyone reads the change', async () => {
  const renamed = await ben.patch('/group/club/gr-tea', { name: 'Tea at five' });
  assert.equal(renamed.status, 200); assert.equal(renamed.body.name, 'Tea at five');
  const grown = await cai.patch('/group/club/gr-tea', { member: [ana.id, ben.id, dee.id] });
  assert.deepEqual(grown.body.member, [ana.id, ben.id, dee.id, cai.id], 'the one who changes it stays in it');
  const read = (await dee.get('/room/club/gr-tea')).body;
  assert.equal(read.name, 'Tea at five'); assert.ok(read.can.includes('write'));
  assert.equal((await ana.patch('/group/club/gr-tea', { name: 'x'.repeat(200) })).status, 400);
  assert.equal((await ana.patch('/group/club/gr-tea', { member: ['nobody'] })).status, 400);
});

test('one leaves and the group is the others\'; the last to leave takes it with them', async () => {
  const left = await dee.del('/group/club/gr-tea/me');
  assert.equal(left.status, 200); assert.deepEqual(left.body, { room: 'gr-tea', member: [ana.id, ben.id, cai.id] });
  assert.deepEqual((await dee.get('/room/club/gr-tea')).body.can, []);
  assert.deepEqual((await dee.get('/group/club')).body.group.map((g) => g.name), ['Walk']);
  await ana.del('/group/club/gr-tea/me'); await ben.del('/group/club/gr-tea/me');
  assert.deepEqual((await cai.del('/group/club/gr-tea/me')).body.member, []);
  assert.equal((await cai.patch('/group/club/gr-tea', { name: 'Gone' })).status, 404);
  assert.deepEqual((await cai.get('/group/club')).body.group, []);
  // Nothing of it reaches a visitor: no /tree read serves a group.
  assert.equal((await client().get('/tree/rows?kind=group')).status, 404);
  assert.deepEqual((await client().get('/tree?kind=group')).body.sources, []);
});
