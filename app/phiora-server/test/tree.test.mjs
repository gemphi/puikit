import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { enrichSources, md5, normalizeSources, rowsOf, seedItems, slugify } from '../src/tree.mjs';
import { STORES, placeFor } from './pg.mjs';
import { createGate } from '../src/gate.mjs';

const ORIGIN = 'http://localhost:3101';
let root, base, phiora, items;
before(async () => {
  root = mkdtempSync(join(tmpdir(), 'phiora-tree-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'ls.json'), JSON.stringify({ looks: [{ id: 'lk1', name: 'Indigo Tier', usd: 1000, floor: 900, specs: { provenance: { designerId: 'u_noor' } } }] }));
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }] }));
  items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [
    { kind: 'person', file: 'core', list: 'users' }, { kind: 'world', file: 'core', list: 'worlds' },
    { kind: 'city', file: 'core', list: 'worlds', each: 'cities', parent: 'worldId' }, { kind: 'store', file: 'ls', one: 'store' }, { kind: 'look', file: 'ls', list: 'looks' },
  ] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }], worlds: [{ id: 'w1', name: 'Opalia', cities: [{ id: 'c1', name: 'Pearl Quay' }] }] }));
  writeFileSync(join(items, 'ls.json'), JSON.stringify({ store: { id: 's_ls', name: 'LS' }, looks: [{ id: 'lk1', name: 'Indigo Tier', storeId: 's_ls' }] }));
  phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_DESIGNERS: '' }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); base = 'http://localhost:' + phiora.server.address().port;
});
after(() => { phiora.server.close(); rmSync(root, { recursive: true, force: true }); });

const call = async (method, path, body, cookie = '') => {
  const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], body: text ? JSON.parse(text) : undefined };
};
/** A session signed in as Noor (a demo member). */
const signedIn = async () => { const ck = (await call('GET', '/me')).cookie; await call('POST', '/auth/demo', { userId: 'u_noor' }, ck); return ck; };

test('rows come from the manifest: lists, nested lists with their parent, single objects, omitted fields', () => {
  const files = { core: { worlds: [{ id: 'w1', cities: [{ id: 'c1' }, { id: 'c2' }] }] }, ls: { store: { id: 's' } } };
  assert.deepEqual(rowsOf({ file: 'core', list: 'worlds', each: 'cities', parent: 'worldId' }, files), [{ id: 'c1', worldId: 'w1' }, { id: 'c2', worldId: 'w1' }]);
  assert.deepEqual(rowsOf({ file: 'ls', one: 'store' }, files), [{ id: 's' }]);
  assert.deepEqual(rowsOf({ file: 'missing', list: 'x' }, files), []);
  assert.deepEqual(rowsOf({ file: 'core', list: 'worlds', omit: ['cities'] }, files), [{ id: 'w1' }]);
});

test('normalize: md5 ids, slugs from the full name, every reference follows (deeply)', () => {
  const { sources, idmap } = normalizeSources([
    { kind: 'person', rows: [{ id: 'u1', name: 'Noor Hale' }] },
    { kind: 'club', rows: [{ id: 'c1', name: 'Maison Opal!', founderId: 'u1', members: [{ userId: 'u1', role: 'Founder' }], tags: ['u1'] }] },
  ]);
  assert.equal(idmap.u1, md5('person:u1'));
  const club = sources[1].rows[0];
  assert.equal(club.id, md5('club:c1'));
  assert.equal(club.slug, 'maison_opal');
  assert.equal(club.founderId, idmap.u1);
  assert.equal(club.members[0].userId, idmap.u1);          // nested ref follows
  assert.deepEqual(club.tags, ['u1']);                     // not a ref field: untouched
  assert.equal(slugify('Côte d’Azur 7'), 'cote_d_azur_7');
  assert.equal(sources[0].rows[0].slug, 'noor_hale');
});

test('GET /tree serves every kind from the one database, md5 ids and slugs, filters by kind, live themes follow the map', async () => {
  const ck = await signedIn();
  const t = (await call('GET', '/tree', undefined, ck)).body;
  assert.ok(t.loadedAt);
  assert.deepEqual(t.sources.map((s) => [s.kind, s.rows.length]), [['person', 1], ['world', 1], ['city', 1], ['store', 1], ['look', 1], ['theme', 0]]);
  assert.deepEqual(t.live, ['theme']);
  const city = t.sources.find((s) => s.kind === 'city').rows[0];
  assert.equal(city.id, md5('city:c1')); assert.equal(city.slug, 'pearl_quay'); assert.equal(city.worldId, md5('world:w1'));
  assert.deepEqual((await call('GET', '/tree?kind=look,theme', undefined, ck)).body.sources.map((s) => s.kind), ['look', 'theme']);
  const info = (await call('GET', '/tree/info', undefined, ck)).body;
  assert.equal(info.items, 5);

  // the designer (signed in under her md5 id) sets a theme: it shows in the tree, linked through the map
  assert.equal((await call('GET', '/me', undefined, ck)).body.id, md5('person:u_noor'));
  assert.equal((await call('PUT', '/item/lk1/theme', { kinds: ['Couture'], mood: 'Night out' }, ck)).status, 200);
  const th = (await call('GET', '/tree?kind=theme', undefined, ck)).body.sources[0];
  assert.equal(th.live, true);
  assert.deepEqual(th.rows.map((r) => [r.id, r.slug, r.lookId, r.byId]), [['theme:' + md5('look:lk1'), 'indigo_tier_theme', md5('look:lk1'), md5('person:u_noor')]]);
});

test('a visitor who has not signed in gets every kind but those about people (the kit\'s gate.json `kind`), whatever app asks', async () => {
  const gate = createGate(join(import.meta.dirname, '..', '..', 'phi-kit', 'src', 'gate.json'));
  const NOOR = md5('person:u_noor');
  for (const cookie of ['', (await call('GET', '/me')).cookie]) {   // nobody, and a guest account: both visitors
    const all = (await call('GET', '/tree', undefined, cookie)).body.sources.map((s) => s.kind);
    assert.ok(all.includes('look') && !all.some((k) => gate.shut(k)), 'every kind but those about people');
    assert.deepEqual(await Promise.all(['/tree?kind=person', '/tree?kind=person,look', '/tree/rows?kind=person', '/tree/rows?kind=look', '/tree/change', '/tree/change?kind=look', '/tree/item/person/' + NOOR]
      .map(async (p) => (await call('GET', p, undefined, cookie)).status)), [401, 200, 401, 200, 401, 200, 401]);
    assert.deepEqual((await call('GET', '/tree?kind=person,look', undefined, cookie)).body.sources.map((s) => s.kind), ['look'], 'a kind about people is left out of a mixed ask');
    const info = (await call('GET', '/tree/info', undefined, cookie)).body;
    assert.ok(info.kinds.length && !info.kinds.some((k) => gate.shut(k.kind)), 'not even how many');
    assert.equal((await call('GET', '/tree/rows?kind=person', undefined, cookie)).body.error, 'sign_in');
  }
  // signed in, the same asks answer
  const ck = await signedIn();
  assert.deepEqual(await Promise.all(['/tree?kind=person', '/tree/rows?kind=person', '/tree/change', '/tree/item/person/' + NOOR]
    .map(async (p) => (await call('GET', p, undefined, ck)).status)), [200, 200, 200, 200]);
  assert.equal((await call('GET', '/tree/rows?kind=person', undefined, ck)).body.rows[0].name, 'Noor Hale');
});

test('GET /tree narrows by field (where=field:value, all of them) and by limit, so a client asks for the rows it shows, not every one', async () => {
  const ck = await signedIn();
  for (const [room, text] of [['a/lobby', 'one'], ['a/lobby', 'two'], ['a/lobby', 'three'], ['a/stage', 'four']]) {
    assert.equal((await call('POST', '/tree/item', { kind: 'note', fields: { room, text, ref: 'm' + text } }, ck)).status, 201);
  }
  const rows = async (query) => (await call('GET', '/tree?kind=note' + query, undefined, ck)).body.sources.find((s) => s.kind === 'note')?.rows ?? [];
  assert.equal((await rows('')).length, 4);
  assert.deepEqual((await rows('&where=room:a/lobby')).map((r) => r.text), ['one', 'two', 'three']);
  assert.deepEqual((await rows('&where=room:a/stage')).map((r) => r.text), ['four']);
  assert.deepEqual((await rows('&where=room:a/lobby&where=text:two')).map((r) => r.text), ['two']);
  assert.deepEqual((await rows('&where=room:a/lobby&limit=2')).map((r) => r.text), ['two', 'three']);
  assert.deepEqual(await rows('&where=room:nowhere'), []);
  // a where with no value, and one that is no pair, are no filter at all (a room's messages are not here at all:
  // they are private, served by /room to its people, test/room.test.mjs)
  assert.equal((await rows('&where=room')).length, 4);
});
for (const kind of STORES) {
  test(`seeding the ${kind} store: once, again only when the files change, force always`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'phiora-seed-')); const place = await placeFor(kind);
    try {
      const data = join(dir, 'files'); mkdirSync(data);
      writeFileSync(join(data, 'tree.json'), JSON.stringify({ sources: [{ kind: 'user', file: 'core', list: 'users' }, { kind: 'user', file: 'more', list: 'users' }] }));
      writeFileSync(join(data, 'core.json'), JSON.stringify({ users: [{ id: 'u1', name: 'A' }, { name: 'no id' }] }));
      writeFileSync(join(data, 'more.json'), JSON.stringify({ users: [{ id: 'u2', name: 'B' }, { id: 'u1', name: 'again' }] }));
      const store = place.open();
      const first = await seedItems(store, data);
      assert.deepEqual([first.loaded, first.items, first.skipped], [true, 2, 2]);
      assert.equal((await seedItems(store, data)).loaded, false);
      writeFileSync(join(data, 'core.json'), JSON.stringify({ users: [{ id: 'u1', name: 'A2' }] }));
      assert.equal((await seedItems(store, data)).loaded, true);
      assert.equal((await store.getItem('user', md5('user:u1'))).doc.name, 'A2');
      assert.equal((await seedItems(store, data, { force: true })).loaded, true);
      assert.equal((await seedItems(store, data, { onlyMissing: true })).loaded, false);
      await store.close?.();
    } finally { rmSync(dir, { recursive: true, force: true }); await place.done(); }
  });
}

test('enrich: clubs break out of their pool, every PFT names its pool, as props only', () => {
  const sources = enrichSources([
    { kind: 'club', rows: [{ id: 'c1', name: 'Apes North' }] },
    { kind: 'egg', rows: [{ id: 'e1' }] }, { kind: 'sum', rows: [{ id: 'm1' }] }, { kind: 'profilePft', rows: [{ id: 'pp1' }] },
    { kind: 'pool', rows: [{ id: 'pl1', clubId: 'c1', eggIds: ['e1'], sumIds: ['m1'], profileIds: ['pp1'] }] },
  ]);
  const row = (k, i) => sources.find((s) => s.kind === k).rows[i];
  assert.equal(row('club', 0).poolId, 'pl1');
  assert.equal(row('egg', 0).poolId, 'pl1');
  assert.equal(row('sum', 0).poolId, 'pl1');
  assert.equal(row('profilePft', 0).poolId, 'pl1');
  // and after normalization the new props follow the id map like any other reference
  const { sources: out } = normalizeSources(sources);
  assert.equal(out.find((s) => s.kind === 'club').rows[0].poolId, md5('pool:pl1'));
});
