// What broke in an app. A Rust app (Phiogy's window, the phone) keeps the last steps as it runs; when it breaks it writes
// a report, and the next time it opens it sends it here. Phiora adds who was signed in (a guest too) and from where,
// and hands it to Phione, which keeps only the words its crash table names, by day. Without Phione (on this machine),
// the report is kept here instead, one file a day.
//
//   anyone   POST /crash          a report: { app, version, system, what, where, trace, at, steps: [...] }
//   admin    GET  /crash?day=     the reports of a day (else today), the newest first, and the days there are
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { throttle } from './auth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const CRASH_DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'crash.json'), 'utf8'));
const WORD = CRASH_DATA.refuse;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function createCrash({ dataDir, env = process.env, isAdmin, fetchImpl = fetch }) {
  const phione = String(env.PHI_PHIONE || '').replace(/\/+$/, '');
  const headers = { 'content-type': 'application/json', ...(env.PHI_MAIL_KEY ? { authorization: 'Bearer ' + env.PHI_MAIL_KEY } : {}) };
  const folder = join(dataDir, 'crash');
  const reports = throttle({ max: CRASH_DATA.limit.max, windowMs: CRASH_DATA.limit.windowMinutes * 60 * 1000 });
  const refuse = (send, res, status, code) => send(res, status, { error: code, message: WORD[code] });
  const today = () => new Date().toISOString().slice(0, 10);

  /** Keep a report here, as Phione would, when there is no Phione. */
  const keep = (report) => { mkdirSync(folder, { recursive: true }); appendFileSync(join(folder, today() + '.jsonl'), JSON.stringify({ ...report, kept: new Date().toISOString() }) + '\n'); };
  /** A day's reports kept here, the newest first. */
  const kept = (day) => {
    const file = join(folder, day + '.jsonl'); const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean) : [];
    const days = existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6)).sort().reverse() : [];
    return { day, count: lines.length, days, report: lines.slice(-CRASH_DATA.limit.read).reverse().map((l) => JSON.parse(l)) };
  };

  async function route(route, { req, res, send, readBody, searchParams, u }) {
    if (route === 'POST /crash') {
      const address = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      const key = address + '|' + (u?.id || '');
      if (reports.blocked(key)) return refuse(send, res, 429, 'throttled');
      reports.fail(key);
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse(send, res, 400, 'report');
      // Who sent it is Phiora's to say: what the app wrote under `who` is not believed.
      const report = { ...body, who: u ? { id: u.id, handle: u.handle ?? '', name: u.name ?? '', guest: !!u.guest } : undefined, address, agent: String(req.headers['user-agent'] || '') };
      if (!phione) { keep(report); return send(res, 200, { ok: true }); }
      const r = await fetchImpl(phione + '/crash', { method: 'POST', headers, body: JSON.stringify(report) }).catch(() => null);
      return r?.ok ? send(res, 200, { ok: true }) : refuse(send, res, 502, 'phione');
    }
    if (route === 'GET /crash') {
      if (!u || u.guest || !isAdmin(u)) return refuse(send, res, 403, 'admin_only');
      const day = searchParams.get('day') || today();
      if (!DAY.test(day)) return refuse(send, res, 400, 'day');
      if (!phione) return send(res, 200, kept(day));
      const r = await fetchImpl(phione + '/crash?day=' + day, { headers }).catch(() => null);
      return r?.ok ? send(res, 200, await r.json()) : refuse(send, res, 502, 'phione');
    }
  }
  return { route };
}
