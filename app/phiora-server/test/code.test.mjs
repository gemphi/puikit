import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';
import { handleFrom } from '../src/code.mjs';

const ORIGIN = 'http://localhost:3101';

/** A stand-in Phione: it keeps one code an address and says whether one is right, as the real one does. */
async function fakePhione({ show = false } = {}) {
  const code = new Map(); const heard = [];
  const server = createServer((req, res) => {
    let text = ''; req.on('data', (c) => { text += c; });
    req.on('end', () => {
      const body = text ? JSON.parse(text) : {}; heard.push({ url: req.url, word: req.headers.authorization, body });
      const answer = (status, said) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(said)); };
      if (req.url === '/code') { const made = String(100000 + code.size * 7919); code.set(body.to, made); return answer(200, { ok: true, wait: 45, life: 600, code: show ? made : null }); }
      if (req.url === '/code/take') { const right = code.get(body.to) === body.code; if (right) code.delete(body.to); return answer(right ? 200 : 400, right ? { ok: true } : { error: 'code' }); }
      answer(404, {});
    });
  });
  await new Promise((ok) => server.listen(0, ok));
  return { server, code, heard, at: 'http://127.0.0.1:' + server.address().port };
}

async function start(env = {}) {
  const root = mkdtempSync(join(tmpdir(), 'phiora-code-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_MACHINE_DIR: join(root, 'work'), ...env }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = async () => { let cookie = ''; const c = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => undefined) }; }; await c('GET', '/me'); return c; };
  return { phiora, client };
}

test('the first code makes the account: the address proven, a handle made from it, a first password set later', async () => {
  const phione = await fakePhione();
  const { phiora, client } = await start({ PHI_AUTH: phione.at, PHI_MAIL_KEY: 'shared-word' });
  try {
    const c = await client();
    const sent = await c('POST', '/auth/code', { login: 'Noor.Hale@Example.com' });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    assert.equal(sent.body.devCode, undefined, 'a code is never in the answer unless Phione shows it');
    assert.deepEqual([phione.heard[0].url, phione.heard[0].word, phione.heard[0].body], ['/code', 'Bearer shared-word', { to: 'noor.hale@example.com', app: 'Phiogy' }]);
    assert.equal((await c('POST', '/auth/code/take', { login: 'noor.hale@example.com', code: '999999' })).status, 400);
    const made = await c('POST', '/auth/code/take', { login: 'noor.hale@example.com', code: phione.code.get('noor.hale@example.com') });
    assert.equal(made.status, 200, JSON.stringify(made.body));
    // noor.hale is a seeded member's handle, so the new one is the next free one
    assert.deepEqual([made.body.new, made.body.guest, made.body.handle, made.body.emailVerified, made.body.hasPassword], [true, false, 'noor.hale2', true, false]);
    assert.equal((await c('POST', '/auth/password', { password: 'a long enough password 42' })).status, 200, 'the first password needs none before it');
    await c('POST', '/auth/logout');
    assert.equal((await c('POST', '/auth/signin', { handle: 'noor.hale2', password: 'a long enough password 42' })).status, 200);
  } finally { phiora.server.close(); phione.server.close(); }
});

test('a handle gets its code at its own address; a handle with none is answered the same and sent nothing', async () => {
  const phione = await fakePhione();
  const { phiora, client } = await start({ PHI_AUTH: phione.at, PHI_MAIL_KEY: 'shared-word' });
  try {
    const owner = await client();
    assert.equal((await owner('POST', '/auth/register', { handle: 'kai.m', name: 'Kai M', password: 'a long enough password 42', email: 'kai@example.com' })).status, 200);
    const plain = await client();
    assert.equal((await plain('POST', '/auth/register', { handle: 'no.mail', name: 'No Mail', password: 'a long enough password 42' })).status, 200);
    const c = await client();
    assert.equal((await c('POST', '/auth/code', { login: '@no.mail' })).status, 200);
    assert.equal(phione.heard.length, 0, 'nothing went to Phione');
    assert.equal((await c('POST', '/auth/code', { login: 'Kai.M' })).status, 200);
    assert.equal(phione.heard[0].body.to, 'kai@example.com');
    const signed = await c('POST', '/auth/code/take', { login: 'kai.m', code: phione.code.get('kai@example.com') });
    assert.deepEqual([signed.status, signed.body.handle, signed.body.new], [200, 'kai.m', undefined]);
    assert.equal((await c('GET', '/me')).body.handle, 'kai.m');
  } finally { phiora.server.close(); phione.server.close(); }
});

test('without Phione there are no codes; on this machine a code Phione shows is handed back', async () => {
  const none = await start();
  try { assert.equal((await (await none.client())('POST', '/auth/code', { login: 'a@example.com' })).status, 503); } finally { none.phiora.server.close(); }
  const phione = await fakePhione({ show: true });
  const { phiora, client } = await start({ PHI_AUTH: phione.at });
  try {
    const c = await client();
    const sent = await c('POST', '/auth/code', { login: 'dev@example.com' });
    assert.equal(sent.body.devCode, phione.code.get('dev@example.com'));
    assert.equal((await c('POST', '/auth/code', {})).status, 400);
  } finally { phiora.server.close(); phione.server.close(); }
});

test('a handle is made from an address', async () => {
  const taken = (set) => async (h) => set.has(h);
  assert.equal(await handleFrom('Noor.Hale+x@example.com', taken(new Set())), 'noor.hale');
  assert.equal(await handleFrom('ab@example.com', taken(new Set())), 'member');
  assert.equal(await handleFrom('_sam@example.com', taken(new Set(['sam', 'sam2']))), 'sam3');
});

test('a phone number is refused in words that say codes by text are not here yet, and Phione is not asked', async () => {
  const phione = await fakePhione();
  const { phiora, client } = await start({ PHI_AUTH: phione.at, PHI_MAIL_KEY: 'shared-word' });
  try {
    const c = await client();
    const said = await c('POST', '/auth/code', { login: '+27 82 555 0100' });
    assert.deepEqual([said.status, said.body.error], [501, 'phone']);
    assert.match(said.body.message, /Email/);
    assert.equal(phione.heard.length, 0, 'nothing went to Phione');
  } finally { phiora.server.close(); phione.server.close(); }
});

test('joining: the account a code made takes the name and handle the person gives; a taken handle is refused', async () => {
  const phione = await fakePhione();
  const { phiora, client } = await start({ PHI_AUTH: phione.at, PHI_MAIL_KEY: 'shared-word' });
  try {
    const c = await client();
    assert.equal((await c('POST', '/auth/profile', { name: 'Ada', handle: 'ada.vale' })).status, 401, 'a guest has no account to name');
    await c('POST', '/auth/code', { login: 'ada@example.com' });
    const made = await c('POST', '/auth/code/take', { login: 'ada@example.com', code: phione.code.get('ada@example.com') });
    assert.deepEqual([made.status, made.body.new, made.body.handle], [200, true, 'ada']);
    assert.equal((await c('POST', '/auth/profile', { name: 'Ada Vale', handle: 'noor.hale' })).status, 409, 'a seeded member has that handle');
    assert.equal((await c('POST', '/auth/profile', { name: 'Ada Vale', handle: 'a' })).status, 400);
    assert.equal((await c('POST', '/auth/profile', { name: '', handle: 'ada.vale' })).status, 400);
    const named = await c('POST', '/auth/profile', { name: 'Ada Vale', handle: '@Ada.Vale' });
    assert.deepEqual([named.status, named.body.name, named.body.handle], [200, 'Ada Vale', 'ada.vale']);
    assert.deepEqual([(await c('GET', '/me')).body.name, (await c('GET', '/me')).body.handle], ['Ada Vale', 'ada.vale']);
    // Another account cannot take it now.
    const other = await client();
    await other('POST', '/auth/code', { login: 'bea@example.com' });
    await other('POST', '/auth/code/take', { login: 'bea@example.com', code: phione.code.get('bea@example.com') });
    assert.equal((await other('POST', '/auth/profile', { name: 'Bea', handle: 'ada.vale' })).status, 409);
  } finally { phiora.server.close(); phione.server.close(); }
});
