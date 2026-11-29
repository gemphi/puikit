import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { kindOf, placeOf, treeOf } from '../src/machine-view.mjs';

const ORIGIN = 'http://localhost:3101';

test('a machine is browsed as a library: folders with their counts, a folder\'s files newest first, a search anywhere', () => {
  const listing = { 'Videos/a.mp4': { size: 10, mtime: 1, created: 1 }, 'Videos/Screen Recordings/b.mp4': { size: 20, mtime: 3, created: 3 }, 'Downloads/c.png': { size: 5, mtime: 2, created: 2 }, 'Downloads/x/d.usda': { size: 1, mtime: 4, created: 4 } };
  const state = (path) => ({ picked: path === 'Videos/a.mp4', synced: false });
  assert.deepEqual([kindOf('a/B.MP4'), kindOf('cube.usda'), kindOf('notes'), kindOf('main.rs')], ['video', 'model', 'other', 'code']);
  assert.deepEqual(treeOf(listing).map((f) => [f.path, f.files, f.bytes]), [['Downloads', 2, 6], ['Downloads/x', 1, 1], ['Videos', 2, 30], ['Videos/Screen Recordings', 1, 20]]);
  const top = placeOf(listing, { state });
  assert.deepEqual([top.folders.map((f) => f.name), top.files.length, top.place.folders], [['Downloads', 'Videos'], 0, 2]);
  const videos = placeOf(listing, { under: 'Videos', state });
  assert.deepEqual([videos.folders.map((f) => [f.name, f.files]), videos.files.map((f) => [f.name, f.kind, f.picked])], [[['Screen Recordings', 1]], [['a.mp4', 'video', true]]]);
  assert.deepEqual([videos.place.items, videos.place.kinds], [2, { video: 1 }]);
  assert.deepEqual(placeOf(listing, { find: 'mp4', state }).files.map((f) => f.path), ['Videos/Screen Recordings/b.mp4', 'Videos/a.mp4']);
  assert.deepEqual(placeOf(listing, { under: 'Downloads', sort: 'size', state }).files.map((f) => f.name), ['c.png']);
  // a page at a time, in order, and one kind where asked: the page asks for more as it is scrolled
  const page = (from) => placeOf(listing, { find: '.', sort: 'name', count: 2, from, state });
  assert.deepEqual([page(0).files.map((f) => f.name), page(0).more, page(2).files.map((f) => f.name), page(2).more], [['c.png', 'd.usda'], 2, ['a.mp4', 'b.mp4'], 0]);
  const models = placeOf(listing, { find: '.', kind: 'model', state });
  assert.deepEqual([models.files.map((f) => f.name), models.place.kinds], [['d.usda'], { video: 2, picture: 1, model: 1 }]);
});

test('previews: an admin asks to see a file, the machine hears it on its beat and beats soon, sends it, and the page plays it by ranges', async () => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-peek-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_MACHINE_DIR: join(root, 'work') }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...headers, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const bytes = Buffer.from(await r.arrayBuffer()); let json; try { json = JSON.parse(bytes.toString('utf8')); } catch { /* a file */ }
    return { status: r.status, body: json, bytes, headers: r.headers }; }; };
  const machine = (key) => async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { 'x-machine-key': key, ...(typeof body === 'string' ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : undefined }; };
  try {
    const noor = client(); await noor('GET', '/me'); await noor('POST', '/auth/demo', { userId: 'u_noor' });
    const kai = client(); await kai('GET', '/me'); await kai('POST', '/auth/demo', { userId: 'u_kai' });
    await noor('POST', '/machine/enroll', { person: 'kai.m' });
    const joined = await kai('POST', '/machine/consent', { host: 'KAI-PC', text: 'I agree.' }); const id = joined.body.id; const m = machine(joined.body.key);
    // a file of any size is listed; one over the bound is never asked for, and shows as too large
    await m('POST', '/machine/index', { files: [{ path: 'Videos/cut.mp4', size: 11, mtime: 5, created: 5 }, { path: 'Videos/long.mp4', size: 3 * 1024 ** 3, mtime: 6, created: 6 }, { path: 'Videos/notes.rs', size: 2, mtime: 1, created: 1 }] });
    await noor('POST', `/machine/${id}/pull`, { paths: ['Videos/cut.mp4', 'Videos/long.mp4'] });
    assert.deepEqual((await m('POST', '/machine/index', { files: [{ path: 'Videos/long.mp4', size: 3 * 1024 ** 3, mtime: 6 }] })).body.want, []);
    const place = (await noor('GET', `/machine/${id}/browse?under=Videos`)).body;
    assert.deepEqual(place.files.map((f) => [f.name, f.big, f.picked]), [['long.mp4', true, true], ['cut.mp4', false, true], ['notes.rs', false, false]]);
    assert.equal((await kai('GET', `/machine/${id}/browse`)).status, 403);
    // looking makes it beat soon; asking for pictures of the files queues only those that have a picture to give
    assert.equal((await m('POST', '/machine/beat', {})).body.soon, 2);
    assert.equal((await noor('POST', `/machine/${id}/peek`, { kind: 'thumb', paths: ['Videos/cut.mp4', 'Videos/notes.rs', 'not/listed.mp4'] })).body.asked, 1);
    assert.equal((await noor('POST', `/machine/${id}/peek`, { kind: 'file', paths: ['Videos/cut.mp4'] })).body.asked, 1);
    const beat = (await m('POST', '/machine/beat', {})).body;
    assert.deepEqual(beat.peek.map((p) => [p.kind, p.path]).sort(), [['file', 'Videos/cut.mp4'], ['thumb', 'Videos/cut.mp4']]);
    assert.equal((await noor('GET', `/machine/${id}/peek?path=Videos%2Fcut.mp4&kind=file`)).body.file, 'asked');
    // the machine sends them: a picture, and the file; one it has no picture for says so with nothing
    assert.equal((await m('PUT', '/machine/peek?path=Videos%2Fcut.mp4&kind=thumb&mtime=5', 'JPEG')).status, 200);
    assert.equal((await m('PUT', '/machine/peek?path=Videos%2Fcut.mp4&kind=file&mtime=5&size=11', 'hello video')).status, 200);
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.peek, []);
    const thumb = await noor('GET', `/machine/${id}/peek?path=Videos%2Fcut.mp4&kind=thumb`);
    assert.deepEqual([thumb.status, thumb.headers.get('content-type'), thumb.bytes.toString()], [200, 'image/jpeg', 'JPEG']);
    assert.equal((await noor('GET', `/machine/${id}/peek?path=Videos%2Fcut.mp4&kind=file`, undefined, { range: 'bytes=0-' })).status, 206);
    const part = await noor('GET', `/machine/${id}/peek?path=Videos%2Fcut.mp4&kind=file`, undefined, { range: 'bytes=6-' });
    assert.deepEqual([part.status, part.headers.get('content-type'), part.headers.get('content-range'), part.bytes.toString()], [206, 'video/mp4', 'bytes 6-10/11', 'video']);
    // downloaded straight from the machine: the preview copy, as a file to save
    const got = await noor('GET', `/machine/${id}/peek?path=Videos%2Fcut.mp4&kind=file&download=1`);
    assert.deepEqual([got.status, got.headers.get('content-type'), /^attachment/.test(got.headers.get('content-disposition')), got.bytes.toString()], [200, 'application/octet-stream', true, 'hello video']);
    const now = (await noor('GET', `/machine/${id}/browse?under=Videos`)).body.files.find((f) => f.name === 'cut.mp4');
    assert.deepEqual([now.thumb, now.file, now.synced], ['ready', 'ready', false], 'a preview is not a sync');
    // a file that has synced (it was ticked) plays from the store, by ranges too
    await noor('POST', `/machine/${id}/pull`, { paths: ['Videos/cut.mp4'] });
    assert.equal((await m('PUT', '/machine/file?path=Videos%2Fcut.mp4&mtime=5', 'hello video')).status, 200);
    const played = await noor('GET', `/machine/${id}/file?path=Videos%2Fcut.mp4&inline=1`, undefined, { range: 'bytes=0-4' });
    assert.deepEqual([played.status, played.headers.get('content-type'), played.bytes.toString()], [206, 'video/mp4', 'hello']);
    const log = (await noor('GET', `/machine/${id}`)).body.log.map((l) => l.what);
    assert.ok(log.includes('asked to preview') && log.includes('previewed') && log.includes('viewed'), 'every look at a file is logged');
    // a paused machine is asked for nothing
    await noor('POST', `/machine/${id}/recording`, { on: false });
    await noor('POST', `/machine/${id}/peek`, { kind: 'thumb', paths: ['Videos/long.mp4'] });
    assert.deepEqual((await m('POST', '/machine/beat', {})).body.peek, []);
  } finally { await new Promise((ok) => phiora.server.close(ok)); }
});
