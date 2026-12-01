// importItems: a club collection's records in one transaction (the local stores; Postgres runs the same steps in SQL).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, canon } from '../src/store.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'phiora-import-'));
const token = (n, extra = {}) => ({ id: 'id' + n, slug: 'pup_' + n, title: 'PUP #' + n, number: n, fields: [['Hat', 'Cap']], ...extra });
const change = { id: 'pups', action: 'import', fields: ['sheet'], byHandle: 'import' };

test('canon reads one document the same whatever its key order', () => {
  assert.equal(canon({ b: 1, a: [{ y: 2, x: 1 }] }), canon({ a: [{ x: 1, y: 2 }], b: 1 }));
  assert.notEqual(canon({ a: 1 }), canon({ a: 2 }));
});

for (const kind of ['json', 'sqlite']) {
  test(`${kind}: importItems adds, replaces, leaves the same and the deleted alone, logs once`, async () => {
    const dir = tmp();
    try {
      const s = createStore(dir, kind);
      const rows = Array.from({ length: 2000 }, (_, i) => token(i + 1));
      const t0 = Date.now();
      assert.deepEqual(await s.importItems('token', rows, { origin: 'import', by: 'import' }, change), { written: 2000, same: 0, gone: 0 });
      assert.ok(Date.now() - t0 < 10_000, 'two thousand records in one go, not one transaction each');
      assert.equal(s.itemInfo().items, 2000);
      assert.deepEqual(s.itemInfo().kinds.find((k) => k.kind === 'token'), { kind: 'token', count: 2000 });
      assert.equal(s.getItem('token', 'id7').doc.title, 'PUP #7');
      assert.equal(s.getItem('token', 'id7').origin, 'import');

      // A second run of the same sheet writes nothing and logs nothing.
      assert.deepEqual(await s.importItems('token', rows, { origin: 'import' }, change), { written: 0, same: 2000, gone: 0 });
      assert.equal(s.itemChanges({ kind: 'token' }).length, 1, 'one change for the whole import');
      assert.equal(s.itemChanges({ kind: 'token' })[0].id, 'pups');

      // One changed, one new, one deleted by an editor: only the first two are written.
      s.removeItem('token', 'id3', { by: 'ed' }, { action: 'delete' });
      const next = [token(1, { title: 'PUP #1 (mended)' }), token(2), token(3), token(2001)];
      assert.deepEqual(await s.importItems('token', next, { origin: 'import' }, change), { written: 2, same: 1, gone: 1 });
      assert.equal(s.getItem('token', 'id1').doc.title, 'PUP #1 (mended)');
      assert.equal(s.getItem('token', 'id3'), null, 'an import does not bring back a deleted record');
      assert.equal(s.itemInfo().items, 2000, '2000 - 1 deleted + 1 new');
      s.close();
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}
