// One sign-in for every app: a person signs in once, on the sign-in site (phiogy.com), and every other app's domain is
// handed that sign-in. Each domain has its own session cookie, so a sign-in cannot simply be shared: the sign-in site
// asks for a pass (a delegation for the audience `sign`, a short while long), sends the person back with it, and the
// app trades the pass with its own /api for a session of the same person on its own domain. A pass is taken once.
//
//   POST /auth/sign/pass               the signed-in person's pass, for the app they came from
//   POST /auth/sign/take { token }     a pass traded for a session here: the person is signed in on this domain
import { DelegationError, signDelegation, verifyDelegation } from './delegation.mjs';

const AUDIENCE = 'sign';
/** How long a pass lasts: long enough to travel back to the app, no longer. */
const TTL = 2 * 60 * 1000;
/** Passes already taken, until they would have run out anyway. */
const taken = new Map();

export async function signRoute(route, { delegation, fail, me, readBody, req, res, send, sid, store, u }) {
  if (route === 'POST /auth/sign/pass') {
    if (u.guest) return fail(res, 401, 'guest', 'Sign in first.');
    const issued = signDelegation({ aud: AUDIENCE, sub: u.id, name: u.name, handle: u.handle ?? null, guest: false }, delegation.secret, { ttlMs: TTL });
    return send(res, 200, { token: issued.token });
  }
  if (route === 'POST /auth/sign/take') {
    const { token } = (await readBody(req)) || {};
    const now = Date.now();
    for (const [k, until] of taken) if (until < now) taken.delete(k);
    if (typeof token !== 'string' || taken.has(token)) return fail(res, 401, 'used', 'This sign-in was already used. Sign in again.');
    let claims;
    try { claims = verifyDelegation(token, delegation.secret, { audience: AUDIENCE }); }
    catch (e) { if (e instanceof DelegationError) return fail(res, 401, e.code, e.message); throw e; }
    const person = await store.user(claims.sub);
    if (!person || person.guest) return fail(res, 404, 'no_user', 'That account is not here.');
    taken.set(token, now + TTL);
    await store.setSessionUser(sid, person.id, String(req.headers['user-agent'] || ''));
    return send(res, 200, me(person));
  }
}
