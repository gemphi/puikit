// What an administrator browses of a work machine, as a library is browsed: its folders as a tree, and one folder's
// folders and files, each file with its kind, whether it is picked, synced or too large to sync, and whether a
// preview of it has come. It reads only what the machine said it has (its listing) and what has synced (its
// manifest); nothing here reaches the machine. Kinds and bounds are data/machine.json.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const MACHINE_DATA = JSON.parse(readFileSync(join(here, '..', 'data', 'machine.json'), 'utf8'));
const KIND = new Map(Object.entries(MACHINE_DATA.kind).flatMap(([kind, ends]) => ends.map((end) => [end, kind])));

/** A file's ending, lower case: `mp4`. */
export const endOf = (path) => (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? '').toLowerCase();
/** What kind of file a path is: picture, video, sound, model, document, code, archive, else other. */
export const kindOf = (path) => KIND.get(endOf(path)) ?? MACHINE_DATA.other;
/** What a file is served as. */
export const typeOf = (path) => MACHINE_DATA.type[endOf(path)] ?? MACHINE_DATA.type.else;

/** A document read again only when its file changed: a listing of twenty thousand files is read once, not per ask. */
const kept = new Map();
export function readKept(file) {
  if (!existsSync(file)) return {};
  const at = statSync(file).mtimeMs; const had = kept.get(file);
  if (had?.at === at) return had.doc;
  const doc = JSON.parse(readFileSync(file, 'utf8')); kept.set(file, { at, doc }); return doc;
}

/** Every folder of a listing with how many files are in it, down its folders, and their bytes. */
export function treeOf(listing) {
  const folders = new Map();
  for (const [path, f] of Object.entries(listing)) {
    const parts = path.split('/'); parts.pop();
    for (let i = 1; i <= parts.length; i++) {
      const at = parts.slice(0, i).join('/'); const one = folders.get(at) ?? { path: at, files: 0, bytes: 0, newest: 0 };
      one.files += 1; one.bytes += f.size || 0; one.newest = Math.max(one.newest, f.created || f.mtime || 0); folders.set(at, one);
    }
  }
  return [...folders.values()].sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * One place of a machine: `under` a folder ('' is the top), its folders and files; or, with `find`, the files whose
 * path holds those words, wherever they are. `state(path)` says how a file stands besides the listing (picked, synced,
 * a preview here). Sorted newest made first, else by `sort` (name, size), only one `kind` where asked; a page of it at
 * a time, `count` from `from`, in that order (the page asks for more as it is scrolled). The place's counts come with it.
 */
export function placeOf(listing, { under = '', find = '', sort = 'new', kind = '', from = 0, count = 0, state }) {
  const top = under ? under + '/' : ''; const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const files = []; const folders = new Map();
  for (const [path, f] of Object.entries(listing)) {
    if (words.length) { const low = path.toLowerCase(); if (words.every((w) => low.includes(w))) files.push([path, f]); continue; }
    if (!path.startsWith(top)) continue;
    const rest = path.slice(top.length); const cut = rest.indexOf('/');
    if (cut < 0) { files.push([path, f]); continue; }
    const name = rest.slice(0, cut); const one = folders.get(name) ?? { path: top + name, name, files: 0, bytes: 0, newest: 0 };
    one.files += 1; one.bytes += f.size || 0; one.newest = Math.max(one.newest, f.created || f.mtime || 0); folders.set(name, one);
  }
  const order = { new: (a, b) => (b[1].created || b[1].mtime) - (a[1].created || a[1].mtime), name: (a, b) => a[0].localeCompare(b[0]), size: (a, b) => b[1].size - a[1].size }[sort] ?? (() => 0);
  files.sort((a, b) => order(a, b) || a[0].localeCompare(b[0]));
  const big = MACHINE_DATA.limit.fileMb * 1024 * 1024; const bound = words.length ? MACHINE_DATA.limit.found : MACHINE_DATA.limit.browseFiles;
  const most = Math.min(count > 0 ? count : bound, bound); const start = Math.max(0, Math.floor(from));
  const listed = kind ? files.filter(([path]) => kindOf(path) === kind) : files;
  const shown = listed.slice(start, start + most).map(([path, f]) => ({ path, name: path.split('/').at(-1), kind: kindOf(path), size: f.size, mtime: f.mtime, created: f.created, big: f.size > big, ...state(path) }));
  const counts = {}; for (const [path] of files) { const k = kindOf(path); counts[k] = (counts[k] ?? 0) + 1; }
  const place = { items: files.length + folders.size, folders: folders.size, files: files.length, bytes: files.reduce((n, [, f]) => n + (f.size || 0), 0), kinds: counts,
    picked: shown.filter((f) => f.picked).length, synced: shown.filter((f) => f.synced).length };
  return { under, find, folders: [...folders.values()].sort((a, b) => a.name.localeCompare(b.name)), files: shown, more: Math.max(0, listed.length - start - most), place };
}
