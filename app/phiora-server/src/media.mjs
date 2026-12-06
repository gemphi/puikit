// Pictures, videos and files shared in a room. Who may send one is who may write in the room, and who may read one
// is who may see it: the room's own rule (room.mjs), never a public path. The bytes go to the media store by kind
// (media-store.mjs: S3 through the house's access point, or a folder only Phiora reads); a private record of kind
// `media` keeps what each is (media-kind.mjs: its kind, type, name, size, a picture's or video's measures), so a
// message that carries it (room.mjs `write`, `media`) is told what it carries by the server, not by the sender.
//
//   POST /room/<app>/<room>/media?name=<file name>[&w=&h=&ms=]   the file as the body → 201 { media }   (write)
//   GET  /room/<app>/<room>/media/<id>[?download]                the file, or a short-lived link to it (see)
// A file's id is the hash of its bytes with its ending (`<sha256 32>.<ending>`): the same file sent again to a room is
// the same file. Its key in the store is `media/<the room's id>/<id>`.
import { createWriteStream, mkdirSync, openSync, readSync, closeSync, unlinkSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { RoomError } from './room.mjs';
import { MEDIA, claimed, endingOf, measureOf, nameOf, toldOf, truthful } from './media-kind.mjs';
import { createMediaStore } from './media-store.mjs';

const W = MEDIA.word;
const no = (status, code) => { throw Object.assign(new RoomError(status, code), W[code] ? { message: W[code] } : {}); };
const ID = /^[0-9a-f]{32}\.[a-z0-9]{1,8}$/;
/** What a message says of a file it carries. */
export const carried = (x) => ({ id: x.ref, kind: x.kind, type: x.type, name: x.name, size: x.size, ...(x.w ? { w: x.w, h: x.h } : {}), ...(x.ms ? { ms: x.ms } : {}) });

/** A file's first bytes (enough for a picture's measures past its header's notes). */
const headOf = (file, n = 262144) => { const fd = openSync(file, 'r'); try { const b = Buffer.alloc(n); return b.subarray(0, readSync(fd, b, 0, n, 0)); } finally { closeSync(fd); } };

/** Take a request's body into a file, hashing it as it comes, and stop at `most` bytes. */
const intake = (req, at, most) => new Promise((ok, fail) => {
  const hash = createHash('sha256'); let size = 0; let over = false; const out = createWriteStream(at);
  req.on('data', (c) => {
    size += c.length; if (size > most) { over = true; return; }
    hash.update(c); if (!out.write(c)) { req.pause(); out.once('drain', () => req.resume()); }
  });
  req.on('end', () => out.end(() => (over ? fail(Object.assign(new Error('too_big'), { over: true })) : ok({ size, hash: hash.digest('hex') }))));
  req.on('error', (e) => { out.destroy(); fail(e); });
});

export function createMedia({ rooms, store, env = process.env, dataDir }) {
  const kept = createMediaStore({ env, dataDir, seconds: MEDIA.link });
  mkdirSync(kept.scratch, { recursive: true });
  const recordId = (r, id) => rooms.idOf('media', r.key + ':' + id);
  const keyOf = (r, id) => MEDIA.folder + '/' + rooms.idOf('room', r.key) + '/' + id;

  /** Take a file someone sends to a room they may write in. */
  async function take(u, r, req, q) {
    rooms.guard(u); rooms.rate(u);
    if (!rooms.verbsOf(u, r).includes('write')) no(403, 'read_only');
    const name = nameOf(q.get('name')); const ending = endingOf(name); const claim = claimed(ending);
    if (!claim) no(415, 'bad_kind');
    const length = Number(req.headers['content-length']);
    if (!Number.isFinite(length) && req.headers['transfer-encoding'] !== 'chunked') no(411, 'no_length');
    if (length > claim.most) no(413, 'too_big');
    const at = join(kept.scratch, randomBytes(12).toString('hex'));
    const drop = () => { try { unlinkSync(at); } catch { /* already gone */ } };
    let got;
    try { got = await intake(req, at, claim.most); } catch (e) { drop(); if (e.over) no(413, 'too_big'); throw e; }
    const head = headOf(at);
    if (!truthful(ending, head)) { drop(); no(415, 'not_what_it_says'); }
    const ref = got.hash.slice(0, 32) + '.' + ending; const id = recordId(r, ref);
    return rooms.lock(id, async () => {
      const had = (await store.getItem('media', id))?.doc;
      if (had) { drop(); return carried(had); }
      const measure = claim.kind === 'picture' ? measureOf(ending, head) ?? {} : claim.kind === 'video' ? toldOf(q) : {};
      const doc = { id, ref, app: r.app, room: r.key, ownerId: u.id, at: Date.now(), kind: claim.kind, type: claim.type, name, size: got.size, key: keyOf(r, ref), ...measure };
      try { await kept.put(doc.key, at, { type: claim.type, hash: got.hash }); } catch (e) { drop(); console.error('media store', e.message); no(502, 'no_store'); }
      await rooms.save('media', doc, u, 'create', Object.keys(doc));
      return carried(doc);
    });
  }

  /** The files a message carries, as its writer names them ({ id, poster? } or an id): each one they sent to that
   *  room, as the server keeps it; a video's poster is a picture they sent there too. */
  async function ofMessage(u, r, list) {
    if (!Array.isArray(list) || !list.length) return [];
    const one = async (x) => {
      const ref = typeof x === 'string' ? x : String(x?.id ?? '');
      const doc = ID.test(ref) ? (await store.getItem('media', recordId(r, ref)))?.doc : null;
      if (!doc || doc.ownerId !== u.id) no(400, 'not_yours');
      const poster = typeof x === 'object' && x.poster ? (await ofMessage(u, r, [x.poster]))[0] : null;
      return { ...carried(doc), ...(poster && doc.kind === 'video' && poster.kind === 'picture' ? { poster: poster.id } : {}) };
    };
    return Promise.all(list.slice(0, MEDIA.most).map(one));
  }

  /** Give a file of a room to someone who may see the room: streamed from the folder (a range of it where asked,
   *  so a video plays from anywhere), or a link to the store. A file kind goes out only as a download. */
  async function give(u, r, ref, q, req, res) {
    if (!rooms.verbsOf(u, r).includes('see')) no(403, 'unseen');
    const doc = ID.test(ref) ? (await store.getItem('media', recordId(r, ref)))?.doc : null;
    if (!doc) no(404, 'no_media');
    const down = q.has('download') || doc.kind === 'file';
    const disposition = (down ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(doc.name);
    const found = await kept.read(doc.key, { type: doc.type, disposition });
    if (!found) no(404, 'no_media');
    const head = { 'cache-control': 'private, max-age=' + MEDIA.age, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" };
    if (found.link) { res.writeHead(302, { ...head, 'cache-control': 'private, no-store', location: found.link }); return res.end(); }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    const whole = { ...head, 'content-type': doc.type, 'content-disposition': disposition, 'accept-ranges': 'bytes', etag: '"' + doc.ref + '"' };
    if (req.headers['if-none-match'] === whole.etag) { res.writeHead(304, whole); return res.end(); }
    if (range && (range[1] || range[2])) {
      const size = found.size; const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (start > end || start >= size) { res.writeHead(416, { ...whole, 'content-range': 'bytes */' + size }); return res.end(); }
      res.writeHead(206, { ...whole, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
      return createReadStream(found.file, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...whole, 'content-length': found.size });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(found.file).pipe(res);
  }

  return { kind: kept.kind, take, ofMessage, give };
}

/** Answer `route` when it is a room's file; otherwise leave the response open for the next routes. */
export async function mediaRoute(route, { media, rooms, pathname, req, res, searchParams, send, u }) {
  const m = pathname.match(/^\/room\/([^/]+)\/([^/]+)\/media(?:\/([^/]+))?$/); if (!m) return;
  const r = await rooms.roomOf(m[1], m[2]);
  if (req.method === 'POST' && !m[3]) return send(res, 201, { media: await media.take(u, r, req, searchParams) });
  if ((req.method === 'GET' || req.method === 'HEAD') && m[3]) return media.give(u, r, m[3], searchParams, req, res);
}
