// Pictures, videos and files shared in a room. Who may send one is who may write in the room, and who may read one
// is who may see it: the room's own rule (room.mjs), never a public path. The bytes go to the media store by kind
// (media-store.mjs: S3 through the house's access point, or a folder only Phiora reads); a private record of kind
// `media` keeps what each is (media-kind.mjs: its kind, type, name, size, a picture's or video's measures), so a
// message that carries it (room.mjs `write`, `media`) is told what it carries by the server, not by the sender.
//
//   POST /room/<app>/<room>/media?name=<file name>[&w=&h=&ms=]   the file as the body → 201 { media }   (write)
//   GET  /room/<app>/<room>/media/<id>[?download]                the file, or a short-lived link to it (see)
//   GET  /media/mine[?n=]                                         { rows } the files the person sent, in every room
//                                                                 they may still see, newest first: their drive
// A picture sent as a video's poster (`&poster`) is kept as one, and stands for its video rather than in the drive.
// Each person who sends a file to a room keeps a private record of kind `share` (who, which room, which file, under
// what name, when): the same bytes sent by two people are one file and two shares, so each has it in their drive and
// may carry it in a message.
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
  const shareId = (u, r, id) => rooms.idOf('share', u.id + ':' + r.key + ':' + id);
  /** The person's share of a file they sent to a room: kept again each time they send it, so it is as new as that. */
  const shared = async (u, r, doc, name, q) => {
    const share = { id: shareId(u, r, doc.ref), ref: doc.ref, app: r.app, room: r.key, ownerId: u.id, at: Date.now(), name, ...(doc.kind === 'picture' && q.has('poster') ? { poster: true } : {}) };
    await rooms.save('share', share, u, 'create', Object.keys(share));
    return doc;
  };
  const keyOf = (r, id) => MEDIA.folder + '/' + rooms.idOf('room', r.key) + '/' + id;

  // A share's timing, phase by phase, when PHI_TIME is set: route entry, bytes on disk, each record written. Off by
  // default; it is what tells where a slow share spends its time (the store's writes, the intake, or the S3 put).
  const clock = () => { const t0 = Date.now(); return (phase) => console.log(`[media.take] ${phase} +${Date.now() - t0}ms`); };
  /** Take a file someone sends to a room they may write in. */
  async function take(u, r, req, q) {
    const tick = env.PHI_TIME ? clock() : null;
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
    tick?.('entry');
    try { got = await intake(req, at, claim.most); } catch (e) { drop(); if (e.over) no(413, 'too_big'); throw e; }
    tick?.('intake');
    const head = headOf(at);
    if (!truthful(ending, head)) { drop(); no(415, 'not_what_it_says'); }
    const ref = got.hash.slice(0, 32) + '.' + ending; const id = recordId(r, ref);
    return rooms.lock(id, async () => {
      const had = (await store.getItem('media', id))?.doc;
      if (had) { drop(); return carried(await shared(u, r, had, name, q)); }
      const measure = claim.kind === 'picture' ? measureOf(ending, head) ?? {} : claim.kind === 'video' ? toldOf(q) : {};
      const poster = claim.kind === 'picture' && q.has('poster') ? { poster: true } : {};
      const doc = { id, ref, app: r.app, room: r.key, ownerId: u.id, at: Date.now(), kind: claim.kind, type: claim.type, name, size: got.size, key: keyOf(r, ref), ...measure, ...poster };
      try { await kept.put(doc.key, at, { type: claim.type, hash: got.hash }); } catch (e) { drop(); console.error('media store', e.message); no(502, 'no_store'); }
      tick?.('stored');
      await rooms.save('media', doc, u, 'create', Object.keys(doc));
      tick?.('media record');
      const out = carried(await shared(u, r, doc, name, q));
      tick?.('share record');
      return out;
    });
  }

  /** The files a message carries, as its writer names them ({ id, poster? } or an id): each one they sent to that
   *  room, as the server keeps it; a video's poster is a picture they sent there too. */
  async function ofMessage(u, r, list) {
    if (!Array.isArray(list) || !list.length) return [];
    const one = async (x) => {
      const ref = typeof x === 'string' ? x : String(x?.id ?? '');
      const doc = ID.test(ref) ? (await store.getItem('media', recordId(r, ref)))?.doc : null;
      if (!doc || !(await store.getItem('share', shareId(u, r, ref)))) no(400, 'not_yours');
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

  /** The person's own files, as a drive lists them: each one they sent (never a video's poster), in a room they may
   *  still see, newest first, with where it was shared (a direct room by who it is with) and where it is read. */
  async function mine(u, q) {
    rooms.guard(u);
    const n = Math.max(1, Math.min(MEDIA.mine, Math.round(Number(q.get('n'))) || MEDIA.mine));
    // The store lists them oldest first: turned round before the sort, two sent in the same moment stay newest first.
    const own = (await store.itemsWhere('share', 'ownerId', u.id)).filter((x) => !x.poster).reverse().sort((a, b) => b.at - a.at);
    const place = new Map(); const rows = [];
    for (const s of own) {
      if (rows.length >= n) break;
      const room = s.room.slice(s.app.length + 1);
      if (!place.has(s.room)) {
        const r = await rooms.roomOf(s.app, room).catch(() => null);
        const seen = r && rooms.verbsOf(u, r).includes('see');
        const other = seen && r.kind === 'direct' ? await rooms.personOf(r.member.find((m) => m !== u.id)) : null;
        place.set(s.room, seen ? (other?.name ?? room) : null);
      }
      const where = place.get(s.room); if (!where) continue;
      const x = (await store.getItem('media', rooms.idOf('media', s.room + ':' + s.ref)))?.doc; if (!x) continue;
      const path = '/room/' + s.app + '/' + room + '/media/' + s.ref;
      rows.push({ ...carried(x), name: s.name, at: s.at, app: s.app, room, where, open: path, download: path + '?download' });
    }
    return rows;
  }

  return { kind: kept.kind, take, ofMessage, give, mine };
}

/** Answer `route` when it is a room's file; otherwise leave the response open for the next routes. */
export async function mediaRoute(route, { media, rooms, pathname, req, res, searchParams, send, u }) {
  if (pathname === '/media/mine' && req.method === 'GET') return send(res, 200, { rows: await media.mine(u, searchParams) });
  const m = pathname.match(/^\/room\/([^/]+)\/([^/]+)\/media(?:\/([^/]+))?$/); if (!m) return;
  const r = await rooms.roomOf(m[1], m[2]);
  if (req.method === 'POST' && !m[3]) return send(res, 201, { media: await media.take(u, r, req, searchParams) });
  if ((req.method === 'GET' || req.method === 'HEAD') && m[3]) return media.give(u, r, m[3], searchParams, req, res);
}
