// Signing in, or joining, by a code mailed. The person gives their email or their handle; Phione makes a code and mails
// it to the address (Phiora never sees it); the person types it back, Phione says whether it is the one, and Phiora
// signs in the account that address belongs to, or, the first time, makes one: the guest becomes it, the address
// proven, a handle made from it, no password. Joining, the person then says the name and handle it goes by. A handle
// with no address on it gets no code, but is answered as if it did, so nobody can learn which handles have one. Phione
// only mails: a phone number is refused in words that say so (data/code.json `phone`), until it can text a code.
//
//   POST /auth/code        { login, app? }   a code to the address of that email or handle
//   POST /auth/code/take   { login, code }   the code: signed in, or the account made ({ new: true })
//   POST /auth/profile     { name, handle }  signed in: the name and handle the account goes by
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HANDLE, checkEmail, throttle } from './auth.mjs';
import { phioneFromEnv } from './phione.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const CODE_DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'code.json'), 'utf8'));
const WORD = CODE_DATA.refuse;
const PHONE = new RegExp(CODE_DATA.phone);

/** A free handle made from an address: its first part (before any +), letters, digits, dots and underscores, a number after it when taken. */
export async function handleFrom(email, taken) {
  const first = email.split('@')[0].split('+')[0].toLowerCase().replace(/[^a-z0-9._]/g, '').replace(/^[._]+/, '').slice(0, 26);
  const base = first.length >= 3 ? first : 'member';
  for (let n = 1; n < 10000; n++) {
    const handle = n === 1 ? base : base + n;
    if (HANDLE.test(handle) && !(await taken(handle))) return handle;
  }
  return null;
}

export function createCode({ env = process.env, fetchImpl = fetch }) {
  const phione = phioneFromEnv(env, fetchImpl);
  const tries = throttle({ max: CODE_DATA.limit.max, windowMs: CODE_DATA.limit.windowMinutes * 60 * 1000 });
  const refuse = (send, res, status, code, message) => send(res, status, { error: code, message: message || WORD[code] });
  const local = (req) => env.PHI_ENV !== 'production' && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

  /** The address a login stands for: the email itself, or the one on that handle's account; null when there is none. */
  const addressOf = async (login, accountOf) => {
    if (login.includes('@')) { try { return checkEmail(login); } catch { return null; } }
    return (await accountOf(login))?.email ?? null;
  };

  /** The name and handle the account goes by: a handle another has (or a seeded member's) is refused. The handle it
   *  had stays the account's own, so no one else takes it over. */
  async function profile({ me, readBody, req, res, seedHandles, send, store, u }) {
    if (!u || u.guest) return refuse(send, res, 401, 'sign_in');
    const body = (await readBody(req)) || {};
    const name = String(body.name ?? u.name ?? '').trim(); const handle = String(body.handle ?? u.handle ?? '').trim().replace(/^@/, '').toLowerCase();
    if (name.length < 1 || name.length > 60) return refuse(send, res, 400, 'bad_name');
    if (!HANDLE.test(handle)) return refuse(send, res, 400, 'bad_handle');
    const owner = await store.handleOwner(handle);
    if ((owner && owner !== u.id) || (!owner && seedHandles.has(handle))) return refuse(send, res, 409, 'handle_taken');
    if (!owner) await store.claimHandle(handle, u.id);
    Object.assign(u, { name, handle }); await store.saveUser(u);
    return send(res, 200, me(u));
  }

  async function route(route, { accountOf, me, readBody, req, res, seedHandles, send, sid, store, u }) {
    if (route === 'POST /auth/profile') return profile({ me, readBody, req, res, seedHandles, send, store, u });
    if (route !== 'POST /auth/code' && route !== 'POST /auth/code/take') return;
    const place = req.socket.remoteAddress || '';
    if (tries.blocked(place)) return refuse(send, res, 429, 'throttled');
    tries.fail(place);
    const body = (await readBody(req)) || {};
    const login = String(body.login || '').trim().replace(/^@/, '').toLowerCase();
    if (!login) return refuse(send, res, 400, 'login');
    if (PHONE.test(login)) return refuse(send, res, 501, 'phone');
    if (!phione.at) return refuse(send, res, 503, 'phione');
    const to = await addressOf(login, accountOf);

    if (route === 'POST /auth/code') {
      if (!to) return send(res, 200, { ok: true });
      const r = await phione.ask('POST', '/code', { to, app: String(body.app || CODE_DATA.app) });
      if (r.status === 429) return refuse(send, res, 429, r.body.error || 'throttled', r.body.message);
      if (!r.ok) return refuse(send, res, 502, 'phione');
      return send(res, 200, { ok: true, wait: r.body.wait, life: r.body.life, ...(r.body.code && local(req) ? { devCode: r.body.code } : {}) });
    }

    // POST /auth/code/take
    if (!to || !(await phione.ask('POST', '/code/take', { to, code: String(body.code || '') })).ok) return refuse(send, res, 400, 'code');
    tries.clear(place);
    const id = await store.emailOwner(to); const acct = id ? await store.user(id) : null;
    const ua = String(req.headers['user-agent'] || '');
    if (acct) {
      if (!acct.emailVerified) { acct.emailVerified = true; await store.saveUser(acct); }
      await store.setSessionUser(sid, acct.id, ua);
      return send(res, 200, me(acct));
    }
    // The first time: the guest becomes the account, as registering does, so what it had carries over.
    if (!u.guest) return refuse(send, res, 409, 'signed_in');
    const handle = await handleFrom(to, async (h) => !!(await store.handleOwner(h)) || seedHandles.has(h));
    Object.assign(u, { guest: false, handle, name: to.split('@')[0], passwordHash: null, registeredAt: Date.now(), email: to, emailVerified: true });
    await store.claimHandle(handle, u.id); await store.claimEmail(to, u.id); await store.saveUser(u);
    return send(res, 200, { ...me(u), new: true });
  }
  return { route };
}
