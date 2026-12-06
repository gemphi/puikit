// Pictures, videos and files shared in a room (media.mjs, media-kind.mjs, media-store.mjs): a member sends one, a
// message carries it, the room's people read it and nobody else does; a file is what its bytes say; a video plays
// from anywhere (ranges); and with S3 the bytes go to the access point signed, and a read is a short-lived link.
import { letIn } from './let-in.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { sign } from '../src/media-store.mjs';

const ORIGIN = 'http://localhost:3118';
const put = (dir, file, v) => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, file), JSON.stringify(v)); };
/** A picture's head: PNG's signature and an IHDR saying 640 by 480. */
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.from([0, 0, 2, 128, 0, 0, 1, 224]), Buffer.alloc(40, 7)]);
const MP4 = Buffer.concat([Buffer.from('00000018', 'hex'), Buffer.from('ftypisom'), Buffer.alloc(4000, 3)]);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');
const sum = (b) => createHash('sha256').update(b).digest('hex');

/** A Phiora with one app whose `lobby` everyone in Home writes in and whose `stage` only its hosts write in. */
const start = async (env = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'phiora-media-'));
  const shop = join(root, 'shop'); const data = join(root, 'apps', 'club', 'public', 'data');
  put(shop, 'core.json', { users: [] });
  put(data, 'club.json', { app: 'club', people: 'data/people.json', host: 'data/host.json', nav: [{ id: 'home', label: 'Home', items: [{ id: 'home-text', label: 'Text', head: true, items: [{ id: 'lobby', label: 'lobby' }, { id: 'stage', label: 'stage' }] }] }] });
  put(data, 'people.json', { me: 'you', role: 'data/role.json', member: [{ id: 'you', name: 'You' }], room: { lobby: { label: 'lobby', space: 'Home', message: [] }, stage: { label: 'stage', space: 'Home', message: [] } } });
  put(data, 'host.json', { template: [], host: [] });
  put(data, 'role.json', { everyone: 'everyone', default: [{ id: 'everyone', label: 'Everyone', can: ['see', 'write', 'call'] }],
    space: { Home: { owner: null, role: [{ id: 'everyone', label: 'Everyone', can: ['see', 'write', 'call'] }, { id: 'host', label: 'Hosts', can: ['see', 'write', 'call', 'pin'] }], give: {}, room: { stage: { write: ['host'] } } } } });
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_SEED: '0', ...env }, dataDir: join(root, 'data'), appsDir: join(root, 'apps'), shopDataDir: shop, itemsDir: join(root, 'none') });
  await new Promise((ok) => phiora.server.listen(0, ok));
  const base = 'http://localhost:' + phiora.server.address().port;
  /** A browser: keeps its session cookie; `send` posts bytes, `raw` reads bytes without following links. */
  const client = () => {
    let cookie = '';
    const call = async (method, path, { json, bytes, headers = {} } = {}) => {
      const r = await fetch(base + path, { method, redirect: 'manual', headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(json !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: json !== undefined ? JSON.stringify(json) : bytes });
      const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return r;
    };
    const parsed = async (r) => { const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : undefined }; };
    return {
      get: async (p) => parsed(await call('GET', p)), post: async (p, b) => parsed(await call('POST', p, { json: b ?? {} })),
      send: async (p, b) => parsed(await call('POST', p, { bytes: b, headers: { 'content-type': 'application/octet-stream' } })),
      raw: (p, headers) => call('GET', p, { headers }), cookie: () => cookie,
    };
  };
  const account = async (handle) => { const c = client(); const r = await c.post('/auth/register', { handle, name: handle, password: 'correct-horse' }); assert.equal(r.status, 200); c.id = r.body.id; return c; };
  const close = () => { phiora.server.close(); try { rmSync(root, { recursive: true, force: true }); } catch { /* files may still be open on Windows */ } };
  return { root, base, phiora, client, account, close };
};

let p, ana, ben;
before(async () => { p = await start(); ana = await p.account('ana'); ben = await p.account('ben'); letIn(join(p.root, 'data'), ana.id, ben.id); });
after(() => p.close());

test('a member sends a picture; a message carries it; the room\'s people read it, a guest and a stranger room do not', async () => {
  const sent = await ana.send('/room/club/lobby/media?name=' + encodeURIComponent('C:\\Users\\ana\\Morning.png'), PNG);
  assert.equal(sent.status, 201);
  assert.deepEqual({ ...sent.body.media, id: undefined }, { id: undefined, kind: 'picture', type: 'image/png', name: 'Morning.png', size: PNG.length, w: 640, h: 480 });
  assert.equal(sent.body.media.id, sum(PNG).slice(0, 32) + '.png');
  // The same bytes again are the same file.
  assert.equal((await ana.send('/room/club/lobby/media?name=again.png', PNG)).body.media.id, sent.body.media.id);
  const said = await ana.post('/room/club/lobby', { ref: 'm1', text: 'Look', media: [sent.body.media.id] });
  assert.equal(said.status, 201); assert.equal(said.body.message.media[0].w, 640);
  const read = await ben.get('/room/club/lobby');
  assert.deepEqual(read.body.message.at(-1).media, [sent.body.media]);
  const got = await ben.raw('/room/club/lobby/media/' + sent.body.media.id);
  assert.equal(got.status, 200); assert.equal(got.headers.get('content-type'), 'image/png');
  assert.match(got.headers.get('cache-control'), /^private/); assert.equal(got.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), PNG);
  // A guest sends nothing and reads nothing; the file is not in another room, even for its sender.
  const guest = p.client(); await guest.get('/me');
  assert.equal((await guest.send('/room/club/lobby/media?name=x.png', PNG)).status, 401);
  assert.equal((await guest.raw('/room/club/lobby/media/' + sent.body.media.id)).status, 403);
  assert.equal((await ana.raw('/room/club/stage/media/' + sent.body.media.id)).status, 404);
  // Nothing of it through the open record routes.
  assert.equal((await ben.get('/tree/rows?kind=media')).body?.rows?.length ?? 0, 0);
});

test('a file is what its bytes say, within its kind\'s size, and only where the person may write', async () => {
  assert.equal((await ana.send('/room/club/lobby/media?name=lie.png', PDF)).status, 415);
  assert.equal((await ana.send('/room/club/lobby/media?name=run.exe', PDF)).status, 415);
  assert.equal((await ana.send('/room/club/lobby/media?name=notes.txt', Buffer.from([65, 0, 66]))).status, 415);
  assert.equal((await ana.send('/room/club/stage/media?name=a.png', PNG)).status, 403);
  // Over a picture's most (25 MB), told up front: refused before a byte is kept.
  const status = await new Promise((ok, no) => {
    const req = http.request(p.base + '/room/club/lobby/media?name=big.png', { method: 'POST', headers: { origin: ORIGIN, cookie: ana.cookie(), 'content-length': String(30 * 1024 * 1024) } }, (res) => { res.resume(); ok(res.statusCode); req.destroy(); });
    req.on('error', no); req.write(PNG);
  });
  assert.equal(status, 413);
  // A message carries only its writer's files of that room.
  const mine = (await ana.send('/room/club/lobby/media?name=paper.pdf', PDF)).body.media;
  assert.equal(mine.kind, 'file'); assert.equal(mine.type, 'application/pdf');
  assert.equal((await ben.post('/room/club/lobby', { ref: 'b1', media: [mine.id] })).status, 400);
  assert.equal((await ben.post('/room/club/lobby', { ref: 'b2', media: ['nothing.png'] })).status, 400);
  // A file goes out as a download.
  const got = await ben.raw('/room/club/lobby/media/' + mine.id);
  assert.match(got.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''paper\.pdf$/);
});

test('a video carries its told measures and its poster, and plays from anywhere', async () => {
  const poster = (await ana.send('/room/club/lobby/media?name=poster.png', PNG)).body.media;
  const clip = (await ana.send('/room/club/lobby/media?name=clip.mp4&w=1920&h=1080&ms=4200', MP4)).body.media;
  assert.deepEqual([clip.kind, clip.w, clip.h, clip.ms], ['video', 1920, 1080, 4200]);
  const said = await ana.post('/room/club/lobby', { ref: 'v1', media: [{ id: clip.id, poster: poster.id }] });
  assert.equal(said.body.message.media[0].poster, poster.id);
  const part = await ben.raw('/room/club/lobby/media/' + clip.id, { range: 'bytes=4-11' });
  assert.equal(part.status, 206); assert.equal(part.headers.get('content-range'), `bytes 4-11/${MP4.length}`);
  assert.equal(Buffer.from(await part.arrayBuffer()).toString('latin1'), 'ftypisom');
  assert.match((await ben.raw('/room/club/lobby/media/' + clip.id)).headers.get('content-disposition'), /^inline/);
});

test('a link signed for S3 is the one AWS documents (Signature Version 4, query)', () => {
  const key = { id: 'AKIA' + 'IOSFODNN7EXAMPLE', secret: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };
  const { query } = sign({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/test.txt', query: { link: true, seconds: 86400 }, key, region: 'us-east-1', now: new Date('2013-05-24T00:00:00Z') });
  assert.match(query, /X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
});

test('with S3, the bytes go to the access point signed and a read is a link that runs out', async () => {
  const kept = new Map(); const asked = [];
  const s3 = http.createServer((req, res) => {
    const parts = []; req.on('data', (c) => parts.push(c));
    req.on('end', () => {
      const path = decodeURIComponent(new URL(req.url, 'http://s3').pathname);
      asked.push({ method: req.method, path, auth: req.headers.authorization ?? '', sum: req.headers['x-amz-content-sha256'], query: new URL(req.url, 'http://s3').searchParams });
      if (req.method === 'PUT') { kept.set(path, Buffer.concat(parts)); res.writeHead(200); return res.end(); }
      const b = kept.get(path); res.writeHead(b ? 200 : 404); res.end(b);
    });
  });
  await new Promise((ok) => s3.listen(0, ok));
  const q = await start({ PHI_MEDIA_S3: 'arn:aws:s3:eu-north-1:616215280494:accesspoint/phiegg', PHI_MEDIA_S3_ENDPOINT: 'http://localhost:' + s3.address().port, AWS_ACCESS_KEY_ID: 'AKIA' + 'TESTTESTTESTTEST', AWS_SECRET_ACCESS_KEY: 'test-secret' });
  try {
    const cy = await q.account('cyra'); letIn(join(q.root, 'data'), cy.id);
    const sent = (await cy.send('/room/club/lobby/media?name=clip.mp4', MP4)).body.media;
    const putAsk = asked.find((a) => a.method === 'PUT');
    assert.match(putAsk.path, new RegExp('^/media/[0-9a-f]{32}/' + sent.id.replace('.', '\\.') + '$'));
    assert.match(putAsk.auth, /^AWS4-HMAC-SHA256 Credential=AKIATESTTESTTESTTEST\/\d{8}\/eu-north-1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/);
    assert.equal(putAsk.sum, sum(MP4));
    const read = await cy.raw('/room/club/lobby/media/' + sent.id);
    assert.equal(read.status, 302); assert.equal(read.headers.get('cache-control'), 'private, no-store');
    const link = new URL(read.headers.get('location'));
    assert.equal(link.searchParams.get('X-Amz-Expires'), '300'); assert.equal(link.searchParams.get('response-content-type'), 'video/mp4');
    assert.deepEqual(Buffer.from(await (await fetch(link)).arrayBuffer()), MP4);
  } finally { q.close(); s3.close(); }
});

test('a person\'s drive lists the files they sent, newest first, never a poster and never another\'s', async () => {
  const mine = Buffer.concat([PDF, Buffer.from('% ana\'s plan\n')]);
  const plan = await ana.send('/room/club/lobby/media?name=plan.pdf', mine);
  const poster = await ana.send('/room/club/lobby/media?name=trip-poster.png&poster=1', Buffer.concat([PNG, Buffer.from('poster')]));
  const clip = await ana.send('/room/club/lobby/media?name=trip.mp4&w=1280&h=720&ms=4000', Buffer.concat([MP4, Buffer.from('ana')]));
  await ben.send('/room/club/lobby/media?name=ben.pdf', Buffer.concat([PDF, Buffer.from('% ben\n')]));
  assert.equal(poster.status, 201);
  const drive = await ana.get('/media/mine');
  assert.equal(drive.status, 200);
  const ids = drive.body.rows.map((x) => x.id);
  // Newest first: the video, then the plan; the poster stands for the video only; Ben's file is his.
  assert.ok(ids.indexOf(clip.body.media.id) < ids.indexOf(plan.body.media.id), ids.join(' '));
  assert.ok(!ids.includes(poster.body.media.id) && !drive.body.rows.some((x) => x.name === 'ben.pdf'));
  const row = drive.body.rows.find((x) => x.id === plan.body.media.id);
  assert.deepEqual({ ...row, at: undefined }, { id: plan.body.media.id, kind: 'file', type: 'application/pdf', name: 'plan.pdf', size: mine.length, at: undefined, app: 'club', room: 'lobby', where: 'lobby',
    open: '/room/club/lobby/media/' + plan.body.media.id, download: '/room/club/lobby/media/' + plan.body.media.id + '?download' });
  // What it lists is read where it says, as a download.
  const got = await ana.raw(row.download);
  assert.equal(got.status, 200); assert.match(got.headers.get('content-disposition'), /^attachment/);
  // As many as asked; a guest has no drive.
  assert.equal((await ana.get('/media/mine?n=1')).body.rows.length, 1);
  const guest = p.client(); await guest.get('/me');
  assert.equal((await guest.get('/media/mine')).status, 401);
});

test('the same file sent by two people is one file and in both drives, and each may carry it', async () => {
  const both = Buffer.concat([PDF, Buffer.from('% the same for both\n')]);
  const a = await ana.send('/room/club/lobby/media?name=minutes.pdf', both);
  const b = await ben.send('/room/club/lobby/media?name=' + encodeURIComponent('Minutes (Ben).pdf'), both);
  assert.equal(a.body.media.id, b.body.media.id);
  // Each says it under the name they sent it by.
  assert.equal((await ana.get('/media/mine')).body.rows.find((x) => x.id === a.body.media.id)?.name, 'minutes.pdf');
  assert.equal((await ben.get('/media/mine')).body.rows.find((x) => x.id === b.body.media.id)?.name, 'Minutes (Ben).pdf');
  assert.equal((await ben.post('/room/club/lobby', { ref: 'mb9', media: [b.body.media.id] })).status, 201);
});
