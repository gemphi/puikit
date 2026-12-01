// A Postgres of its own for one test: a fresh schema in the database PHI_TEST_PG_URL names (the local one is
// app/docker-compose.dev.yml), dropped when the test is done. Without PHI_TEST_PG_URL the Postgres tests are skipped
// and the JSON store runs them alone.
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store.mjs';

export const PG = process.env.PHI_TEST_PG_URL || '';
/** The stores a test runs on: JSON always, Postgres when there is one. */
export const STORES = ['json', ...(PG ? ['postgres'] : [])];

/** { url, drop }: a connection string whose every table lands in a new schema, and how to remove it. */
export async function scratchPg() {
  const { Client } = createRequire(import.meta.url)('pg');
  const schema = 'test_' + randomBytes(6).toString('hex');
  const c = new Client({ connectionString: PG }); await c.connect();
  await c.query(`CREATE SCHEMA ${schema}`); await c.end();
  // %20, not the + a URLSearchParams writes: the pg driver reads the options with decodeURIComponent.
  const url = PG + (PG.includes('?') ? '&' : '?') + 'options=' + encodeURIComponent(`-c search_path=${schema}`);
  const drop = async () => { const d = new Client({ connectionString: PG }); await d.connect(); await d.query(`DROP SCHEMA ${schema} CASCADE`); await d.end(); };
  return { url, drop };
}

/** A store of `kind` on a place of its own: { open, done }; `open` again reaches the same data. */
export async function placeFor(kind) {
  if (kind === 'postgres') { const pg = await scratchPg(); return { open: () => createStore('', 'postgres', pg.url), done: pg.drop }; }
  const dir = mkdtempSync(join(tmpdir(), 'phiora-store-'));
  return { open: () => createStore(dir, 'json'), done: async () => rmSync(dir, { recursive: true, force: true }) };
}
