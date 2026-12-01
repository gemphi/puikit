import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';
const REPORT = { app: 'phiogy', version: '0.8.0', system: 'windows x86_64', what: 'index out of bounds', where: 'src/part/room.rs:42', steps: ['show rooms', 'open signin'], who: { id: 'someone-else' } };

/** A Phiora with Noor as its administrator; `env` adds to its settings. */
async function start(env = {}) {
  const root = mkdtempSync(join(tmpdir(), 'phiora-crash-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }, { id: 'u_kai', name: 'Kai M', handle: 'kai.m' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }, { id: 'u_kai', name: 'Kai M' }] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ADMINS: 'noor.hale', PHI_MACHINE_DIR: join(root, 'work'), ...env }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = () => { let cookie = ''; return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => undefined) }; }; };
  const as = async (userId) => { const c = client(); await c('GET', '/me'); if (userId) await c('POST', '/auth/demo', { userId }); return c; };
  return { phiora, as };
}

test('a crash report is kept with who sent it; only administrators read them', async () => {
  const { phiora, as } = await start();
  try {
    const guest = await as(); const kai = await as('u_kai'); const noor = await as('u_noor');
    assert.equal((await guest('POST', '/crash', REPORT)).status, 200);
    assert.equal((await kai('POST', '/crash', REPORT)).status, 200);
    assert.equal((await kai('POST', '/crash', [1, 2])).status, 400);
    assert.equal((await kai('GET', '/crash')).status, 403);
    assert.equal((await guest('GET', '/crash')).status, 403);
    assert.equal((await noor('GET', '/crash?day=../x')).status, 400);
    const seen = await noor('GET', '/crash');
    assert.equal(seen.status, 200, JSON.stringify(seen.body));
    assert.equal(seen.body.count, 2);
    const [last, first] = seen.body.report;
    assert.deepEqual([last.who.handle, last.who.guest, first.who.guest], ['kai.m', false, true], 'who is Phiora\'s to say, not the app\'s');
    assert.deepEqual(last.steps, REPORT.steps);
    assert.equal(seen.body.days[0], seen.body.day);
  } finally { phiora.server.close(); }
});

test('too many reports from one place wait a while', async () => {
  const { phiora, as } = await start();
  try {
    const guest = await as(); const status = [];
    for (let n = 0; n < 21; n++) status.push((await guest('POST', '/crash', REPORT)).status);
    assert.deepEqual([status[19], status[20]], [200, 429]);
  } finally { phiora.server.close(); }
});

test('with Phione set, a report is handed to it with its word', async () => {
  const heard = [];
  const fake = createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      heard.push({ method: req.method, url: req.url, word: req.headers.authorization, body: body ? JSON.parse(body) : null });
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ day: '2026-12-01', count: 1, days: ['2026-12-01'], report: [{ app: 'phiogy' }] }));
    });
  });
  await new Promise((ok) => fake.listen(0, ok));
  const { phiora, as } = await start({ PHI_PHIONE: 'http://127.0.0.1:' + fake.address().port + '/', PHI_MAIL_KEY: 'shared-word' });
  try {
    const kai = await as('u_kai'); const noor = await as('u_noor');
    assert.equal((await kai('POST', '/crash', REPORT)).status, 200);
    assert.equal((await noor('GET', '/crash?day=2026-12-01')).body.report[0].app, 'phiogy');
    assert.deepEqual(heard.map((x) => [x.method, x.url, x.word]), [['POST', '/crash', 'Bearer shared-word'], ['GET', '/crash?day=2026-12-01', 'Bearer shared-word']]);
    assert.equal(heard[0].body.who.handle, 'kai.m');
  } finally { phiora.server.close(); fake.close(); }
});
