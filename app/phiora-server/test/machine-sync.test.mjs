import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';

// The user, 2026-11-28: "we need this to work so I can always sync my files". With PHI_MACHINE_PICK=0 a connected
// machine syncs everything that changed in its folders, never past the server's reserve of free disk; and signing in
// again on the same machine keeps that machine, so the admins see it once.
test('sync everything: no ticking with picking off, the reserve kept, one machine however often it joins', async () => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-machine-sync-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  const env = { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_MACHINE_DIR: join(root, 'work'), PHI_MACHINE_PICK: '0', PHI_MACHINE_MAX_MB: '1000000000000' };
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
    assert.equal((await noor('POST', `/machine/${first.body.id}/recording`, { on: true })).status, 200);
    // Everything that changed is asked for, no ticking; a file larger than the server's room past its reserve waits.
    const m = machine(first.body.key);
    const files = [{ path: 'Documents/a.txt', size: 3, mtime: 1 }, { path: 'Videos/cut.mp4', size: 5, mtime: 1 }, { path: 'Downloads/huge.iso', size: 1e15, mtime: 1 }];
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, ['Documents/a.txt', 'Videos/cut.mp4']);
    // Nothing to tick: the page is told so (no tick boxes), and every file counts as going to sync.
    assert.equal((await noor('GET', '/machine/')).body.machines.find((x) => x.id === first.body.id).pickMode, false);
    assert.deepEqual((await noor('GET', `/machine/${first.body.id}/browse?under=Documents`)).body.files.map((f) => f.picked), [true]);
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
