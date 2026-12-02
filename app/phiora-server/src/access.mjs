// Who is in. Every app on invitation (the kit's gate.json) is for people who are in: an administrator, or a person let
// in by an invitation code. Signing up is asking: a new account asks at once, is told its request came, and the house
// (data/access.json `admin`) is mailed a page to approve or reject it. Approving (on that page, on Phione's Access, or
// by the lottery's draw) mails the person an invitation code that works for some days (`invite`); used, they are in;
// not used in time, they are asking again. Rejecting tells nobody. Nobody is in by being signed in, or by the date
// their account was made.
//
//   anyone signed in  GET /access                 how they stand (in, asked, invited, refused) and what they may download
//                     POST /access/request        ask to join, with a note (a new account has asked already)
//                     POST /access/redeem         the invitation code mailed: { code }
//                     GET /download/<name>        a download, for people who are in
//   anyone            GET /access/review/<token>  the request a review link names (the link is the key)
//                     POST /access/review         approve or reject it: { token, decision: 'approve' | 'reject' }
//                     GET /access/in/<app>        204 where they may have that app (`refusal`), else 401 or 403
//   admin             GET /access/people          the requests, the decisions, the invitations and the lottery
//                     POST /access/decide         let a person in (an invitation code) or not: { id, state }
//                     POST /access/invite         invite a handle or an email: in as soon as that account is read
//                     POST /access/draw           draw now: the lottery invites its count of the people asking
//
// Kept in one folder (PHI_ACCESS_DIR, else <data>/access): people.json (each standing, by account) and log.jsonl.
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeOf, same, tokenOf } from './invitation.mjs';
import { drawFrom, nextDraw } from './lottery.mjs';
import { joinMail, mailOf, templates } from './mail.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const ACCESS_DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'access.json'), 'utf8'));
const WORD = ACCESS_DATA.refuse;
const DAY = 24 * 3600 * 1000;
const low = (x) => String(x ?? '').trim().replace(/^@/, '').toLowerCase();
const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (all, key) => values[key] ?? all);

export function createAccess({ dataDir, env = process.env, store, mailer, isAdmin }) {
  const root = env.PHI_ACCESS_DIR || join(dataDir, 'access'); mkdirSync(root, { recursive: true });
  const downloads = env.PHI_DOWNLOAD_DIR || join(dataDir, 'downloads');
  const file = join(root, 'people.json');
  const load = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { people: {}, invites: [] });
  const save = (all) => { writeFileSync(file + '.tmp', JSON.stringify(all)); renameSync(file + '.tmp', file); };
  const log = (who, what, more = {}) => appendFileSync(join(root, 'log.jsonl'), JSON.stringify({ at: Date.now(), who, what, ...more }) + '\n');
  const readLog = () => { const f = join(root, 'log.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).slice(-200).map((l) => JSON.parse(l)).reverse() : []; };
  const card = (u) => ({ id: u.id, name: u.name, handle: u.handle ?? null, email: u.email ?? null });
  const LOT = ACCESS_DATA.lottery;
  const lot = (all = load()) => ({ next: nextDraw(all.lottery?.last, LOT.every), count: LOT.count });
  const refuse = (send, res, status, code) => send(res, status, { error: code, message: WORD[code] });
  const app = () => templates(env).app ?? 'Phiogy';
  /** What a person's standing says to them: never their code or the review key. */
  const shown = (p) => { const { code, review, ...rest } = p; return rest; };

  /** Mail a letter of data/mail.json; a letter that cannot go is logged, and changes nothing. */
  async function letter(name, to, values) {
    if (!to) return;
    try { await mailer.send(mailOf(name, to, { app: app(), ...values })); log('phiora', 'mailed ' + name, { to: to.replace(/^(.).*@/, '$1…@') }); }
    catch (e) { log('phiora', 'mail failed', { letter: name, why: String(e?.message || e).slice(0, 200) }); }
  }
  /** Tell a person let in where to download (the you-are-in letter). */
  async function tell(person) {
    if (!person.email) return;
    const values = { app: app(), name: person.name || person.handle || '', email: person.email, link: ACCESS_DATA.link };
    try { await mailer.send({ to: person.email, subject: ACCESS_DATA.mail.subject, text: fill(ACCESS_DATA.mail.text, values), look: ACCESS_DATA.mail.look, values }); log('phiora', 'mailed the download', { person: person.handle || person.id }); }
    catch (e) { log('phiora', 'mail failed', { person: person.handle || person.id, why: String(e?.message || e).slice(0, 200) }); }
  }

  /** A person asks: kept as asking, with a key for the review page; they are told their request came, and the house is
   *  mailed the page to approve or reject it, at the same time. */
  async function ask(all, u, via, note = '') {
    const review = tokenOf();
    all.people[u.id] = { ...card(u), state: 'asked', at: Date.now(), via, note: String(note).slice(0, ACCESS_DATA.limit.note), review: { token: review, until: Date.now() + ACCESS_DATA.review.days * DAY } };
    save(all); log(u.handle || u.id, 'asked to join', { via });
    const p = all.people[u.id]; const name = p.name || p.handle || '';
    await Promise.all([
      letter('asked', p.email, { name }),
      ...ACCESS_DATA.admin.to.map((to) => letter('review', to, { name, email: p.email || '-', handle: p.handle || '-', link: fill(ACCESS_DATA.review.link, { token: review }) })),
    ]);
    return p;
  }

  /** Approve a person: an invitation code mailed to them, working for `invite.days`; `by` approved, `via` how. */
  async function invite(all, p, by, via) {
    const code = codeOf(ACCESS_DATA.invite.digits);
    all.people[p.id] = { ...p, state: 'invited', at: Date.now(), by, via, code, until: Date.now() + ACCESS_DATA.invite.days * DAY, review: undefined };
    save(all); log(by, 'invited', { person: p.handle || p.id, via });
    await letter('invited', p.email, { name: p.name || p.handle || '', code, days: String(ACCESS_DATA.invite.days), link: ACCESS_DATA.invite.link });
    return all.people[p.id];
  }

  /** How a person stands: in, asked, invited, refused, or a guest. An administrator is in; an invitation naming their
   *  handle or email lets them in the first time they are read; an invitation code not used in time puts them back
   *  to asking; anyone else signed in has asked (signing up is asking). */
  async function stateOf(u, all = load()) {
    if (!u || u.guest) return { state: 'guest' };
    if (isAdmin(u)) return { state: 'in', via: 'admin' };
    const had = all.people[u.id];
    if (had?.state === 'invited' && had.until < Date.now()) {
      all.people[u.id] = { ...had, state: 'asked', at: Date.now(), via: 'lapsed', code: undefined, until: undefined };
      save(all); log(u.handle || u.id, 'invitation lapsed'); return all.people[u.id];
    }
    if (had) return had;
    const named = all.invites.find((x) => !x.used && [u.handle, u.email].filter(Boolean).map(low).includes(x.who));
    if (named) {
      named.used = { id: u.id, at: Date.now() };
      all.people[u.id] = { ...card(u), state: 'in', at: Date.now(), by: named.by, via: 'invite' };
      save(all); log(u.handle || u.id, 'in by invitation', { by: named.by }); await tell(all.people[u.id]);
      return all.people[u.id];
    }
    return ask(all, u, 'signup');
  }

  /** The lottery: its count of the people asking, at random, each invited; `by` drew (the clock or an administrator). */
  async function draw(by = 'lottery') {
    const all = load(); const won = drawFrom(Object.values(all.people), LOT.count);
    for (const p of won) await invite(all, p, by, 'lottery');
    all.lottery = { last: Date.now(), drawn: won.length }; save(all); log(by, 'drew', { drawn: won.length });
    return { drawn: won.length, ...lot(all) };
  }
  { const all = load(); if (!all.lottery) { all.lottery = { last: Date.now(), drawn: 0 }; save(all); } }
  const clock = setInterval(() => { if (Date.now() >= lot().next) void draw().catch((e) => log('phiora', 'draw failed', { why: String(e?.message || e).slice(0, 200) })); }, LOT.check * 60 * 1000);
  clock.unref?.();

  /** The request a review key names, while it works. */
  const reviewed = (all, token) => Object.values(all.people).find((p) => p.review && same(p.review.token, token) && p.review.until >= Date.now());

  async function route(route, { req, res, send, readBody, pathname, u }) {
    if (route === 'GET /access') {
      const s = await stateOf(u);
      return send(res, 200, { ...shown(s), lottery: lot(), downloads: s.state === 'in' ? Object.entries(ACCESS_DATA.download).map(([name, label]) => ({ name, label })) : [] });
    }
    if (route === 'POST /access/request') {
      if (!u || u.guest) return refuse(send, res, 401, 'sign_in');
      const all = load(); const s = await stateOf(u, all);
      const b = (await readBody(req)) || {};
      if (s.state === 'asked' && b.note) { all.people[u.id] = { ...all.people[u.id], note: String(b.note).slice(0, ACCESS_DATA.limit.note) }; save(all); }
      return send(res, 200, shown(all.people[u.id] ?? s));
    }
    if (route === 'POST /access/redeem') {
      if (!u || u.guest) return refuse(send, res, 401, 'sign_in');
      const all = load(); const s = await stateOf(u, all); const b = (await readBody(req)) || {};
      const typed = String(b.code ?? '').replace(/\D/g, '');
      if (s.state !== 'invited' || !same(s.code, typed)) return refuse(send, res, 400, 'code');
      all.people[u.id] = { ...s, state: 'in', at: Date.now(), code: undefined, until: undefined };
      save(all); log(u.handle || u.id, 'in by code', { via: s.via }); await tell(all.people[u.id]);
      return send(res, 200, shown(all.people[u.id]));
    }
    const review = pathname.match(/^\/access\/review\/([\w-]+)$/);
    if (review && req.method === 'GET') {
      const p = reviewed(load(), review[1]); if (!p) return refuse(send, res, 404, 'review');
      return send(res, 200, { name: p.name, handle: p.handle, email: p.email, note: p.note, at: p.at, state: p.state });
    }
    if (route === 'POST /access/review') {
      const b = (await readBody(req)) || {}; const all = load(); const p = reviewed(all, String(b.token ?? ''));
      if (!p) return refuse(send, res, 404, 'review');
      if (b.decision === 'approve') return send(res, 200, shown(await invite(all, p, 'review', 'review')));
      all.people[p.id] = { ...p, state: 'refused', at: Date.now(), by: 'review', review: undefined }; save(all); log('review', 'refused', { person: p.handle || p.id });
      return send(res, 200, shown(all.people[p.id]));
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
      return send(res, 200, { people: Object.values(all.people).map(shown).sort((a, b) => b.at - a.at).slice(0, most), invites: all.invites.slice().reverse().slice(0, most), lottery: lot(all), log: readLog() });
    }
    const b = (await readBody(req)) || {}; const all = load(); const who = u.handle || u.id;
    if (route === 'POST /access/draw') return send(res, 200, await draw(who));
    if (route === 'POST /access/decide') {
      const known = all.people[b.id] ?? (b.id ? await store.user(String(b.id)) : null);
      if (!known || known.guest) return refuse(send, res, 404, 'no_person');
      if (b.state === 'in') return send(res, 200, shown(await invite(all, { ...card(known), ...(all.people[known.id] ?? {}) }, who, 'admin')));
      all.people[known.id] = { ...card(known), ...(all.people[known.id]?.note ? { note: all.people[known.id].note } : {}), state: 'refused', at: Date.now(), by: who };
      save(all); log(who, 'refused', { person: known.handle || known.id });
      return send(res, 200, shown(all.people[known.id]));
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

  /** Why a person may not have an app, or null when they may: an app on invitation, or for members, is for people who
   *  are in; any other app is anyone's. */
  async function refusal(u, doc, invited = false) {
    if (!doc?.members && !invited) return null;
    if (!u || u.guest) return { status: 401, code: 'sign_in', message: WORD.sign_in };
    const s = await stateOf(u);
    if (s.state === 'in') return null;
    return { status: 403, code: s.state === 'refused' ? 'denied' : 'members', message: WORD[s.state === 'refused' ? 'denied' : 'members'] };
  }

  return { route, stateOf, refusal, draw };
}
