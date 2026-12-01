// The ledger's files. Every event of the market a piece or a look has (mint, list, offer, sale, transfer…) is one
// ledger, kept in two files so each stays under the commit check's 8 MB (scripts/check-commit.mjs): what was done
// (sales.json) and what was asked (market.json, the events named in ledger-file.json). Phiora reads both as `sale`
// records (src/data/tree.json) and the app lands both in D.sales (src/lib/heavy.ts). Every script reads and writes the
// ledger here, so the split holds whoever writes it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RULE = JSON.parse(readFileSync(new URL('./ledger-file.json', import.meta.url), 'utf8'));
const ASKED = new Set(RULE.asked);

const readOf = (dir, file) => (existsSync(join(dir, file)) ? JSON.parse(readFileSync(join(dir, file), 'utf8')) : { sales: [] });

/** The whole ledger in `dir` (the data folder): `{ sales }`, both files' events. */
export function readLedger(dir) {
  const done = readOf(dir, RULE.done); const asked = readOf(dir, RULE.market);
  // Newest first, as the one file was kept.
  return { ...done, sales: [...done.sales, ...asked.sales].sort((a, b) => String(b.at).localeCompare(String(a.at))) };
}

/** Write the whole ledger `doc` (`{ sales }`) to `dir`, each event to its file. */
export function writeLedger(dir, doc) {
  const { sales, ...rest } = doc;
  writeFileSync(join(dir, RULE.done), JSON.stringify({ ...rest, sales: sales.filter((e) => !ASKED.has(e.event)) }));
  writeFileSync(join(dir, RULE.market), JSON.stringify({ sales: sales.filter((e) => ASKED.has(e.event)) }));
}
