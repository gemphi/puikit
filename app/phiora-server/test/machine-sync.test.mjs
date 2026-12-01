import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';

// The user, 2026-11-29: "don't auto download: we see what we want and download only that", and "if we want to auto
// sync we will decide, you can't decide for us". A connected machine lists everything in its folders (Downloads too) and
// sends nothing until an admin ticks a file, or turns a folder's auto sync on (off until they do); never past the
// server's reserve of free disk; and signing in again on the same machine keeps that machine, so the admins see it once.
test('nothing is pulled unless asked: a tick, or a folder whose auto sync an admin turned on; one machine however often it joins', async () => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-machine-sync-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  const env = { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_MACHINE_DIR: join(root, 'work'), PHI_MACHINE_MAX_MB: '1000000000000' };
  const phiora = createPhiora({ env, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : undefined }; }; };
  const machine = (key) => async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { 'x-machine-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : undefined }; };
  try {
    const noor = client(); await noor('GET', '/me'); await noor('POST', '/auth/demo', { userId: 'u_noor' });
    const kai = client(); await kai('GET', '/me'); await kai('POST', '/auth/demo', { userId: 'u_kai' });
    // Kai signs in on Phiogy with no invitation: the machine waits for an admin, who connects it.
    const first = await kai('POST', '/machine/consent', { consent: true, confirmed: true, host: 'KAI-PC', text: 'I agree.' });
    assert.equal(first.status, 200); assert.equal(first.body.recording, false);
    assert.deepEqual(first.body.folders.map((f) => [f.path, f.auto]), [['Documents', false], ['Downloads', false], ['Videos', false]], 'Downloads listed; nothing syncs by itself');
    assert.equal((await noor('POST', `/machine/${first.body.id}/recording`, { on: true })).status, 200);
    const id = first.body.id; const m = machine(first.body.key);
    const files = [{ path: 'Documents/a.txt', size: 3, mtime: 1 }, { path: 'Documents/b.txt', size: 4, mtime: 1 }, { path: 'Videos/cut.mp4', size: 5, mtime: 1 }, { path: 'Downloads/huge.iso', size: 1e15, mtime: 1 }, { path: 'Downloads/setup.exe', size: 7, mtime: 1 }];
    // Everything is listed, nothing is asked for: the admins see every file and pull none until they choose.
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, []);
    const listing = (await noor('GET', `/machine/${id}/listing`)).body.files;
    assert.deepEqual(listing.map((f) => f.path).sort(), files.map((f) => f.path).sort(), 'every file is listed, Downloads too');
    assert.ok(listing.every((f) => !f.picked && !f.auto && !f.synced));
    // A file the machine was told to send before (another rule, or since unticked) is refused.
    assert.equal((await m('PUT', '/machine/file?path=Videos%2Fcut.mp4&mtime=1', 'hello')).status, 409);
    // Pull asks for just that file, once: when it has come it is asked for no more.
    assert.deepEqual((await noor('POST', `/machine/${id}/pull`, { paths: ['Downloads/setup.exe'] })).body.pick, ['Downloads/setup.exe']);
    // The beat names it outright, so the machine sends it at once rather than when a scan passes it.
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.pull, ['Downloads/setup.exe']);
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, ['Downloads/setup.exe']);
    assert.equal((await m('PUT', '/machine/file?path=Downloads%2Fsetup.exe&mtime=1', 'abcde')).status, 200);
    assert.deepEqual((await noor('GET', `/machine/${id}`)).body.pick, []);
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.pull, [], 'once it has come the beat names it no more');
    // Auto sync turned on for Documents by an admin: every changed file in it comes by itself, and nothing else.
    const set = await noor('POST', `/machine/${id}/folders`, { folders: [{ path: 'Documents', auto: true }, { path: 'Downloads' }, { path: 'Videos' }] });
    assert.deepEqual(set.body.folders.map((f) => [f.path, f.auto]), [['Documents', true], ['Downloads', false], ['Videos', false]]);
    assert.equal((await m('POST', '/machine/beat', {})).body.sync, true, 'the machine syncs at once when the folders change');
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, ['Documents/a.txt', 'Documents/b.txt']);
    const docs = (await noor('GET', `/machine/${id}/browse?under=Documents`)).body.files;
    assert.deepEqual(docs.map((f) => [f.picked, f.auto]), [[true, true], [true, true]], 'the page sees them as syncing by themselves');
    // Auto sync off again: they are no longer asked for.
    await noor('POST', `/machine/${id}/folders`, { folders: [{ path: 'Documents' }, { path: 'Downloads' }, { path: 'Videos' }] });
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, []);
    // Ticked, but larger than the room past the server's reserve: it waits.
    await noor('POST', `/machine/${id}/pull`, { paths: ['Downloads/huge.iso'] });
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, []);
    // The page asks for the list with the slash (no redirect on the web server), and gets the same list.
    assert.deepEqual((await noor('GET', '/machine/')).body, (await noor('GET', '/machine')).body);
    // Signed out and in again on the same machine: the same machine, still connected and syncing, under a new key.
    const again = await kai('POST', '/machine/consent', { consent: true, confirmed: true, host: 'KAI-PC', text: 'I agree.' });
    assert.deepEqual([again.body.id, again.body.recording], [first.body.id, true]); assert.notEqual(again.body.key, first.body.key);
    assert.equal((await m('POST', '/machine/index', { files })).status, 401, 'the old key is gone');
    // Invited afresh on that machine: the invitation's machine is the one, and the older record of it is taken off.
    const invite = await noor('POST', '/machine/enroll', { name: 'Kai desk', person: 'kai.m' });
    const invited = await kai('POST', '/machine/consent', { consent: true, confirmed: true, host: 'KAI-PC', text: 'I agree.' });
    assert.equal(invited.body.id, invite.body.id);
    const active = (await noor('GET', '/machine/')).body.machines.filter((x) => x.state === 'active' && x.host === 'KAI-PC');
    assert.deepEqual(active.map((x) => x.id), [invite.body.id], 'the admins see the machine once');
  } finally {
    phiora.server.close();
  }
});
