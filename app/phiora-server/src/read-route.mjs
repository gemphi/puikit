// The reading routes, each behind the one door (gate.mjs): an app's document, whether a person may have its data files
// (nginx asks this before it serves one), and the records of the items database. The request handler (server.mjs)
// hands them what they read; a route that answered has ended the response.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { composeApp } from './apps.mjs';
import { themes } from './items.mjs';
import { rowsOf } from './rows.mjs';
import { narrowOf, themeRows, treeOf } from './tree.mjs';

/** Answer `route` when it is a reading route; otherwise leave the response open for the next routes. */
export async function readRoute(route, { access, appRecords, appsDir, catalog, fail, gate, knownOf, open, pathname, req, res, searchParams, send, store }) {
  // Who asks, without making anybody (a visitor at the door is not given a guest account each time).
  const who = () => knownOf(req);
  const turnAway = () => fail(res, gate.refusal.status, gate.refusal.code, gate.refusal.message);
  // An app's document: its records (apps.mjs), else its own file; with whether it came from the records.
  const appDoc = async (key) => {
    const doc = composeApp(await appRecords(), key); if (doc) return { doc, kept: true };
    const f = join(appsDir, key, 'public', 'data', key + '.json');
    return existsSync(f) ? { doc: JSON.parse(readFileSync(f, 'utf8')), kept: false } : null;
  };
  // An app on invitation (gate.json `app`) is for people who have signed in, and a members' app (`members: true` in
  // its config) only for people who are in besides (access.mjs); any other app is anyone's. Its document is refused to
  // anyone else, and so are its data files, which nginx serves only after /access/in/<key> says yes (all but the
  // welcome's, gate.json `file`).
  const barred = async (key, doc) => { const u = await who(); return gate.appRefusal(u, key) ?? access.refusal(u, doc); };
  let m;
  if (req.method === 'GET' && (m = pathname.match(/^\/app\/([\w-]+)$/))) {
    const got = await appDoc(m[1]);
    if (!got) return fail(res, 404, 'no_app', 'No app ' + m[1] + '.');
    const no = await barred(m[1], got.doc); if (no) return fail(res, no.status, no.code, no.message);
    return send(res, 200, got.doc, { 'cache-control': 'private, no-cache' });
  }
  if (req.method === 'GET' && (m = pathname.match(/^\/access\/in\/([\w-]+)$/))) {
    const got = await appDoc(m[1]); const no = await barred(m[1], got?.doc ?? {});
    return no ? fail(res, no.status, no.code, no.message) : send(res, 204, undefined, { 'cache-control': 'private, no-store' });
  }

  // Every record of every kind: the data files plus live designer themes. The kinds about people, members, profiles
  // and rooms (gate.json `kind`) only to people who have signed in; the kinds of rooms themselves (room.mjs PRIVATE,
  // `open`) to nobody, as their people have them from /room. Clients index the links.
  if (route === 'GET /tree/rows') {
    const kind = searchParams.get('kind');
    if (kind && !open(kind)) return fail(res, 404, 'no_kind', 'No such kind.');
    if (kind && !gate.kindsFor(await who(), [kind])) return turnAway();
    const r = await rowsOf(store, searchParams); return r ? send(res, 200, r) : fail(res, 400, 'no_kind', 'Name a kind: /tree/rows?kind=pool.');
  }
  if (route === 'GET /tree/info') {
    const info = (await store.itemInfo()) ?? { items: 0, kinds: [], loadedAt: null };
    if (!gate.stranger(await who())) return send(res, 200, info);
    const kinds = info.kinds.filter((k) => !gate.shut(k.kind));
    return send(res, 200, { ...info, kinds, items: kinds.reduce((n, k) => n + k.count, 0) });
  }
  if (route === 'GET /tree/change') {
    const kind = searchParams.get('kind') || undefined;
    if (kind && !open(kind)) return send(res, 200, { changes: [] });
    if (gate.stranger(await who()) && (!kind || gate.shut(kind))) return turnAway();
    const n = Math.min(200, Math.max(1, Number(searchParams.get('n')) || 50));
    const changes = await store.itemChanges({ kind, id: searchParams.get('id') || undefined, n: kind ? n : n * 10 });
    return send(res, 200, { changes: changes.filter((c) => open(c.kind)).slice(0, n) });
  }
  // What you made, across kinds: the records whose ownerId is you (a profile's projects, rounds, pledges …); nothing
  // for one who has not signed in.
  if (route === 'GET /tree/mine') {
    const u = await who(); const mine = u && !u.guest ? u.id : null;
    const kinds = (searchParams.get('kinds') || '').split(',').map((x) => x.trim()).filter((k) => /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(k) && open(k)).slice(0, 20);
    const got = mine ? await store.itemsOf(kinds) : {};
    return send(res, 200, { me: mine, kinds: Object.fromEntries(kinds.map((k) => [k, (got[k] ?? []).filter((r) => r.ownerId === mine)])) });
  }
  if (route === 'GET /tree') {
    const all = (await store.itemSources()) ?? { sources: [], loadedAt: null };
    const stored = { ...all, sources: all.sources.filter((s) => open(s.kind)) };
    const named = (searchParams.get('kind') || '').split(',').map((x) => x.trim()).filter(Boolean);
    // A kind of rooms asked for is no kind here, for anybody: only rooms named, and the answer is empty.
    const asked = named.filter(open);
    if (named.length && !asked.length) return send(res, 200, treeOf(stored, [], named, narrowOf(searchParams)));
    const kinds = gate.kindsFor(await who(), asked, [...stored.sources.map((x) => x.kind), 'theme']);
    if (!kinds) return turnAway();
    const idmap = (await store.global('items.idmap')) ?? {};
    return send(res, 200, treeOf(stored, [{ kind: 'theme', rows: themeRows(await themes(store), catalog, idmap) }], kinds, narrowOf(searchParams)));
  }
}
