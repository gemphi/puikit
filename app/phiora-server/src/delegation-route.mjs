// The delegation routes: a service checks a statement of who is signed in, and a signed-in person is given one to hand
// to another service (Phient, Phione). The statements themselves are delegation.mjs's; which services may be named and
// how long a statement lasts come from the environment.
import { DelegationError, signDelegation, verifyDelegation } from './delegation.mjs';

/** The two routes, for the shared `delegation` secret (delegation.mjs delegationSecret) and the environment. */
export function createDelegationRoutes(env, delegation) {
  const AUDIENCES = new Set((env.PHI_DELEGATION_AUDIENCES || 'phient,phione').split(',').map((x) => x.trim()).filter(Boolean));
  const TTL = Math.min(60, Math.max(1, Number(env.PHI_DELEGATION_MINUTES) || 10)) * 60 * 1000;
  /** Services check a delegation here (or verify the JWT themselves with the shared secret); asked before any session,
   *  as a service is not a visitor to be given a guest account. */
  const verifyRoute = async (route, { fail, readBody, req, res, send }) => {
    if (route !== 'POST /auth/delegation/verify') return;
    const { token, audience } = (await readBody(req)) || {};
    try { send(res, 200, { ok: true, claims: verifyDelegation(token, delegation.secret, { audience }) }); }
    catch (e) { if (e instanceof DelegationError) return fail(res, 401, e.code, e.message); throw e; }
  };
  /** A delegation for the signed-in person to hand to another service (Authorization: Bearer <token>). */
  const issueRoute = async (route, { fail, readBody, req, res, send, sessionId, sid, u }) => {
    if (route !== 'POST /auth/delegation') return;
    const { audience = 'phient' } = (await readBody(req)) || {};
    if (!AUDIENCES.has(audience)) return fail(res, 400, 'audience', 'Unknown service: ' + audience + '.');
    const issued = signDelegation({ aud: audience, sub: u.id, name: u.name, handle: u.handle ?? null, email: u.email ?? null, email_verified: !!u.emailVerified, guest: !!u.guest, sid: sessionId(sid) }, delegation.secret, { ttlMs: TTL });
    send(res, 200, { ...issued, ephemeral: delegation.ephemeral });
  };
  return { verifyRoute, issueRoute };
}
