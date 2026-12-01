// The store's interface, the same on Postgres (when PHI_TEST_PG_URL names one: each test on a schema of its own) and
// on the JSON store. Every call is awaited: Postgres answers with promises, JSON at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORES, placeFor } from './pg.mjs';

for (const kind of STORES) {
  test(`${kind}: users, sessions, handles, emails and one-time tokens`, async () => {
    const place = await placeFor(kind);
    try {
      let s = place.open(); assert.equal(s.kind, kind);
      const u = await s.createUser({ id: 'u1', name: 'Ada', docs: { follow: { a: 1 } } });
      u.wallet = { usd: 5 }; await s.saveUser(u);
      const sid = await s.newSession('u1'); const sid2 = await s.newSession('u1');
      await s.claimHandle('ada', 'u1'); await s.claimEmail('ada@x.io', 'u1'); await s.claimEmail('ada2@x.io', 'u1');
      await s.putToken('reset', 'tok', 'u1', { email: 'ada2@x.io' }, 60_000);
      await s.putToken('verify', 'old', 'u1', null, -1);
      await s.close();
      s = place.open(); // reopen: everything persisted
      assert.deepEqual((await s.user('u1')).docs, { follow: { a: 1 } }); assert.equal((await s.user('u1')).wallet.usd, 5);
      assert.equal((await s.session(sid)).userId, 'u1');
      assert.equal(await s.handleOwner('ada'), 'u1');
      assert.equal(await s.emailOwner('ada@x.io'), undefined, 'changing the email releases the old one');
      assert.equal(await s.emailOwner('ada2@x.io'), 'u1');
      assert.equal(await s.takeToken('verify', 'old'), null, 'expired tokens are gone');
      assert.deepEqual((await s.takeToken('reset', 'tok')).data, { email: 'ada2@x.io' });
      assert.equal(await s.takeToken('reset', 'tok'), null, 'tokens work once');
      await s.dropUserSessions('u1', sid);
      assert.ok(await s.session(sid)); assert.equal(await s.session(sid2), undefined);
      await s.dropSession(sid); assert.equal(await s.session(sid), undefined);
      assert.equal(await s.user('nobody'), null);
      await s.close();
    } finally { await place.done(); }
  });

  test(`${kind}: session metadata, sweep and delete`, async () => {
    const place = await placeFor(kind);
    try {
      const s = place.open();
      await s.createUser({ id: 'u1', name: 'A' }); await s.createUser({ id: 'guest_old', guest: true, name: 'Guest' });
      const a = await s.newSession('u1', 'UA-1'); const g = await s.newSession('guest_old');
      assert.equal((await s.userSessions('u1'))[0].ua, 'UA-1'); assert.ok((await s.userSessions('u1'))[0].created);
      await s.touchSession(a, 'UA-2'); assert.equal((await s.session(a)).ua, 'UA-2');
      // The sweep's cut comes after the guest's session and before the touch that keeps u1's: no race with the clock.
      await new Promise((ok) => setTimeout(ok, 30));
      const cut = Date.now();
      await new Promise((ok) => setTimeout(ok, 30));
      await s.touchSession(a);
      await s.sweepSessions(cut);
      assert.ok(await s.session(a)); assert.equal(await s.session(g), undefined);
      if (kind === 'postgres') assert.equal(await s.user('guest_old'), null, 'unreachable guests are removed');
      await s.claimHandle('a', 'u1'); await s.claimEmail('a@x.io', 'u1'); await s.putToken('reset', 't', 'u1', null, 60_000);
      await s.deleteUser('u1');
      assert.equal(await s.user('u1'), null); assert.equal(await s.handleOwner('a'), undefined); assert.equal(await s.emailOwner('a@x.io'), undefined);
      assert.equal(await s.takeToken('reset', 't'), null); assert.equal(await s.session(a), undefined);
      await s.close();
    } finally { await place.done(); }
  });
}
