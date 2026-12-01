import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

const HOME = 'http://localhost:3110';
const SUM = 'http://localhost:3113';

/** A Phiora answering two apps' addresses, the sign-in site's and Phisum's. */
async function start() {
  const root = mkdtempSync(join(tmpdir(), 'phiora-sign-'));
  const shop = join(root, 'shop'); mkdirSync(shop);
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }] }));
  const items = join(root, 'items'); mkdirSync(items);
  writeFileSync(join(items, 'tree.json'), JSON.stringify({ sources: [{ kind: 'person', file: 'core', list: 'users' }] }));
  writeFileSync(join(items, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale' }] }));
  const phiora = createPhiora({ env: { PHI_QUIET: '1', PHI_STORE: 'json', PHI_ORIGINS: HOME + ',' + SUM, PHI_MACHINE_DIR: join(root, 'work') }, dataDir: join(root, 'data'), shopDataDir: shop, appsDir: root, itemsDir: items });
  await new Promise((ok) => phiora.server.listen(0, ok)); const base = 'http://localhost:' + phiora.server.address().port;
  /** A browser on the page at `origin`, with its own cookie. */
  const at = async (origin) => { let cookie = ''; const c = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { origin, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => undefined) }; }; await c('GET', '/me'); return c; };
  return { phiora, at };
}

test('a pass is made only for one of the apps, and taken only from that app', async () => {
  const { phiora, at } = await start();
  try {
    const home = await at(HOME);
    assert.equal((await home('POST', '/auth/sign/pass', { back: SUM + '/where' })).status, 401, 'a guest has no pass');
    await home('POST', '/auth/demo', { userId: 'u_noor' });
    // A link that names another place as the way back gets no pass.
    for (const back of ['https://evil.example/x', 'javascript:alert(1)', '', undefined]) {
      const r = await home('POST', '/auth/sign/pass', { back });
      assert.deepEqual([r.status, r.body.error], [400, 'back'], String(back));
    }
    const { body: { token } } = await home('POST', '/auth/sign/pass', { back: SUM + '/where?x=1' });
    assert.ok(token);
    // Taken from another app's page, it is refused, and still good for the one it was made for.
    const other = await at(HOME);
    assert.deepEqual([(await other('POST', '/auth/sign/take', { token })).body.error], ['elsewhere']);
    const sum = await at(SUM);
    const taken = await sum('POST', '/auth/sign/take', { token });
    assert.deepEqual([taken.status, taken.body.handle], [200, 'noor.hale']);
    assert.equal((await sum('GET', '/me')).body.handle, 'noor.hale');
    // A pass is taken once.
    assert.equal((await (await at(SUM))('POST', '/auth/sign/take', { token })).status, 401);
  } finally { phiora.server.close(); }
});
