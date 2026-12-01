// The JSON-files backend of Phiora's store (store.mjs): one JSON document per user and small index files, written
// atomically through a temporary file; PHI_STORE=json, for the tests and a run with no database at hand.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { sha, cleanSources, groupRows, countKinds, canon, SOURCED, MAX_CHANGES } from './store.mjs';

export function jsonStore(dir) {
  mkdirSync(join(dir, 'users'), { recursive: true });
  const usersDir = join(dir, 'users');
  const read = (f, d) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : d);
  const atomic = (file, value) => { const tmp = file + '.' + randomBytes(4).toString('hex') + '.tmp'; writeFileSync(tmp, JSON.stringify(value)); renameSync(tmp, file); };
  const save = (f, v) => atomic(join(dir, f), v);
  const userFile = (id) => join(usersDir, id.replace(/[^\w.-]/g, '_') + '.json');
  const cache = new Map();
  const sessions = read('sessions.json', {}); const handles = read('handles.json', {}); const emails = read('emails.json', {}); const tokens = read('tokens.json', {});
  const sweep = () => { const now = Date.now(); for (const [k, t] of Object.entries(tokens)) if (t.expires < now) delete tokens[k]; };

  const user = (id) => {
    if (cache.has(id)) return cache.get(id);
    const f = userFile(id); const u = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
    if (u) cache.set(id, u); return u;
  };
  const saveUser = (u) => { cache.set(u.id, u); atomic(userFile(u.id), u); return u; };
  // Shared documents that belong to no one user (item themes from designers, …).
  mkdirSync(join(dir, 'globals'), { recursive: true });
  const globalFile = (name) => join(dir, 'globals', name.replace(/[^\w.-]/g, '_') + '.json');
  const globals = new Map();
  const global = (name) => { if (globals.has(name)) return globals.get(name); const f = globalFile(name); const v = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined; globals.set(name, v); return v; };
  const saveGlobal = (name, v) => { globals.set(name, v); atomic(globalFile(name), v); return v; };
  // Items: one document ({ order, entries }), its meta and the change log, all globals.
  const entriesOf = () => global('items') ?? { order: [], entries: [] };
  const liveOf = (es) => es.filter((e) => !e.deleted);
  const writeSet = (d, extra = {}) => {
    saveGlobal('items', d);
    const info = { ...(global('items.meta') ?? {}), ...extra, items: liveOf(d.entries).length, kinds: countKinds(d.order, liveOf(d.entries)) };
    saveGlobal('items.meta', info);
    return info;
  };
  const logChange = (c) => saveGlobal('items.changes', [{ seq: (global('items.changes')?.[0]?.seq ?? 0) + 1, ...c }, ...(global('items.changes') ?? [])].slice(0, MAX_CHANGES));
  const items = {
    putItems: (sources, stamp) => {
      const c = cleanSources(sources); const old = entriesOf();
      const kept = old.entries.filter((e) => e.origin !== 'file' || e.edited);
      const keys = new Set(kept.map((e) => e.kind + ' ' + e.id));
      const fresh = c.rows.filter(([k, r]) => !keys.has(k + ' ' + r.id)).map(([kind, doc]) => ({ kind, id: doc.id, doc, origin: 'file', edited: false, deleted: false }));
      const order = [...c.kinds, ...old.order.filter((k) => !c.kinds.includes(k))];
      const info = writeSet({ order, entries: [...fresh, ...kept] }, { stamp, loadedAt: Date.now() });
      return { items: info.items, kinds: info.kinds, skipped: c.skipped, kept: kept.length };
    },
    itemSources: () => { if (!global('items.meta')) return null; const d = entriesOf(); return { sources: groupRows(d.order, liveOf(d.entries).map((e) => [e.kind, e.doc])), loadedAt: global('items.meta')?.loadedAt ?? null }; },
    itemStamp: () => global('items.meta')?.stamp ?? null,
    itemInfo: () => global('items.meta') ?? null,
    getItem: (kind, id) => { const e = entriesOf().entries.find((x) => x.kind === kind && x.id === id && !x.deleted); return e ? { doc: e.doc, origin: e.origin, edited: !!e.edited, owner: e.owner ?? null, updatedAt: e.updatedAt ?? null, updatedBy: e.updatedBy ?? null } : null; },
    saveItem: (kind, id, doc, m, change) => {
      const d = entriesOf(); const i = d.entries.findIndex((x) => x.kind === kind && x.id === id);
      const prev = i >= 0 ? d.entries[i] : null;
      const e = { kind, id, doc, origin: prev?.origin ?? m.origin ?? 'api', edited: prev ? true : m.origin !== 'file', deleted: false, owner: prev?.owner ?? m.owner ?? null, updatedAt: Date.now(), updatedBy: m.by ?? null };
      if (i >= 0) d.entries[i] = e; else d.entries.push(e);
      if (!d.order.includes(kind)) d.order.push(kind);
      writeSet(d); logChange({ kind, id, at: e.updatedAt, ...change });
    },
    importItems: (kind, rows, m, change) => {
      const d = entriesOf(); const at = new Map(d.entries.map((e, i) => [e.kind + ' ' + e.id, i]));
      let written = 0, same = 0, gone = 0; const now = Date.now();
      for (const doc of rows) {
        const i = at.get(kind + ' ' + doc.id); const prev = i == null ? null : d.entries[i];
        // A record someone deleted stays deleted; an import does not bring it back.
        if (prev?.deleted) { gone++; continue; }
        if (prev && canon(prev.doc) === canon(doc)) { same++; continue; }
        const e = { kind, id: doc.id, doc, origin: prev?.origin ?? m.origin ?? 'import', edited: true, deleted: false, owner: prev?.owner ?? m.owner ?? null, updatedAt: now, updatedBy: m.by ?? null };
        if (prev) d.entries[i] = e; else { at.set(kind + ' ' + doc.id, d.entries.length); d.entries.push(e); }
        written++;
      }
      if (written) {
        if (!d.order.includes(kind)) d.order.push(kind);
        writeSet(d); logChange({ kind, id: change.id ?? '*', at: now, ...change });
      }
      return { written, same, gone };
    },
    removeItem: (kind, id, m, change) => {
      const d = entriesOf(); const i = d.entries.findIndex((x) => x.kind === kind && x.id === id); if (i < 0) return;
      if (SOURCED.has(d.entries[i].origin)) d.entries[i] = { ...d.entries[i], deleted: true, edited: true, updatedAt: Date.now(), updatedBy: m.by ?? null };
      else d.entries.splice(i, 1);
      writeSet(d); logChange({ kind, id, at: Date.now(), ...change });
    },
    itemChanges: ({ kind, id, n = 50 } = {}) => (global('items.changes') ?? []).filter((c) => (!kind || c.kind === kind) && (!id || c.id === id)).slice(0, n),
  };
  return {
    kind: 'json',
    global, saveGlobal, ...items,
    user, saveUser,
    createUser: (fields) => saveUser({ docs: {}, createdAt: Date.now(), ...fields }),
    session: (sid) => sessions[sid],
    newSession: (userId, ua = '') => { const sid = randomBytes(24).toString('base64url'); const now = Date.now(); sessions[sid] = { userId, at: now, created: now, ua: ua.slice(0, 200) }; save('sessions.json', sessions); return sid; },
    setSessionUser: (sid, userId, ua) => { const now = Date.now(); sessions[sid] = { userId, at: now, created: now, ua: (ua ?? sessions[sid]?.ua ?? '').slice(0, 200) }; save('sessions.json', sessions); },
    touchSession: (sid, ua) => { const x = sessions[sid]; if (x) { x.at = Date.now(); if (ua) x.ua = ua.slice(0, 200); save('sessions.json', sessions); } },
    userSessions: (userId) => Object.entries(sessions).filter(([, x]) => x.userId === userId).map(([sid, x]) => ({ sid, at: x.at, created: x.created ?? x.at, ua: x.ua ?? '' })),
    sweepSessions: (idleBefore) => { let n = 0; for (const [sid, x] of Object.entries(sessions)) if (x.at < idleBefore) { delete sessions[sid]; n++; } if (n) save('sessions.json', sessions); return n; },
    deleteUser: (id) => {
      cache.delete(id); try { renameSync(userFile(id), userFile(id) + '.deleted-' + Date.now()); } catch { /* already gone */ }
      for (const [h, uid] of Object.entries(handles)) if (uid === id) delete handles[h];
      for (const [e, uid] of Object.entries(emails)) if (uid === id) delete emails[e];
      for (const [k, t] of Object.entries(tokens)) if (t.userId === id) delete tokens[k];
      for (const [sid, x] of Object.entries(sessions)) if (x.userId === id) delete sessions[sid];
      save('handles.json', handles); save('emails.json', emails); save('tokens.json', tokens); save('sessions.json', sessions);
    },
    dropSession: (sid) => { delete sessions[sid]; save('sessions.json', sessions); },
    dropUserSessions: (userId, keep) => { for (const [sid, s] of Object.entries(sessions)) if (s.userId === userId && sid !== keep) delete sessions[sid]; save('sessions.json', sessions); },
    handleOwner: (handle) => handles[handle],
    claimHandle: (handle, userId) => { handles[handle] = userId; save('handles.json', handles); },
    emailOwner: (email) => emails[email],
    claimEmail: (email, userId) => { for (const [e, id] of Object.entries(emails)) if (id === userId) delete emails[e]; if (email) emails[email] = userId; save('emails.json', emails); },
    /** One-time tokens (verify, reset): stored hashed, expire on their own. */
    putToken: (kindName, token, userId, data, ttlMs) => { sweep(); tokens[kindName + ':' + sha(token)] = { userId, data: data ?? null, expires: Date.now() + ttlMs }; save('tokens.json', tokens); },
    takeToken: (kindName, token) => { sweep(); const k = kindName + ':' + sha(token); const t = tokens[k]; if (!t) return null; delete tokens[k]; save('tokens.json', tokens); return t; },
    dropTokens: (kindName, userId) => { for (const [k, t] of Object.entries(tokens)) if (k.startsWith(kindName + ':') && t.userId === userId) delete tokens[k]; save('tokens.json', tokens); },
    close: () => {},
  };
}
