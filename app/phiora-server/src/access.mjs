// Who is in. Phiegg is joined by an invitation, or by a request an administrator approves, and only people who are in
// may download its apps. Every account made before `since` (data/access.json) was in already and stays in. Phione is
// where the administrators read the requests, let people in and invite them; phiogy.com/download is where a person
// asks, and downloads once they are in.
//
//   anyone signed in  GET /access                 how they stand (in, asked, refused, not yet) and what they may download
//                     POST /access/request        ask to join, with a note
//                     GET /download/<name>        a download, for people who are in
//   anyone            GET /access/in/<app>        204 where they may have that app (`refusal`), else 401 or 403: what
//                                                 nginx asks before it serves a members' app's data files (server.mjs)
//   admin             GET /access/people          the requests, the decisions and the invitations
//                     POST /access/decide         let a person in, or not: { id, state: 'in' | 'refused' }
//                     POST /access/invite         invite a handle or an email: in as soon as that account is read
//
// Kept in one folder (PHI_ACCESS_DIR, else <data>/access): people.json (each decision, by account) and log.jsonl.
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { joinMail, templates } from './mail.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const ACCESS_DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'access.json'), 'utf8'));
const WORD = ACCESS_DATA.refuse;
const low = (x) => String(x ?? '').trim().replace(/^@/, '').toLowerCase();
const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);

export function createAccess({ dataDir, env = process.env, store, mailer, isAdmin }) {
  const root = env.PHI_ACCESS_DIR || join(dataDir, 'access'); mkdirSync(root, { recursive: true });
  const downloads = env.PHI_DOWNLOAD_DIR || join(dataDir, 'downloads');
  const since = Number(env.PHI_ACCESS_SINCE) || ACCESS_DATA.since;
  const file = join(root, 'people.json');
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { people: {}, invites: [] });
  const save = (all) => { writeFileSync(file + '.tmp', JSON.stringify(all)); renameSync(file + '.tmp', file); };
  const log = (who, what, more = {}) => appendFileSync(join(root, 'log.jsonl'), JSON.stringify({ at: Date.now(), who, what, ...more }) + '\n');
  const readLog = () => { const f = join(root, 'log.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).slice(-200).map((l) => JSON.parse(l)).reverse() : []; };
  const card = (u) => ({ id: u.id, name: u.name, handle: u.handle ?? null, email: u.email ?? null });
  const refuse = (send, res, status, code) => send(res, status, { error: code, message: WORD[code] });

  /** Tell a person let in where to download, by mail where they gave an address (the mail may only be queued). */
  async function tell(person) {
    if (!person.email) return;
    const values = { app: templates(env).app ?? 'Phiogy', name: person.name || person.handle || '', email: person.email, link: ACCESS_DATA.link };
    try { await mailer.send({ to: person.email, subject: ACCESS_DATA.mail.subject, text: fill(ACCESS_DATA.mail.text, values), look: ACCESS_DATA.mail.look, values }); log('phiora', 'mailed the download', { person: person.handle || person.id }); }
    catch (e) { log('phiora', 'mail failed', { person: person.handle || person.id, why: String(e?.message || e).slice(0, 200) }); }
  }

  /** How a person stands: in, asked, refused, not yet (`none`), or a guest. An invitation naming their handle or email
   *  lets them in the first time they are read; an account made before `since` is in; an administrator is in. */
  async function stateOf(u, all = load()) {
    if (!u || u.guest) return { state: 'guest' };
    if (isAdmin(u)) return { state: 'in', via: 'admin' };
    const had = all.people[u.id];
    if (had) return had;
    const invite = all.invites.find((x) => !x.used && [u.handle, u.email].filter(Boolean).map(low).includes(x.who));
    if (invite) {
      invite.used = { id: u.id, at: Date.now() };
      all.people[u.id] = { ...card(u), state: 'in', at: Date.now(), by: invite.by, via: 'invite' };
      save(all); log(u.handle || u.id, 'in by invitation', { by: invite.by }); await tell(all.people[u.id]);
      return all.people[u.id];
    }
    return (u.registeredAt ?? u.createdAt ?? 0) < since ? { state: 'in', via: 'before' } : { state: 'none' };
  }

  async function route(route, { req, res, send, readBody, pathname, u }) {
    if (route === 'GET /access') {
      const s = await stateOf(u);
      return send(res, 200, { ...s, downloads: s.state === 'in' ? Object.entries(ACCESS_DATA.download).map(([name, label]) => ({ name, label })) : [] });
    }
    if (route === 'POST /access/request') {
      if (!u || u.guest) return refuse(send, res, 401, 'sign_in');
      const all = load(); const s = await stateOf(u, all);
      if (s.state !== 'none') return send(res, 200, s);
      const b = (await readBody(req)) || {};
      all.people[u.id] = { ...card(u), state: 'asked', at: Date.now(), note: String(b.note || '').slice(0, ACCESS_DATA.limit.note) };
      save(all); log(u.handle || u.id, 'asked to join'); return send(res, 200, all.people[u.id]);
    }
    const got = pathname.match(/^\/download\/([\w.-]+)$/);
    if (got && req.method === 'GET') {
      const name = got[1]; const at = join(downloads, name);
      if (!ACCESS_DATA.download[name] || !existsSync(at)) return refuse(send, res, 404, 'no_file');
      if (!u || u.guest) return refuse(send, res, 401, 'sign_in');
      const s = await stateOf(u); if (s.state !== 'in') return refuse(send, res, 403, s.state === 'refused' ? 'denied' : 'not_in');
      log(u.handle || u.id, 'downloaded', { name });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': statSync(at).size, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store' });
      createReadStream(at).pipe(res); return;
    }
    if (!pathname.startsWith('/access/')) return;
    if (!isAdmin(u)) return refuse(send, res, 403, 'admin_only');
    if (route === 'GET /access/people') {
      const all = load(); const most = ACCESS_DATA.limit.list;
      return send(res, 200, { people: Object.values(all.people).sort((a, b) => b.at - a.at).slice(0, most), invites: all.invites.slice().reverse().slice(0, most), since, log: readLog() });
    }
    const b = (await readBody(req)) || {}; const all = load(); const who = u.handle || u.id;
    if (route === 'POST /access/decide') {
      const known = all.people[b.id] ?? (b.id ? await store.user(String(b.id)) : null);
      if (!known || known.guest) return refuse(send, res, 404, 'no_person');
      const state = b.state === 'in' ? 'in' : 'refused';
      all.people[known.id] = { ...card(known), ...(all.people[known.id]?.note ? { note: all.people[known.id].note } : {}), state, at: Date.now(), by: who };
      save(all); log(who, state === 'in' ? 'let in' : 'refused', { person: known.handle || known.id });
      if (state === 'in') await tell(all.people[known.id]);
      return send(res, 200, all.people[known.id]);
    }
    if (route === 'POST /access/invite') {
      const name = low(b.who); if (!name) return refuse(send, res, 400, 'who');
      // An account of that handle or email already is in at once; else the invitation waits for one.
      const id = name.includes('@') ? await store.emailOwner(name) : await store.handleOwner(name);
      const person = id ? await store.user(id) : null;
      all.invites.push({ who: name, by: who, at: Date.now(), ...(person ? { used: { id: person.id, at: Date.now() } } : {}) });
      if (person) all.people[person.id] = { ...card(person), state: 'in', at: Date.now(), by: who, via: 'invite' };
      save(all); log(who, 'invited', { who: name });
      if (person) await tell(all.people[person.id]);
      // An address with no account yet is told it is invited; the invitation waits for it (a handle has no address).
      if (!person && name.includes('@')) {
        try { await mailer.send(joinMail(name, u.name || who, ACCESS_DATA.link)); log('phiora', 'mailed the invitation', { who: name }); }
        catch (e) { log('phiora', 'mail failed', { who: name, why: String(e?.message || e).slice(0, 200) }); }
      }
      return send(res, 200, { ok: true, in: !!person });
    }
  }

  /** Why a person may not have an app, or null when they may. An app whose document says it is for members
   *  (`members: true`, written in its config like any of its props) is for people who are in, as a download is; any
   *  other app is anyone's. */
  async function refusal(u, doc) {
    if (!doc?.members) return null;
    if (!u || u.guest) return { status: 401, code: 'sign_in', message: WORD.sign_in };
    const s = await stateOf(u);
    if (s.state === 'in') return null;
    return { status: 403, code: s.state === 'refused' ? 'denied' : 'members', message: WORD[s.state === 'refused' ? 'denied' : 'members'] };
  }

  return { route, stateOf, refusal };
}
