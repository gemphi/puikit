// What the account routes lean on: whether a request came from this machine, the link an account email carries back
// to the app that asked, a token for such a link, the letter that confirms an address (a link and a six-digit code),
// and the account a handle or an email belongs to. Made once by the server (server.mjs) and handed to the routes.
import { randomBytes } from 'node:crypto';
import { verifyMail } from './mail.mjs';

export function createAccountHelp({ store, mailer, originOk, publicUrl, devLinks, VERIFY_TTL }) {
  const loopback = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
  /** Links in account emails land on the app that asked (when its origin is allowed), else PHI_PUBLIC_URL. */
  const linkFor = (req, param, token) => (originOk(req.headers.origin) ? req.headers.origin : publicUrl) + '/?' + param + '=' + token;
  const token = () => randomBytes(24).toString('base64url');
  async function sendVerify(req, u) {
    const t = token(); await store.dropTokens('verify', u.id); await store.putToken('verify', t, u.id, { email: u.email }, VERIFY_TTL);
    // A six-digit code too, to type where a link cannot be opened (the desktop app): kept for this person only.
    const code = String(randomBytes(4).readUInt32BE() % 1000000).padStart(6, '0');
    await store.dropTokens('verifycode', u.id); await store.putToken('verifycode', u.id + ':' + code, u.id, { email: u.email }, VERIFY_TTL);
    const link = linkFor(req, 'phi_verify', t); await mailer.send(verifyMail(u.email, u.name, link, code));
    return devLinks && loopback(req) ? { devLink: link, devCode: code } : {};
  }
  const accountOf = async (login) => {
    const l = String(login || '').trim().toLowerCase(); if (!l) return null;
    const id = l.includes('@') ? await store.emailOwner(l) : await store.handleOwner(l); return id ? await store.user(id) : null;
  };
  return { loopback, linkFor, token, sendVerify, accountOf };
}
