// Work machines: the design machines of the team. A person signed in on Phiogy joins theirs, with no code; an admin
// connects it (their consent, given once) or invited that person beforehand, and from then it keeps its folders in
// sync. Recording is off until it is connected; the person is told what is synced and who reads it, and may leave.
// An admin can see every machine, its folders and its files, and read what was synced.
//
//   admin        POST /machine/enroll            a machine to invite: the person it is for (and a one-time code, if wanted)
//   the person   POST /machine/consent           signed in, joining: the notice they were shown (a code optional) → the key
//   the machine  POST /machine/beat|index|leave, PUT /machine/file     (header x-machine-key)
//   admin        GET /machine, /machine/<id>, /machine/<id>/files, /machine/<id>/file, POST .../folders|recording|sync|revoke
//   admin        GET /machine/<id>/tree|browse (its folders and files, as a library), GET|POST /machine/<id>/peek (previews)
//   the machine  PUT /machine/peek               a preview it was asked for (machine-peek.mjs)
//
// Nothing is pulled unless asked for: once connected, the machine lists its folders (names, sizes and dates, and
// pictures when asked), and only what an admin pulls is sent (once: pulled again for a newer one), or every file of a
// folder whose auto sync an admin turned on (off until they do). Any file can be previewed or downloaded straight from
// the machine without being kept. What is listed, ticked and synced is the admins'. The person keeps one right, to leave.
//
// A file synced is kept by its content, and a path keeps every version of it: a sync adds, it never overwrites.
//
// Everything lives in one folder on the server (PHI_MACHINE_DIR, else <data>/machines):
//   store/<xx>/<sha>        every version of every file, by content
//   <machine id>/latest/    the machine's files as they are now, in their own folders, to open and copy from
//   <machine id>/manifest.json, log.jsonl
//   index.json              the machines
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, linkSync, mkdirSync, readFileSync, renameSync, rmSync, statfsSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { MACHINE_DATA, placeOf, readKept, treeOf, typeOf } from './machine-view.mjs';
import { createPeek, sendFile } from './machine-peek.mjs';

export class MachineError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }
const ID = /^m_[a-f0-9]{12}$/;
const FOLDER = /^[^\\/:*?"<>|\0-\x1f][^:*?"<>|\0-\x1f]{0,199}$/;
const sha = (x) => createHash('sha256').update(x).digest('hex');
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const codeOf = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join('');

/** A path as a machine writes it, made safe to keep: relative, forward slashes, nothing that climbs. */
export function cleanPath(p) {
  const s = String(p ?? '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = s.split('/');
  if (!s || s.length > 400 || parts.some((x) => !x || x === '.' || x === '..' || !FOLDER.test(x)) || /^[A-Za-z]:/.test(s)) throw new MachineError(400, 'bad_path', 'That path cannot be kept.');
  return parts.join('/');
}
/** The folders a machine lists, each with whether it syncs by itself (`auto`): never unless somebody turned it on. */
const folderList = (list) => (Array.isArray(list) ? list : []).slice(0, 40).map((f) => ({ path: cleanPath(f?.path ?? f), label: String(f?.label ?? f?.path ?? f).slice(0, 60), auto: f?.auto === true }));

export function createMachines({ dataDir, env = process.env }) {
  const root = env.PHI_MACHINE_DIR ? env.PHI_MACHINE_DIR : join(dataDir, 'machines'); mkdirSync(join(root, 'store'), { recursive: true });
  const indexFile = join(root, 'index.json');
  const admins = new Set((env.PHI_ADMINS || '').split(',').map((x) => x.trim()).filter(Boolean));
  const MAX = Math.max(1, Number(env.PHI_MACHINE_MAX_MB) || MACHINE_DATA.limit.fileMb) * 1024 * 1024;
  const FOLDERS = (env.PHI_MACHINE_FOLDERS || 'Documents,Downloads,Videos').split(',').map((x) => x.trim()).filter(Boolean);
  const load = () => (existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {});
  const save = (all) => { writeFileSync(indexFile + '.tmp', JSON.stringify(all)); renameSync(indexFile + '.tmp', indexFile); };
  const dir = (id) => { const d = join(root, id); mkdirSync(d, { recursive: true }); return d; };
  const manifestOf = (id) => { const f = join(dir(id), 'manifest.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; };
  const keepManifest = (id, m) => writeFileSync(join(dir(id), 'manifest.json'), JSON.stringify(m));
  /** What a machine says it has, path → size, dates and when it was last told: what the admins pick from. Kept in
   *  memory and written every few seconds, not on every part of a scan (`limit.listingWriteMs`). */
  const listings = new Map(); const writing = new Set();
  const listingOf = (id) => listings.get(id) ?? readKept(join(dir(id), 'listing.json'));
  const keepListing = (id, l) => {
    listings.set(id, l); if (writing.has(id)) return; writing.add(id);
    setTimeout(() => { writing.delete(id); writeFileSync(join(dir(id), 'listing.json'), JSON.stringify(listings.get(id))); }, MACHINE_DATA.limit.listingWriteMs).unref();
  };
  /** Room left on the server's disk past the reserve it always keeps free (data/machine.json `limit.reserveGb`). */
  const room = () => { const s = statfsSync(root); return s.bavail * s.bsize - MACHINE_DATA.limit.reserveGb * 1024 ** 3; };
  const log = (id, who, what, more = {}) => appendFileSync(join(dir(id), 'log.jsonl'), JSON.stringify({ at: Date.now(), who, what, ...more }) + '\n');
  const isAdmin = (u) => !!u && !u.guest && (admins.has(u.id) || admins.has(u.handle));
  /** Whether a file is in a folder of the machine's that syncs by itself. */
  const autoOf = (m, p) => (m.folders ?? []).some((f) => f.auto && (p === f.path || p.startsWith(f.path + '/')));
  /** What the server pulls from a machine: a file asked for (`pick`, until it comes), or one in a folder that syncs by itself. */
  const pullOf = (m) => { const ticked = new Set(m.pick ?? []); return (p) => ticked.has(p) || autoOf(m, p); };
  const pub = (m) => { const { keyHash, codeHash, ...rest } = m; return rest; };
  const need = (all, id) => { const m = ID.test(id) && all[id]; if (!m) throw new MachineError(404, 'no_machine', 'No such machine.'); return m; };
  const blob = (hash) => join(root, 'store', hash.slice(0, 2), hash);
  /** The file as it is now, in the machine's folder: a link to the stored content, or a copy where a link cannot be made. */
  const mirror = (id, p, hash) => {
    const at = join(dir(id), 'latest', ...p.split('/')); mkdirSync(dirname(at), { recursive: true }); rmSync(at, { force: true });
    try { linkSync(blob(hash), at); } catch { copyFileSync(blob(hash), at); }
  };

  /** The machine a key belongs to. */
  function byKey(req) {
    const key = String(req.headers['x-machine-key'] || ''); const all = load(); const h = key ? sha(key) : '';
    const m = Object.values(all).find((x) => x.keyHash === h && x.state === 'active');
    if (!m) throw new MachineError(401, 'no_key', 'This machine is not enrolled.');
    return { all, m };
  }
  const BEHIND = Math.max(1, Number(env.PHI_MACHINE_BEHIND_MIN) || 15) * 60 * 1000;
  /** A machine that should be syncing and has not been heard from, or says it has work waiting or failing. */
  const behind = (m) => m.state === 'active' && m.recording && (Date.now() - (m.lastSeen ?? 0) > BEHIND || (m.status?.pending ?? 0) > 0 || !!m.status?.error);
  const counts = (id, m) => { const mf = manifestOf(id); return { files: Object.keys(mf).length, bytes: Object.values(mf).reduce((n, f) => n + (f.versions.at(-1)?.size ?? 0), 0), behind: behind(m) }; };

  /** A file's body, stored by its content while it arrives (`got` hears how much has come); refused when it grows over the limit. */
  const receive = (req, limit, got = () => {}) => new Promise((ok, no) => {
    const tmp = join(root, 'store', 'in-' + randomBytes(6).toString('hex')); const out = createWriteStream(tmp); const h = createHash('sha256'); let size = 0; let over = false;
    req.on('data', (c) => { size += c.length; if (size > limit) { over = true; return; } h.update(c); out.write(c); got(size); });
    req.on('end', () => out.end(() => { if (over) { rmSync(tmp, { force: true }); return no(new MachineError(413, 'too_large', 'That file is over the limit.')); } ok({ tmp, hash: h.digest('hex'), size }); }));
    req.on('error', (e) => { out.destroy(); rmSync(tmp, { force: true }); no(e); });
  });

  const peeks = createPeek({ root, dir, log });

  /** Routes a machine asks with its key; they need no session. */
  async function keyRoute(route, { req, res, send, readBody, searchParams }) {
    if (!route.startsWith('POST /machine/') && !route.startsWith('PUT /machine/')) return;
    if (route === 'POST /machine/consent' || route === 'POST /machine/enroll') return;
    const { all, m } = byKey(req); const who = 'machine:' + m.id;
    if (route === 'POST /machine/beat') {
      const b = (await readBody(req)) || {};
      m.lastSeen = Date.now(); m.status = b.status && typeof b.status === 'object' ? { pending: Number(b.status.pending) || 0, error: String(b.status.error || '').slice(0, 200), at: Date.now() } : m.status;
      const sync = !!m.syncNow; m.syncNow = false; m.host = String(b.host || m.host || '').slice(0, 80);
      m.found = (Array.isArray(b.found) ? b.found : []).slice(0, 60).map((f) => ({ path: String(f.path).slice(0, 200), files: Number(f.files) || 0 }));
      // THE MACHINE SAYS WHAT FOLDERS IT HAS. The list it scans was seeded before it ever spoke
      // (PHI_MACHINE_FOLDERS - a desktop's names), so a phone, whose folders are DCIM, Movies and
      // Download, scanned three folders it does not have and synced nothing, with no error to show
      // for it. Until an administrator sets the folders themselves (foldersBy, the folders route),
      // the listed folders follow the machine's own report: each folder it found, under its own
      // name, nothing copied (auto stays off) and a name already listed keeping its auto flag. An
      // administrator's word, once given, stands, whatever the machine reports after.
      if (!m.foldersBy && m.found.length) {
        const had = new Map((m.folders || []).map((f) => [f.path, f.auto]));
        m.folders = folderList(m.found.map((f) => ({ path: f.path, auto: had.get(f.path) === true })));
      }
      // While recording, what the admins asked to see before it syncs, and how soon to beat again while they watch.
      const peek = m.recording ? peeks.due(m) : []; const soon = m.recording ? peeks.soon(m) : 0;
      save(all); return send(res, 200, { id: m.id, recording: m.recording, folders: m.folders, sync, peek, ...(soon ? { soon } : {}) });
    }
    if (route === 'POST /machine/recording') throw new MachineError(403, 'admin_only', 'Recording is managed by an administrator.');
    if (route === 'POST /machine/leave') { m.state = 'revoked'; m.recording = false; save(all); log(m.id, m.user?.handle || who, 'left: consent withdrawn'); return send(res, 200, { ok: true }); }
    if (!m.recording) throw new MachineError(409, 'paused', 'Recording is off.');
    if (route === 'POST /machine/index') {
      const b = (await readBody(req)) || {}; const mf = manifestOf(m.id);
      // What is on the machine, kept for the admins to pick from (names, sizes and dates; no content).
      const files = (Array.isArray(b.files) ? b.files : []).slice(0, 2000).filter((f) => { try { cleanPath(f.path); return true; } catch { return false; } });
      const listing = listingOf(m.id); const now = Date.now();
      for (const f of files) listing[cleanPath(f.path)] = { size: Number(f.size) || 0, mtime: Number(f.mtime) || 0, created: Number(f.created) || Number(f.mtime) || 0, seen: now };
      keepListing(m.id, listing);
      // Only what was ticked, or is in a folder that syncs by itself, and has changed since it was last sent.
      // Never past the server's reserve: what would leave less free waits for a later beat.
      const pulls = pullOf(m); let left = room();
      const want = files.filter((f) => {
        const p = cleanPath(f.path); const last = mf[p]?.versions.at(-1); const size = Number(f.size) || 0;
        const fits = size <= MAX && size <= left && pulls(p) && (!last || last.size !== f.size || last.mtime !== f.mtime);
        left -= fits ? size : 0; return fits;
      }).map((f) => cleanPath(f.path));
      m.lastSync = Date.now(); save(all); return send(res, 200, { want });
    }
    if (route === 'PUT /machine/file') {
      const p = cleanPath(searchParams.get('path')); const mtime = Number(searchParams.get('mtime')) || 0;
      // A file nobody asked for is not taken, whatever the machine was told before (an untick, auto sync turned off).
      if (!pullOf(m)(p)) throw new MachineError(409, 'not_asked', 'Nobody asked for that file.');
      const { tmp, hash, size } = await receive(req, MAX);
      const target = blob(hash); mkdirSync(join(root, 'store', hash.slice(0, 2)), { recursive: true });
      if (existsSync(target)) rmSync(tmp, { force: true }); else renameSync(tmp, target);
      const mf = manifestOf(m.id); const last = mf[p]?.versions.at(-1);
      if (!last || last.sha !== hash) { (mf[p] ??= { versions: [] }).versions.push({ sha: hash, size, mtime, at: Date.now() }); keepManifest(m.id, mf); }
      else { last.mtime = mtime; keepManifest(m.id, mf); }
      mirror(m.id, p, hash);
      // Pulled once: it is no longer asked for (read again, a beat or an admin may have changed the index while it came).
      const fresh = load(); if (fresh[m.id]?.pick?.includes(p)) { fresh[m.id].pick = fresh[m.id].pick.filter((x) => x !== p); save(fresh); }
      return send(res, 200, { ok: true, sha: hash, size });
    }
    if (route === 'PUT /machine/peek') {
      const p = cleanPath(searchParams.get('path')); const kind = String(searchParams.get('kind'));
      await peeks.put(req, m, { path: p, kind, mtime: Number(searchParams.get('mtime')) || 0, size: Number(searchParams.get('size')) || 0 }, receive);
      // The index is read again: a beat or an admin may have changed it while the file came.
      const fresh = load(); if (fresh[m.id]) { fresh[m.id].peek = (fresh[m.id].peek ?? []).filter((x) => x.path !== p || x.kind !== kind); save(fresh); }
      return send(res, 200, { ok: true });
    }
  }

  /** Routes of people: the one at a machine consenting, and the admins. */
  async function userRoute(route, { req, res, send, readBody, pathname, searchParams, u }) {
    if (!pathname.startsWith('/machine')) return;
    if (route === 'POST /machine/consent') {
      if (u.guest) throw new MachineError(401, 'sign_in', 'Sign in to consent.');
      const b = (await readBody(req)) || {};
      // The machine this is: the invitation of that code where one is given, else the newest invitation for this person
      // (an admin names them, no code passes hands), else a machine of theirs made now, which the admins then see.
      const all = load(); const code = String(b.code || '').trim().toUpperCase(); const h = sha(code);
      const mine = (x) => x.state === 'invited' && [u.handle, u.id, u.email].filter(Boolean).map((v) => String(v).toLowerCase()).includes(String(x.person || '').toLowerCase());
      const invited = Object.values(all).filter((x) => (code ? x.codeHash === h : mine(x)) && x.state === 'invited').sort((a, c) => c.createdAt - a.createdAt)[0];
      if (code && !invited) throw new MachineError(404, 'bad_code', 'That code is not an open invitation.');
      // The same person on the same machine again (signed out and in): the machine they had, connected as it was, and
      // any older record of it taken off, so the admins see one machine once.
      const host = String(b.host || '').slice(0, 80);
      const same = Object.values(all).filter((x) => x.state === 'active' && x.user?.id === u.id && x.host === host).sort((a, c) => (c.lastSeen ?? 0) - (a.lastSeen ?? 0));
      const again = invited ? undefined : same[0];
      for (const x of same.filter((x) => x !== again)) { Object.assign(x, { state: 'revoked', recording: false }); log(x.id, u.handle || u.id, 'taken off: the same machine joined again'); }
      const m = invited || again || (() => {
        const id = 'm_' + randomBytes(6).toString('hex');
        all[id] = { id, name: String(b.host || 'Work machine').slice(0, 60), state: 'invited', recording: false, person: u.handle || u.id, folders: folderList(FOLDERS), found: [], pick: [], createdAt: Date.now(), createdBy: u.handle || u.id };
        log(id, u.handle || u.id, 'joined by signing in; no invitation');
        return all[id];
      })();
      // It syncs once an administrator connects it: at once where one invited this person, else when one presses
      // Connect on it. The person is told what is synced and who reads it; that notice is kept with the machine.
      const key = randomBytes(24).toString('base64url'); const connected = !!invited || !!again?.connected;
      Object.assign(m, { state: 'active', recording: invited ? true : !!again?.recording, keyHash: sha(key), code: null, codeHash: null, host, user: { id: u.id, name: u.name, handle: u.handle ?? null },
        notice: { at: Date.now(), by: u.id, textHash: sha(String(b.text || '')), text: String(b.text || '').slice(0, 4000) },
        connected: invited ? { at: Date.now(), by: invited.createdBy } : again?.connected ?? null, lastSeen: Date.now() });
      save(all); log(m.id, u.handle || u.id, connected ? 'joined; connected by its invitation, recording on' : 'joined; waiting for an administrator to connect it', { folders: m.folders.map((f) => f.path) });
      return send(res, 200, { id: m.id, name: m.name, key, folders: m.folders, recording: m.recording });
    }
    if (!isAdmin(u)) throw new MachineError(403, 'admin_only', 'Administrators only.');
    if (route === 'POST /machine/enroll') {
      const b = (await readBody(req)) || {}; const all = load(); const id = 'm_' + randomBytes(6).toString('hex'); const code = codeOf();
      // The person it is for: their handle or email; when they sign in on Phiogy and consent, it is theirs, no code.
      const person = String(b.person || b.name || '').trim().replace(/^@/, '').slice(0, 80);
      // Folders named at enrolling are an administrator's word too: they stand, and the machine's own report never reshapes them.
      all[id] = { id, name: String(b.name || 'Work machine').slice(0, 60), state: 'invited', recording: false, person, code, codeHash: sha(code), folders: folderList(b.folders ?? FOLDERS), ...(b.folders ? { foldersBy: u.handle || u.id } : {}), found: [], pick: [], createdAt: Date.now(), createdBy: u.handle || u.id };
      save(all); log(id, u.handle || u.id, 'enrolled; invitation issued', { person });
      return send(res, 201, { id, code, person, folders: all[id].folders });
    }
    // With the slash too: the page asks /machine/, which the web server passes on as it is (no redirect).
    if (route === 'GET /machine' || route === 'GET /machine/') return send(res, 200, { machines: Object.values(load()).map((m) => ({ ...pub(m), ...counts(m.id, m) })) });
    const m = pathname.match(/^\/machine\/(m_[a-f0-9]{12})(?:\/(files|file|folders|recording|sync|code|revoke|listing|pull|tree|browse|peek))?$/); if (!m) return;
    const all = load(); const one = need(all, m[1]); const who = u.handle || u.id;
    if (!m[2] && req.method === 'GET') return send(res, 200, { ...pub(one), ...counts(one.id, one), log: readLog(one.id) });
    if (m[2] === 'files' && req.method === 'GET') {
      log(one.id, who, 'listed files');
      return send(res, 200, { files: Object.entries(manifestOf(one.id)).map(([path, f]) => ({ path, versions: f.versions.map(({ sha: s, size, mtime, at }) => ({ sha: s, size, mtime, at })) })).sort((a, b) => a.path.localeCompare(b.path)) });
    }
    // What is on the machine, newest made first, with whether each is ticked, in a folder that syncs by itself, and synced.
    if (m[2] === 'listing' && req.method === 'GET') {
      const mf = manifestOf(one.id); const ticked = new Set(one.pick ?? []);
      const files = Object.entries(listingOf(one.id)).map(([path, f]) => ({ path, ...f, picked: ticked.has(path), auto: autoOf(one, path), synced: !!mf[path] })).sort((a, b) => b.created - a.created || a.path.localeCompare(b.path));
      return send(res, 200, { files });
    }
    if (m[2] === 'file' && req.method === 'GET') {
      const p = cleanPath(searchParams.get('path')); const f = manifestOf(one.id)[p]; if (!f) throw new MachineError(404, 'no_file', 'No such file.');
      const v = f.versions.find((x) => x.sha === searchParams.get('v')) ?? f.versions.at(-1); const file = blob(v.sha);
      if (!existsSync(file)) throw new MachineError(404, 'gone', 'That version is gone.');
      // `inline` is the page showing or playing it (a player asks again for each range: only its first is logged).
      const inline = searchParams.get('inline') === '1';
      if (!inline || !req.headers.range?.match(/^bytes=[1-9]/)) log(one.id, who, inline ? 'viewed' : 'downloaded', { path: p, sha: v.sha });
      sendFile(req, res, file, { type: inline ? typeOf(p) : 'application/octet-stream', name: p.split('/').at(-1), inline }); return;
    }
    // The machine as a library: its folders, and one folder's folders and files with how each stands. Looking keeps it
    // beating soon, so previews asked for come while the page is open.
    if (m[2] === 'tree' && req.method === 'GET') return send(res, 200, { folders: treeOf(listingOf(one.id)) });
    if (m[2] === 'browse' && req.method === 'GET') {
      const listing = listingOf(one.id); const mf = manifestOf(one.id); const ticked = new Set(one.pick ?? []);
      const state = (path) => ({ picked: ticked.has(path) || autoOf(one, path), auto: autoOf(one, path), synced: !!mf[path], versions: mf[path]?.versions.length ?? 0, ...peeks.stateOf(one, path, listing[path]?.mtime) });
      peeks.watch(one); save(all);
      const ask = (k, or = '') => String(searchParams.get(k) ?? or);
      return send(res, 200, placeOf(listing, { under: ask('under'), find: ask('find'), sort: ask('sort', 'new'), kind: ask('kind'), from: Number(ask('from')) || 0, count: Number(ask('count')) || 0, state }));
    }
    if (m[2] === 'peek' && req.method === 'GET') {
      const p = cleanPath(searchParams.get('path')); const kind = String(searchParams.get('kind') || 'thumb');
      if (peeks.serve(req, res, one, p, kind, who, searchParams.get('download') === '1')) return;
      return send(res, 404, { error: 'no_preview', ...peeks.stateOf(one, p, listingOf(one.id)[p]?.mtime) });
    }
    if (req.method !== 'POST') return;
    const b = (await readBody(req)) || {};
    if (m[2] === 'peek') {
      const listing = listingOf(one.id); const kind = String(b.kind || 'thumb');
      const paths = (Array.isArray(b.paths) ? b.paths : []).map(String).filter((p) => listing[p]).slice(0, MACHINE_DATA.limit.peekQueue);
      const asked = peeks.ask(one, paths, kind, (p) => listing[p]?.mtime); save(all);
      if (kind === 'file' && asked.length) log(one.id, who, 'asked to preview', { path: asked[0] });
      return send(res, 200, { asked: asked.length });
    }
    if (m[2] === 'folders') {
      one.folders = folderList(b.folders); one.foldersBy = who; one.syncNow = true; save(all);
      log(one.id, who, 'folders set', { folders: one.folders.map((f) => f.path), auto: one.folders.filter((f) => f.auto).map((f) => f.path) }); return send(res, 200, { folders: one.folders });
    }
    if (m[2] === 'recording') {
      if (one.state !== 'active') throw new MachineError(409, 'not_active', 'That machine has not consented.');
      // The first time it is turned on is the administrator connecting it: their consent, once, kept.
      const first = !!b.on && !one.connected; if (first) one.connected = { at: Date.now(), by: who };
      one.recording = !!b.on; save(all); log(one.id, who, first ? 'connected (consent given by an admin); recording on' : one.recording ? 'recording on (by an admin)' : 'recording off (by an admin)'); return send(res, 200, { recording: one.recording });
    }
    // A new code for an invitation not yet used (the old one stops working); none once the person has consented.
    if (m[2] === 'code') {
      if (one.state !== 'invited') throw new MachineError(409, 'not_invited', 'That machine has already consented.');
      const code = codeOf(); Object.assign(one, { code, codeHash: sha(code) }); save(all); log(one.id, who, 'new invitation code');
      return send(res, 200, { code });
    }
    // Files an admin pulls (or calls off with `on: false`): each is sent once, and the machine syncs on its next beat.
    if (m[2] === 'pull') {
      const listing = listingOf(one.id); const paths = (Array.isArray(b.paths) ? b.paths : []).map(String).filter((p) => listing[p]);
      const queue = new Set(one.pick ?? []); for (const p of paths) { if (b.on === false) queue.delete(p); else queue.add(p); }
      one.pick = [...queue].slice(0, 20000); one.syncNow = true;
      save(all); log(one.id, who, b.on === false ? 'pull called off' : 'pulled', { count: paths.length, ...(paths.length === 1 ? { path: paths[0] } : {}) }); return send(res, 200, { pick: one.pick });
    }
    if (m[2] === 'sync') {
      if (one.state !== 'active' || !one.recording) throw new MachineError(409, 'not_recording', 'That machine is not recording.');
      one.syncNow = true; save(all); log(one.id, who, 'sync asked for now'); return send(res, 200, { ok: true });
    }
    if (m[2] === 'revoke') { one.state = 'revoked'; one.recording = false; save(all); log(one.id, who, 'revoked'); return send(res, 200, { ok: true }); }
  }
  const readLog = (id) => { const f = join(dir(id), 'log.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).slice(-200).map((l) => JSON.parse(l)).reverse() : []; };
  return { isAdmin, keyRoute, userRoute };
}
