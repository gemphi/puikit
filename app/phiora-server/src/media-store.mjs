// Where the files people share in rooms are kept (media.mjs says who may send and read them). One of two:
//  - S3, when PHI_MEDIA_S3 names an access point (`arn:aws:s3:<region>:<account>:accesspoint/<name>`): each file is
//    put under its key, and a read is answered with a link to it signed for a few minutes (data/media.json `link`), so
//    the bucket itself never has to be public. Keys come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
//    (AWS_SESSION_TOKEN) or else the machine's own role (EC2's metadata service). PHI_MEDIA_S3_ENDPOINT points the
//    same requests at another place (a test's stand-in).
//  - a folder on this machine (PHI_MEDIA_DIR, else <data>/media), Phiora streaming each file itself. Never a folder a
//    web server serves as it is (/srv/phi-cdn is public): a room's files are read only through Phiora.
// No SDK: requests to S3 are signed here (AWS Signature Version 4), as Phiora has no dependencies beyond its database.
import { createReadStream, mkdirSync, renameSync, statSync, existsSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash, createHmac } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
/** RFC 3986 encoding, as Signature Version 4 wants it (a path is encoded a piece at a time, its slashes kept). */
export const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
const stampOf = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Sign one request (Signature Version 4): its method, URL, headers to sign and payload hash. Returns the
 *  Authorization header, or with `query` the signature for a link (the query then carries the X-Amz-* names). */
export function sign({ method, url, headers = {}, query = {}, payload = 'UNSIGNED-PAYLOAD', key, region, service = 's3', now = new Date() }) {
  const u = new URL(url); const stamp = stampOf(now); const day = stamp.slice(0, 8);
  const scope = `${day}/${region}/${service}/aws4_request`;
  const head = Object.fromEntries(Object.entries({ host: u.host, ...headers }).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const names = Object.keys(head).sort(); const signed = names.join(';');
  const q = query.link ? { ...query.params, 'X-Amz-Algorithm': 'AWS4-HMAC-SHA256', 'X-Amz-Credential': `${key.id}/${scope}`, 'X-Amz-Date': stamp, 'X-Amz-Expires': String(query.seconds), ...(key.token ? { 'X-Amz-Security-Token': key.token } : {}), 'X-Amz-SignedHeaders': signed } : {};
  const canonQuery = Object.keys(q).map((k) => [enc(k), enc(q[k])]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => k + '=' + v).join('&');
  const canon = [method, u.pathname.split('/').map((p) => enc(decodeURIComponent(p))).join('/'), canonQuery, names.map((n) => n + ':' + head[n] + '\n').join(''), signed, payload].join('\n');
  const toSign = ['AWS4-HMAC-SHA256', stamp, scope, sha(canon)].join('\n');
  const k = hmac(hmac(hmac(hmac('AWS4' + key.secret, day), region), service), 'aws4_request');
  const signature = createHmac('sha256', k).update(toSign).digest('hex');
  return query.link ? { query: canonQuery + '&X-Amz-Signature=' + signature, stamp } : { authorization: `AWS4-HMAC-SHA256 Credential=${key.id}/${scope}, SignedHeaders=${signed}, Signature=${signature}`, stamp };
}

/** The host an access point answers on, and its region, from its ARN. */
export const pointOf = (arn) => {
  const m = /^arn:aws:s3:([\w-]+):(\d{12}):accesspoint\/([\w-]+)$/.exec(arn ?? '');
  return m ? { region: m[1], base: `https://${m[3]}-${m[2]}.s3-accesspoint.${m[1]}.amazonaws.com` } : null;
};

/** One HTTP request with a file (or nothing) as its body: { status, text }. */
const send = (url, method, headers, file) => new Promise((ok, no) => {
  const req = (url.startsWith('https:') ? https : http).request(url, { method, headers }, (res) => {
    const parts = []; res.on('data', (c) => parts.push(c)); res.on('end', () => ok({ status: res.statusCode, text: Buffer.concat(parts).toString('utf8') }));
  });
  req.on('error', no);
  if (file) createReadStream(file).on('error', no).pipe(req); else req.end();
});

/** The keys S3 is asked with: the environment's, else the machine role's (refreshed before they run out). */
const keysFrom = (env) => {
  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) { const k = { id: env.AWS_ACCESS_KEY_ID, secret: env.AWS_SECRET_ACCESS_KEY, token: env.AWS_SESSION_TOKEN }; return async () => k; }
  const meta = env.PHI_MEDIA_IMDS || 'http://169.254.169.254'; let held = null;
  return async () => {
    if (held && held.until - Date.now() > 5 * 60000) return held;
    const token = await (await fetch(meta + '/latest/api/token', { method: 'PUT', headers: { 'x-aws-ec2-metadata-token-ttl-seconds': '21600' } })).text();
    const h = { 'x-aws-ec2-metadata-token': token }; const base = meta + '/latest/meta-data/iam/security-credentials/';
    const role = (await (await fetch(base, { headers: h })).text()).split('\n')[0];
    const c = await (await fetch(base + role, { headers: h })).json();
    held = { id: c.AccessKeyId, secret: c.SecretAccessKey, token: c.Token, until: Date.parse(c.Expiration) };
    return held;
  };
};

/** The media store this Phiora keeps files in: { kind, scratch, put(key, file, { type, hash }), read(key, how) }:
 *  a file comes in to `scratch` first (on the same disk as the folder, so putting it is a rename), and `read`
 *  answers { file, size } (a folder: Phiora streams it) or { link } (S3: where the reader is sent). */
export function createMediaStore({ env = process.env, dataDir, seconds = 300 }) {
  const point = pointOf(env.PHI_MEDIA_S3);
  if (env.PHI_MEDIA_S3 && !point) throw new Error('PHI_MEDIA_S3 is not an access point ARN (arn:aws:s3:<region>:<account>:accesspoint/<name>).');
  if (point) {
    const base = (env.PHI_MEDIA_S3_ENDPOINT || point.base).replace(/\/$/, ''); const keys = keysFrom(env); const region = point.region;
    const urlOf = (key) => base + '/' + key.split('/').map((p) => enc(p)).join('/');
    return {
      kind: 's3', scratch: join(dataDir, 'media-in'),
      async put(key, file, { type, hash }) {
        const key0 = await keys(); const url = urlOf(key); const now = new Date();
        const headers = { 'x-amz-content-sha256': hash, 'x-amz-date': stampOf(now), ...(key0.token ? { 'x-amz-security-token': key0.token } : {}) };
        const { authorization } = sign({ method: 'PUT', url, headers, payload: hash, key: key0, region, now });
        const r = await send(url, 'PUT', { ...headers, authorization, 'content-type': type, 'content-length': statSync(file).size }, file);
        if (r.status !== 200) throw Object.assign(new Error('s3 put ' + r.status + ' ' + r.text.slice(0, 200)), { store: true });
        unlinkSync(file);
      },
      async read(key, { type, disposition }) {
        const url = urlOf(key);
        const params = { 'response-content-type': type, 'response-content-disposition': disposition };
        const { query } = sign({ method: 'GET', url, query: { link: true, seconds, params }, key: await keys(), region });
        return { link: url + '?' + query };
      },
    };
  }
  const root = env.PHI_MEDIA_DIR || join(dataDir, 'media');
  return {
    kind: 'folder', scratch: join(root, '.in'),
    async put(key, file) { const at = join(root, key); mkdirSync(dirname(at), { recursive: true }); renameSync(file, at); },
    async read(key) { const at = join(root, key); return existsSync(at) ? { file: at, size: statSync(at).size } : null; },
  };
}
