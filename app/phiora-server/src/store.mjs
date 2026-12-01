// Storage for Phiora. One interface, two backends:
//  - postgres (PHI_STORE=postgres, or DATABASE_URL / PHI_PG_URL set): the one database, in production and on every
//    developer's machine (app/docker-compose.dev.yml runs the same image locally) - pgstore.mjs.
//  - json     (PHI_STORE=json only): one JSON document per user + small index files, atomic tmp-file writes, for the
//    tests and for a run with no database at hand - json-store.mjs.
// The postgres backend is async, so the server awaits every store call; the JSON backend stays synchronous. A user is
// stored as one JSON document either way (docs, wallet, history, owned, account fields), so the server code is the
// same on both.
import { mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

import { postgresStore } from './pgstore.mjs';
import { jsonStore } from './json-store.mjs';

export const sha = (s) => createHash('sha256').update(String(s)).digest('hex');

/**
 * Items: every record of every kind, once, in the one database. The data files seed them (`putItems` replaces the
 * rows that came from files and were never edited); the API creates, edits and deletes single records (`saveItem`,
 * `removeItem`), each change written to the change log. A record from a source (a seeded file or an import) that is
 * deleted stays as a tombstone, so the next seed or import does not bring it back. Rows need a string id; the first
 * row with an id in its kind wins.
 * An import (`importItems(kind, rows, m, change)`, a club collection's sheet) writes many records of one kind in one
 * transaction: new ones added, changed ones replaced, the same and the deleted ones left alone, the counts made once
 * and one entry in the change log for the whole import (id `change.id`, else `*`). → { written, same, gone }.
 */
/** The origins whose records a source writes again (seed files, imports): deleting one leaves a tombstone. */
export const SOURCED = new Set(['file', 'import']);
/** One JSON text for a document whatever its key order (Postgres JSONB keeps its own), to tell an unchanged record. */
export const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
    : JSON.stringify(v ?? null));
export const cleanSources = (sources) => {
  const kinds = [], seen = new Map(); let skipped = 0; const rows = [];
  for (const { kind, rows: rs } of sources) {
    if (!seen.has(kind)) { seen.set(kind, new Set()); kinds.push(kind); }
    const ids = seen.get(kind);
    for (const r of rs ?? []) { if (!r || typeof r.id !== 'string' || !r.id || ids.has(r.id)) { skipped++; continue; } ids.add(r.id); rows.push([kind, r]); }
  }
  return { kinds, rows, skipped };
};
export const groupRows = (kinds, rows) => { const by = new Map(kinds.map((k) => [k, []])); for (const [k, r] of rows) (by.get(k) ?? by.set(k, []).get(k)).push(r); return [...by.entries()].map(([kind, rs]) => ({ kind, rows: rs })); };
/** Kind counts in the stored kind order, new kinds last. */
export const countKinds = (order, entries) => {
  const n = new Map(order.map((k) => [k, 0]));
  for (const e of entries) n.set(e.kind, (n.get(e.kind) ?? 0) + 1);
  return [...n.entries()].map(([kind, count]) => ({ kind, count }));
};
export const MAX_CHANGES = 5000;

/** kind: 'postgres' | 'json' | undefined (postgres, which needs pgUrl: DATABASE_URL or PHI_PG_URL). */
export function createStore(dir, kind, pgUrl) {
  return withItemsOf(openStore(dir, kind, pgUrl));
}
function openStore(dir, kind, pgUrl) {
  if (kind === 'json') { mkdirSync(dir, { recursive: true }); return jsonStore(dir); }
  if (kind && kind !== 'postgres') throw new Error(`PHI_STORE=${kind} is not a store: Phiora runs on Postgres (or PHI_STORE=json for tests).`);
  if (!pgUrl) throw new Error('Phiora needs Postgres: set DATABASE_URL (or PHI_PG_URL). On this machine: docker compose -f app/docker-compose.dev.yml --env-file app/.env.dev up -d, then run Phiora with --env-file=../.env.dev.');
  return postgresStore(pgUrl);
}
/** `itemsOf(kinds)` → { kind: rows } for a few kinds; postgres answers it with one query, the local stores filter.
 *  `itemsWhere(kind, field, value)` → the rows of one kind whose field is that value (as text): one room's messages. */
export const FIELD = /^[A-Za-z_]\w{0,63}$/;
function withItemsOf(store) {
  if (!store.itemsOf) store.itemsOf = async (kinds) => {
    const all = (await store.itemSources())?.sources ?? [];
    return Object.fromEntries(kinds.map((k) => [k, all.find((s) => s.kind === k)?.rows ?? []]));
  };
  if (!store.itemsWhere) store.itemsWhere = async (kind, field, value) => ((await store.itemsOf([kind]))[kind] ?? []).filter((r) => String(r?.[field]) === String(value));
  return store;
}
