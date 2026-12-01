// The Phiora the server and account tests run against (server.test.mjs, account.test.mjs): a JSON store in a temp
// folder, Noor as a seeded member, one app (demo), three priced looks and a model that answers.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPhiora } from '../src/server.mjs';

export const ORIGIN = 'http://localhost:3101';

/** Start one: { root, base, phiora, modelCalls, client, member, close }. */
export async function startPhiora() {
  const root = mkdtempSync(join(tmpdir(), 'phiora-')); const modelCalls = [];
  const shop = join(root, 'shop'); const apps = join(root, 'apps');
  mkdirSync(shop); mkdirSync(join(apps, 'demo', 'public', 'data'), { recursive: true });
  writeFileSync(join(apps, 'demo', 'public', 'data', 'demo.json'), JSON.stringify({ app: 'demo', nav: [], views: {} }));
  writeFileSync(join(shop, 'ls.json'), JSON.stringify({ looks: [{ id: 'lk1', name: 'Indigo Tier', usd: 1000, floor: 900 }, { id: 'lk2', name: 'Rose', usd: 600, floor: 500 }] }));
  writeFileSync(join(shop, 'stores.json'), JSON.stringify({ stores: [{ looks: [{ id: 'lk3', name: 'Ink', usd: 5000, floor: 4500 }] }] }));
  writeFileSync(join(shop, 'core.json'), JSON.stringify({ users: [{ id: 'u_noor', name: 'Noor Hale', handle: 'noor.hale' }] }));
  const fakeFetch = async (url, init) => { modelCalls.push({ url, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ choices: [{ message: { content: 'Wear the sash.' } }] }), { status: 200 }); };
  const phiora = createPhiora({ env: { PHI_MODEL_URL: 'http://model.test/v1', PHI_MODEL: 'm', PHI_QUIET: '1', PHI_STORE: 'json' }, dataDir: join(root, 'data'), appsDir: apps, shopDataDir: shop, fetchImpl: fakeFetch });
  await new Promise((ok) => phiora.server.listen(0, ok));
  const base = 'http://localhost:' + phiora.server.address().port;

  /** A browser-ish client: keeps the session cookie, sends Origin. */
  const client = (ua = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36', at = () => base) => {
    let cookie = '';
    const call = async (method, path, body, origin = ORIGIN) => {
      const r = await fetch(at() + path, { method, headers: { origin, 'user-agent': ua, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      const text = await r.text();
      return { status: r.status, headers: r.headers, body: text ? JSON.parse(text) : undefined };
    };
    return { get: (p, o) => call('GET', p, undefined, o), put: (p, b) => call('PUT', p, b), post: (p, b, o) => call('POST', p, b, o) };
  };
  /** A client signed in as Noor (a demo member): an app's document and its records are for people who have signed in. */
  const member = async () => { const c = client(); await c.get('/me'); await c.post('/auth/demo', { userId: 'u_noor' }); return c; };
  const close = () => { phiora.server.close(); rmSync(root, { recursive: true, force: true }); };
  return { root, base, phiora, modelCalls, client, member, close };
}
