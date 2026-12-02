// Outgoing mail for account emails (verify, password reset). Zero dependencies — pick one transport by env:
//   RESEND_API_KEY            → https://api.resend.com/emails (PHI_MAIL_FROM required)
//   PHI_MAIL_WEBHOOK (+ _KEY) → POST {to, from, subject, text} as JSON to any relay you run (bearer PHI_MAIL_KEY)
//   none                      → dev outbox: appended to <dataDir>/outbox.jsonl and printed to the console
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function mailerFromEnv(env, dataDir, fetchImpl = fetch) {
  const from = env.PHI_MAIL_FROM || templates(env).from || 'Phiace <no-reply@localhost>';
  if (env.RESEND_API_KEY) {
    return {
      kind: 'resend', outbox: false,
      send: async ({ to, subject, text }) => {
        const r = await fetchImpl('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject, text }) });
        if (!r.ok) throw new Error('mail ' + r.status);
      },
    };
  }
  if (env.PHI_MAIL_WEBHOOK) {
    return {
      kind: 'webhook', outbox: false,
      send: async (m) => {
        const r = await fetchImpl(env.PHI_MAIL_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json', ...(env.PHI_MAIL_KEY ? { authorization: 'Bearer ' + env.PHI_MAIL_KEY } : {}) }, body: JSON.stringify({ from, ...m }) });
        if (!r.ok) throw new Error('mail ' + r.status);
      },
    };
  }
  const file = join(dataDir, 'outbox.jsonl');
  return {
    kind: 'outbox', outbox: true,
    send: async (m) => {
      appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), from, ...m }) + '\n');
      if (env.PHI_QUIET !== '1') console.log(`[phiora mail → ${m.to}] ${m.subject}\n  ${m.link ?? ''}`);
    },
  };
}

/** The account emails are templates in a file (data/mail.json, or PHI_MAIL_TEMPLATES), read again for each email, with
 *  {placeholders} filled from what is sent: {app} {name} {email} {code} {link} {minutes} {hours}. */
const here = dirname(fileURLToPath(import.meta.url));
export const templatesFile = (env = process.env) => env.PHI_MAIL_TEMPLATES || join(here, '..', 'data', 'mail.json');
export const templates = (env = process.env) => { try { return JSON.parse(readFileSync(templatesFile(env), 'utf8')); } catch { return { template: {} }; } };
export const fill = (text, values) => String(text ?? '').replace(/\{(\w+)\}/g, (all, key) => (values[key] ?? all));
/** An email made from a template: to whom, the template's name, and what fills its placeholders. */
export function mailOf(name, to, values, env = process.env) {
  const all = templates(env); const t = all.template?.[name] ?? {};
  const v = { app: all.app ?? 'Phiace', email: to, ...values };
  return { to, link: values.link, code: values.code, subject: fill(t.subject ?? name, v), text: fill(t.text ?? '', v), look: t.look, values: v };
}
export const verifyMail = (to, name, link, code) => mailOf('verify', to, { name, link, code, hours: 24 });
export const resetMail = (to, name, link) => mailOf('reset', to, { name, link, minutes: 30 });
export const inviteMail = (to, name, code) => mailOf('invite', to, { name, code });
export const changedMail = (to, name, link) => mailOf('changed', to, { name, link, minutes: 30 });
export const joinMail = (to, by, link) => mailOf('join', to, { by, link });
