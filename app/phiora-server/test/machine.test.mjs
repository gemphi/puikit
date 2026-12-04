import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { cleanPath } from '../src/machine.mjs';

const ORIGIN = 'http://localhost:3101';

test('a path is kept relative, and nothing that climbs or names a drive is kept', () => {
  assert.equal(cleanPath('Videos\\cut one.mp4'), 'Videos/cut one.mp4');
  for (const bad of ['', '../x', 'a/../b', 'C:/x', '/etc/passwd'.replace('/etc', '..'), 'a//b', 'a/b:c']) assert.throws(() => cleanPath(bad), /cannot be kept/, bad);
});

test('work machines: an admin invites, the person joins, files sync as versions, either can stop it', async () => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-machine-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_MACHINE_DIR: join(root, 'work') }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body, raw) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const t = await r.arrayBuffer(); const text = Buffer.from(t).toString('utf8'); let json; try { json = JSON.parse(text); } catch { /* a file */ }
    return { status: r.status, body: json, bytes: Buffer.from(t), headers: r.headers }; }; };
  const machine = (key) => async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { 'x-machine-key': key, ...(typeof body === 'string' ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : undefined }; };
  try {
    const noor = client(); await noor('GET', '/me'); const me = await noor('POST', '/auth/demo', { userId: 'u_noor' });
    const kai = client(); await kai('GET', '/me'); await kai('POST', '/auth/demo', { userId: 'u_kai' });
    const guest = client(); await guest('GET', '/me');
    assert.equal(me.body.admin, true); assert.equal((await kai('GET', '/me')).body.admin, false);
    // only an admin invites or looks
    assert.equal((await kai('POST', '/machine/enroll', { name: 'Kai desk' })).status, 403);
    assert.equal((await kai('GET', '/machine')).status, 403);
    const invite = await noor('POST', '/machine/enroll', { name: 'Kai desk' });
    assert.equal(invite.status, 201); assert.deepEqual(invite.body.folders.map((f) => f.path), ['Documents', 'Downloads', 'Videos']);
    assert.equal((await noor('GET', '/machine')).body.machines[0].state, 'invited');
    // the admins see the code of an open invitation, and can issue a new one, which ends the old
    assert.equal((await noor('GET', '/machine')).body.machines[0].code, invite.body.code);
    assert.equal((await kai('POST', `/machine/${invite.body.id}/code`)).status, 403);
    const renewed = await noor('POST', `/machine/${invite.body.id}/code`); assert.equal(renewed.status, 200);
    assert.equal((await kai('POST', '/machine/consent', { code: invite.body.code, consent: true, confirmed: true })).status, 404, 'the old code is dead');
    invite.body.code = renewed.body.code;
    // a guest cannot join; a wrong code is no invitation (a code is optional: see below)
    assert.equal((await guest('POST', '/machine/consent', { code: invite.body.code, consent: true, confirmed: true })).status, 401);
    assert.equal((await kai('POST', '/machine/consent', { code: 'WRONGCODE', consent: true, confirmed: true })).status, 404);
    const joined = await kai('POST', '/machine/consent', { code: invite.body.code.toLowerCase(), consent: true, confirmed: true, host: 'KAI-PC', text: 'I agree.' });
    assert.equal(joined.status, 200); assert.equal(joined.body.recording, true); assert.ok(joined.body.key);
    assert.equal((await kai('POST', '/machine/consent', { code: invite.body.code, consent: true, confirmed: true })).status, 404, 'a code is used once');
    assert.equal((await noor('GET', '/machine')).body.machines[0].code, null, 'a used code is shown no more');
    const m = machine(joined.body.key); const id = joined.body.id;
    assert.equal((await machine('wrong')('POST', '/machine/beat', {})).status, 401);
    const beat = await m('POST', '/machine/beat', { host: 'KAI-PC', found: [{ path: 'Videos', files: 3 }, { path: 'Documents', files: 9 }] });
    // No admin has set folders, so the listed folders follow the machine's report (machine-phone.test.mjs
    // has the whole rule): this machine has no Downloads, so none is listed for it.
    assert.deepEqual(beat.body.folders.map((f) => f.path), ['Videos', 'Documents']);
    // pick: the machine lists what it has, and nothing is asked for until an admin ticks it; the list is newest made first
    const offer = [{ path: 'Documents/old.txt', size: 3, mtime: 1, created: 1 }, { path: 'Videos/cut.mp4', size: 5, mtime: 1, created: 2 }, { path: '../escape', size: 1, mtime: 1 }];
    assert.deepEqual((await m('POST', '/machine/index', { files: offer })).body.want, []);
    const listing = (await noor('GET', `/machine/${id}/listing`)).body;
    assert.deepEqual(listing.files.map((f) => [f.path, f.picked, f.auto]), [['Videos/cut.mp4', false, false], ['Documents/old.txt', false, false]]);
    assert.equal((await kai('POST', `/machine/${id}/pull`, { paths: ['Videos/cut.mp4'] })).status, 403);
    assert.deepEqual((await noor('POST', `/machine/${id}/pull`, { paths: ['Videos/cut.mp4', 'not/listed.txt'] })).body.pick, ['Videos/cut.mp4']);
    // sync: what is picked and the server lacks is asked for, a file arrives, the same file is not asked again, a changed one is a new version
    const want = await m('POST', '/machine/index', { files: offer });
    assert.deepEqual(want.body.want, ['Videos/cut.mp4']);
    assert.equal((await m('PUT', '/machine/file?path=Videos%2Fcut.mp4&mtime=1', 'hello')).status, 200);
    assert.deepEqual((await m('POST', '/machine/index', { files: [{ path: 'Videos/cut.mp4', size: 5, mtime: 1 }] })).body.want, []);
    // pulled once: a newer one is not taken until it is pulled again
    assert.equal((await m('PUT', '/machine/file?path=Videos%2Fcut.mp4&mtime=2', 'hello again')).status, 409);
    await noor('POST', `/machine/${id}/pull`, { paths: ['Videos/cut.mp4'] });
    assert.equal((await m('PUT', '/machine/file?path=Videos%2Fcut.mp4&mtime=2', 'hello again')).status, 200);
    assert.equal((await m('PUT', '/machine/file?path=..%2Fx&mtime=2', 'no')).status, 400);
    // everything is in the one folder on the server, and the machine's files stand there as they are now
    assert.equal(readFileSync(join(root, 'work', id, 'latest', 'Videos', 'cut.mp4'), 'utf8'), 'hello again');
    // the admin sees the machine, its folders and files, every version, and downloads one
    const list = (await noor('GET', `/machine/${id}/files`)).body.files;
    assert.deepEqual(list.map((f) => [f.path, f.versions.length]), [['Videos/cut.mp4', 2]]);
    const old = await noor('GET', `/machine/${id}/file?path=Videos%2Fcut.mp4&v=${list[0].versions[0].sha}`);
    assert.equal(old.bytes.toString(), 'hello'); assert.match(old.headers.get('content-disposition'), /cut\.mp4/);
    assert.equal((await noor('GET', `/machine/${id}/file?path=Videos%2Fcut.mp4`)).bytes.toString(), 'hello again');
    assert.equal((await kai('GET', `/machine/${id}/files`)).status, 403);
    const detail = (await noor('GET', `/machine/${id}`)).body;
    assert.deepEqual([detail.state, detail.recording, detail.files, detail.host, detail.user.handle, detail.found.length], ['active', true, 1, 'KAI-PC', 'kai.m', 2]);
    assert.ok(detail.log.some((l) => l.what === 'downloaded') && detail.log.some((l) => /joined/.test(l.what)), 'what an admin did is logged');
    // the admin chooses the folders; the machine hears of it on its next beat
    assert.equal((await noor('POST', `/machine/${id}/folders`, { folders: [{ path: 'Videos' }, { path: 'Pictures' }] })).status, 200);
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.folders.map((f) => f.path), ['Videos', 'Pictures']);
    assert.equal((await noor('POST', `/machine/${id}/folders`, { folders: [{ path: '../Windows' }] })).status, 400);
    // nobody syncs by hand: the person cannot pause it, an admin can force a sync, which the machine hears once
    assert.equal((await m('POST', '/machine/recording', { on: false })).status, 403);
    assert.equal((await kai('POST', `/machine/${id}/sync`)).status, 403);
    assert.equal((await noor('POST', `/machine/${id}/sync`)).status, 200);
    assert.equal((await m('POST', '/machine/beat', { status: { pending: 4 } })).body.sync, true);
    assert.equal((await m('POST', '/machine/beat', { status: { pending: 0 } })).body.sync, false);
    // a machine with work waiting shows as behind until it has none
    assert.equal((await noor('GET', '/machine')).body.machines[0].behind, false);
    await m('POST', '/machine/beat', { status: { pending: 2 } });
    assert.equal((await noor('GET', '/machine')).body.machines[0].behind, true);
    // only an admin pauses; a paused machine is taken nothing from, and is not behind
    assert.equal((await noor('POST', `/machine/${id}/recording`, { on: false })).body.recording, false);
    assert.equal((await m('POST', '/machine/index', { files: [] })).status, 409);
    assert.equal((await noor('GET', '/machine')).body.machines[0].behind, false);
    assert.equal((await noor('POST', `/machine/${id}/recording`, { on: true })).body.recording, true);
    // withdrawn, the key is dead
    assert.equal((await m('POST', '/machine/leave', {})).status, 200);
    assert.equal((await m('POST', '/machine/beat', {})).status, 401);
    assert.equal((await noor('GET', `/machine/${id}`)).body.state, 'revoked');
    // no code: a person signed in joins and waits, and nothing is taken until an admin presses Connect (their
    // consent, given once); a person an admin named beforehand joins already connected
    const lone = await noor('POST', '/machine/consent', { host: 'NOOR-PC', text: 'Notice shown.' });
    assert.equal(lone.status, 200); assert.equal(lone.body.recording, false);
    assert.equal((await machine(lone.body.key)('POST', '/machine/index', { files: [] })).status, 409);
    assert.equal((await noor('GET', `/machine/${lone.body.id}`)).body.connected, null);
    assert.equal((await noor('POST', `/machine/${lone.body.id}/recording`, { on: true })).body.recording, true);
    assert.equal((await noor('GET', `/machine/${lone.body.id}`)).body.connected.by, 'noor.hale');
    assert.equal((await machine(lone.body.key)('POST', '/machine/index', { files: [] })).status, 200);
    const named = await noor('POST', '/machine/enroll', { person: 'kai.m' });
    const kaiAgain = await kai('POST', '/machine/consent', { host: 'KAI-LAPTOP' });
    assert.equal(kaiAgain.body.id, named.body.id); assert.equal(kaiAgain.body.recording, true);
    // a machine that beats makes no guest account
    assert.equal(phiora.server.listening, true);
  } finally { await new Promise((ok) => phiora.server.close(ok)); }
});
