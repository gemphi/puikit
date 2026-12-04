import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';

// Found on the live server, 2026-12-04, testing with a real phone: the machine beat cleanly,
// recording was on, and nothing synced, with no error to show for it. The folder list a machine
// is seeded with (PHI_MACHINE_FOLDERS) is a desktop's - Documents, Downloads, Videos - and a
// phone has none of those: its folders are DCIM, Movies, Pictures and Download. So the phone
// scanned three folders it does not have and dutifully listed nothing, forever.
//
// The rule now: THE MACHINE SAYS WHAT FOLDERS IT HAS; THE ADMINISTRATORS SAY WHAT OF THEM SYNCS.
// Until an administrator sets the folders, the listed folders follow the machine's own report,
// nothing copied; an administrator's word, once given - on the folders route or named at
// enrolling - stands, whatever the machine reports after.
test('a phone lists its own folders until an admin speaks, and the admin word stands', async () => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-machine-phone-'));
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
    // Kai's phone joins with no invitation; Noor connects it. Its folder list is still the seed's.
    const joined = await kai('POST', '/machine/consent', { consent: true, confirmed: true, host: 'sdk_gphone64', text: 'I agree.' });
    assert.equal(joined.status, 200);
    assert.deepEqual(joined.body.folders.map((f) => f.path), ['Documents', 'Downloads', 'Videos'], 'the seed, before the machine has spoken');
    const id = joined.body.id; const m = machine(joined.body.key);
    assert.equal((await noor('POST', `/machine/${id}/recording`, { on: true })).status, 200);
    // A beat with no folder report leaves the seed alone.
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.folders.map((f) => f.path), ['Documents', 'Downloads', 'Videos']);
    // The phone says what it has: the listed folders follow it, under the phone's own names, nothing syncing by itself.
    const found = [{ path: 'DCIM', files: 2 }, { path: 'Movies', files: 1 }, { path: 'Download', files: 6 }, { path: 'Android', files: 3 }];
    const beat = await m('POST', '/machine/beat', { found });
    assert.deepEqual(beat.body.folders.map((f) => [f.path, f.auto]), [['DCIM', false], ['Movies', false], ['Download', false], ['Android', false]], "the phone's own folders, auto off");
    // And its files can now be listed, where before it scanned folders it does not have.
    const files = [{ path: 'DCIM/photo.jpg', size: 9, mtime: 1 }, { path: 'Movies/clip.mp4', size: 7, mtime: 1 }];
    assert.deepEqual((await m('POST', '/machine/index', { files })).body.want, []);
    const listing = (await noor('GET', `/machine/${id}/listing`)).body.files;
    assert.deepEqual(listing.map((f) => f.path).sort(), ['DCIM/photo.jpg', 'Movies/clip.mp4']);
    // Noor speaks: DCIM syncs by itself. From here the machine's reports change nothing.
    const set = await noor('POST', `/machine/${id}/folders`, { folders: [{ path: 'DCIM', auto: true }, { path: 'Movies' }] });
    assert.deepEqual(set.body.folders.map((f) => [f.path, f.auto]), [['DCIM', true], ['Movies', false]]);
    const after = await m('POST', '/machine/beat', { found: [...found, { path: 'Music', files: 5 }] });
    assert.deepEqual(after.body.folders.map((f) => [f.path, f.auto]), [['DCIM', true], ['Movies', false]], "the admin's word stands");
    // Folders named at enrolling are an admin's word too: the machine's report never reshapes them.
    const enrolled = await noor('POST', '/machine/enroll', { person: 'kai.m', name: 'KAI-TABLET', folders: ['Books'] });
    assert.equal(enrolled.status, 201);
    const second = await kai('POST', '/machine/consent', { consent: true, confirmed: true, code: enrolled.body.code, host: 'KAI-TABLET', text: 'I agree.' });
    const tablet = machine(second.body.key);
    assert.deepEqual((await tablet('POST', '/machine/beat', { found })).body.folders.map((f) => f.path), ['Books'], 'named at enrolling, so they stand');
  } finally {
    await new Promise((ok) => phiora.server.close(ok));
  }
});
