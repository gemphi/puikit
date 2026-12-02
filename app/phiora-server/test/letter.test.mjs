import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const ORIGIN = 'http://localhost:3101';

/** A stand-in Phione's mail door: it keeps every letter Phiora hands it. */
async function fakeMail() {
  const heard = [];
  const server = createServer((req, res) => {
    let text = ''; req.on('data', (c) => { text += c; });
    req.on('end', () => { heard.push(JSON.parse(text)); res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); });
  });
  await new Promise((ok) => server.listen(0, ok));
  return { server, heard, at: 'http://127.0.0.1:' + server.address().port + '/mail' };
}

async function start(env) {
  const root = mkdtempSync(join(tmpdir(), 'phiora-letter-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_MACHINE_DIR: join(root, 'work'), PHI_ADMINS: 'kai.m', ...env }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  const client = async () => { let cookie = ''; const c = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin: ORIGIN, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => undefined) }; }; await c('GET', '/me'); return c; };
  return { phiora, client };
}

test('every letter reaches Phione named, with the values that fill its look', async () => {
  const mail = await fakeMail();
  const { phiora, client } = await start({ PHI_MAIL_WEBHOOK: mail.at, PHI_MAIL_KEY: 'shared-word' });
  try {
    const kai = await client();
    assert.equal((await kai('POST', '/auth/register', { handle: 'kai.m', name: 'Kai M', password: 'a long enough password 42', email: 'kai@example.com' })).status, 200);
    const verify = mail.heard.find((m) => m.look === 'verify');
    assert.ok(verify, 'the confirm letter is named');
    assert.deepEqual([verify.values.name, verify.values.email, typeof verify.values.code, verify.values.hours], ['Kai M', 'kai@example.com', 'string', 24]);

    assert.equal((await kai('POST', '/auth/password', { current: 'a long enough password 42', password: 'another long password 43' })).status, 200);
    const changed = mail.heard.find((m) => m.look === 'changed');
    assert.ok(changed, 'a changed password is told');
    assert.deepEqual([changed.to, changed.values.name, changed.values.minutes], ['kai@example.com', 'Kai M', 30]);
    assert.match(changed.values.link, /phi_reset=/, 'with a link to choose another');

    const stranger = await client();
    assert.equal((await stranger('POST', '/auth/forgot', { login: 'kai.m' })).status, 200);
    assert.ok(mail.heard.some((m) => m.look === 'reset' && m.values.link.includes('phi_reset=')), 'the new-password letter is named');

    assert.equal((await kai('POST', '/access/invite', { who: 'Noor@Example.com' })).status, 200);
    const join = mail.heard.find((m) => m.look === 'join');
    assert.ok(join, 'an address with no account is invited by letter');
    assert.deepEqual([join.to, join.values.by], ['noor@example.com', 'Kai M']);
    assert.equal((await kai('POST', '/access/invite', { who: 'no.mail.handle' })).status, 200);
    assert.equal(mail.heard.filter((m) => m.look === 'join').length, 1, 'a handle has no address to write to');
  } finally { phiora.server.close(); mail.server.close(); }
});
