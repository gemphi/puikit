// Previews of what is on a work machine, before it is synced: an administrator asks to see a file (its picture, or
// the file itself, to play or read), the machine hears it on its next beat and sends it, and the page shows it. A
// machine an administrator is watching beats every few seconds, so a preview comes while they wait.
//
//   <machine>/peek/thumb/<sha of path>       a small picture of the file, as the machine's own system draws it
//   <machine>/peek/file/<sha of path>        the file itself, kept for a while: the oldest go when the cache is full
//   ... .json beside each                    its path, the file's time and size, when it came; `none` where it has none
//
// A preview is not a sync: it is kept apart, never versioned, and it goes when the cache needs the room.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MACHINE_DATA, kindOf, typeOf } from './machine-view.mjs';

const KINDS = ['thumb', 'file'];
const sha = (x) => createHash('sha256').update(x).digest('hex');
const LIMIT = MACHINE_DATA.limit;

/** A file to the page, whole or the part a player asks for (a video seeks by ranges). */
export function sendFile(req, res, file, { type, name, inline }) {
  const size = statSync(file).size; const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  const head = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'private, max-age=300', 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}` };
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2])); const end = Math.min(size - 1, range[1] && range[2] ? Number(range[2]) : size - 1);
    if (start >= size || start > end) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 }); createReadStream(file, { start, end }).pipe(res); return;
  }
  res.writeHead(200, { ...head, 'content-length': size }); createReadStream(file).pipe(res);
}

export function createPeek({ root, dir, log }) {
  const at = (id, kind, path) => join(dir(id), 'peek', kind, sha(path));
  const metaOf = (id, kind, path) => { const f = at(id, kind, path) + '.json'; return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; };
  /** What is coming now, by machine and path: bytes so far of how many. */
  const coming = new Map();

  /** How a file's preview stands: here (`ready`), the machine has none (`none`), arriving (`coming`), asked, else nothing. */
  function stateOf(m, path, mtime) {
    const out = {};
    for (const kind of KINDS) {
      const meta = metaOf(m.id, kind, path); const c = coming.get(m.id + kind + path);
      out[kind] = meta && (!mtime || meta.mtime === mtime) ? (meta.none ? 'none' : 'ready') : c ? 'coming' : (m.peek ?? []).some((p) => p.path === path && p.kind === kind) ? 'asked' : '';
      if (c) out[kind + 'Got'] = c.got; if (c) out[kind + 'Size'] = c.size;
    }
    return out;
  }

  /** An administrator asks to see these: queued for the machine's next beat, and the machine beats soon from now. */
  function ask(m, paths, kind, mtimeOf) {
    if (!KINDS.includes(kind)) return [];
    const queue = (m.peek ?? []).filter((p) => p.kind !== kind || !paths.includes(p.path));
    const want = paths.filter((p) => { const s = stateOf(m, p, mtimeOf(p))[kind]; return s !== 'ready' && s !== 'none' && s !== 'coming' && (kind === 'file' || MACHINE_DATA.thumbed.includes(kindOf(p))); });
    m.peek = [...want.map((path) => ({ path, kind })), ...queue].slice(0, LIMIT.peekQueue); m.watched = Date.now();
    return want;
  }

  /** What the machine is to send on this beat, and in how many seconds it should beat again. */
  const due = (m) => (m.peek ?? []).filter((p) => !coming.has(m.id + p.kind + p.path)).slice(0, LIMIT.peekBeat);
  const soon = (m) => ((m.peek ?? []).length || Date.now() - (m.watched ?? 0) < LIMIT.watchedSeconds * 1000 ? LIMIT.soonSeconds : 0);
  /** The page is looking at this machine: it beats soon. */
  const watch = (m) => { m.watched = Date.now(); };

  /** A preview arrives from the machine: kept, then taken off its queue. An empty one says it has none to give. */
  async function put(req, m, { path, kind, mtime, size }, receive) {
    if (!KINDS.includes(kind)) return;
    const target = at(m.id, kind, path); mkdirSync(join(dir(m.id), 'peek', kind), { recursive: true });
    const key = m.id + kind + path; coming.set(key, { got: 0, size });
    try {
      const { tmp, size: got } = await receive(req, LIMIT.fileMb * 1024 * 1024, (n) => coming.set(key, { got: n, size }));
      rmSync(target, { force: true }); if (got) renameSync(tmp, target); else rmSync(tmp, { force: true });
      writeFileSync(target + '.json', JSON.stringify({ path, kind, mtime, size: got, none: !got, at: Date.now() }));
    } finally { coming.delete(key); }
    m.peek = (m.peek ?? []).filter((p) => p.path !== path || p.kind !== kind);
    if (kind === 'file') prune();
  }

  /** The cache of whole files kept under its bound: the oldest go first. */
  function prune() {
    const all = readdirSync(root).filter((d) => d.startsWith('m_')).flatMap((d) => {
      const folder = join(root, d, 'peek', 'file'); if (!existsSync(folder)) return [];
      return readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => ({ meta: join(folder, f), ...JSON.parse(readFileSync(join(folder, f), 'utf8')) }));
    }).sort((a, b) => a.at - b.at);
    let total = all.reduce((n, x) => n + (x.size || 0), 0); const most = LIMIT.peekCacheGb * 1024 ** 3;
    for (const x of all) { if (total <= most) break; rmSync(x.meta.slice(0, -5), { force: true }); rmSync(x.meta, { force: true }); total -= x.size || 0; }
  }

  /** A preview to the page: the picture, or the file to play or read. */
  function serve(req, res, m, path, kind, who, download = false) {
    const meta = metaOf(m.id, kind, path); const file = at(m.id, kind, path);
    if (!meta || meta.none || !existsSync(file)) return false;
    if (kind === 'file' && !req.headers.range?.match(/^bytes=[1-9]/)) log(m.id, who, download ? 'downloaded from the machine' : 'previewed', { path });
    // Downloaded straight from the machine (`download`): as a file to save, not shown.
    sendFile(req, res, file, { type: download ? MACHINE_DATA.type.else : kind === 'thumb' ? MACHINE_DATA.type.thumb : typeOf(path), name: path.split('/').at(-1), inline: !download });
    return true;
  }

  return { stateOf, ask, due, soon, watch, put, serve };
}
