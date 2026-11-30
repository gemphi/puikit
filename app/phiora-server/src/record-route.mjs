// The routes of the records in the items database: read one with who may change it, create, edit and delete (30
// changes a minute each), and backing a round, which moves the pledge from the backer's wallet first. The request
// handler (server.mjs) hands them what they read; a route that answered has ended the response.
import { ensureWallet, spend, USD, LedgerError } from './ledger.mjs';
import { createRecord, deleteRecord, readRecord, updateRecord } from './records.mjs';

/** Answer `route` when it is a records route; otherwise leave the response open for the next routes. */
export async function recordRoute(route, { createKinds, editors, fail, gate, open, pathname, readBody, req, res, send, store, u, writeHits }) {
  const rec = pathname.match(/^\/tree\/item\/([A-Za-z][A-Za-z0-9]{0,39})\/([\w.:-]{1,120})$/);
  // The kinds of rooms are theirs alone: never read or written as plain records.
  if (rec && !open(rec[1])) return fail(res, 404, 'no_record', 'No ' + rec[1] + ' ' + rec[2] + '.');
  // A record about people, members, profiles or rooms is read only by people who have signed in (gate.mjs).
  if (rec && req.method === 'GET' && !gate.kindsFor(u, [rec[1]])) return fail(res, gate.refusal.status, gate.refusal.code, gate.refusal.message);
  if (rec && req.method === 'GET') return send(res, 200, await readRecord(store, u, editors, rec[1], decodeURIComponent(rec[2])));
  if ((rec && (req.method === 'PATCH' || req.method === 'DELETE')) || route === 'POST /tree/item') {
    const now = Date.now(); const hits = (writeHits.get(u.id) || []).filter((t) => now - t < 60000);
    if (hits.length >= 30) return fail(res, 429, 'rate', 'Slow down a little.');
    hits.push(now); writeHits.set(u.id, hits);
    if (route === 'POST /tree/item') {
      const bd = (await readBody(req)) || {};
      if (!open(String(bd.kind))) return fail(res, 403, 'kind_closed', bd.kind + ' records are kept by their room.');
      // Backing a round: creating an order that names a round first moves the pledge from the backer's wallet to
      // the round (Phiora is the one place money moves), so an underfunded back is refused before any order is
      // written, and the round's raised total and backer count go up.
      if (bd.kind === 'order' && bd.fields && bd.fields.roundId) {
        const rid = String(bd.fields.roundId);
        const got = await store.getItem('round', rid);
        if (!got) return fail(res, 404, 'no_round', 'That round is gone.');
        const rnd = got.doc; // getItem returns a wrapper: the record is under .doc
        const coin = String(rnd.coin || 'usd').toLowerCase();
        const amt = Number(bd.fields.amount ?? bd.fields.totalUsd ?? rnd.minTicket ?? 0);
        try { spend(ensureWallet(u), { coin, amt, what: 'Backed ' + (rnd.name || 'round') }); }
        catch (e) { if (e instanceof LedgerError) return fail(res, 400, e.code, e.message); throw e; }
        bd.fields = { ...bd.fields, amount: amt, coin, totalUsd: Math.round(amt * (USD[coin] || 1)) };
        const created = await createRecord(store, u, bd, editors, createKinds);
        const raised = Math.round((Number(rnd.raised) || 0) + amt * (USD[coin] || 1));
        const backers = (Number(rnd.backers) || 0) + 1;
        await store.saveItem('round', rid, { ...rnd, raised, backers }, { by: u.id, origin: got.origin, owner: got.owner }, { action: 'update', fields: ['raised', 'backers'] });
        await store.saveUser(u);
        return send(res, 201, { ...created, wallet: u.wallet, history: u.history, round: { id: rid, raised, backers } });
      }
      return send(res, 201, await createRecord(store, u, bd, editors, createKinds));
    }
    if (req.method === 'PATCH') return send(res, 200, await updateRecord(store, u, editors, rec[1], decodeURIComponent(rec[2]), await readBody(req)));
    return send(res, 200, await deleteRecord(store, u, editors, rec[1], decodeURIComponent(rec[2])));
  }
}
