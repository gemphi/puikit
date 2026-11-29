import { apiGet, apiPost, apiUrl } from '@phi-kit/api';
import work from '../data/work.json';

/** The work machines Phiora keeps (phiora-server/src/machine.mjs, machine-view.mjs, machine-peek.mjs), as the admin routes answer. */
/** A folder a machine lists; `auto` where somebody turned its auto sync on (every file in it is then sent by itself). */
export type Folder = { path: string; label?: string; auto?: boolean };
export type LogRow = { at: number; who: string; what: string; path?: string };
export type Version = { sha: string; size: number; mtime: number; at: number };
export type Machine = {
  id: string; name: string; state: 'invited' | 'active' | 'revoked'; person?: string; connected?: { at: number; by: string } | null; recording: boolean; behind: boolean;
  folders: Folder[]; found: { path: string; files: number }[]; host?: string; user?: { id: string; name: string; handle: string | null };
  lastSeen?: number; status?: { pending: number; error: string }; files: number; bytes: number; pick?: string[]; log?: LogRow[];
};
/** How a preview stands: here, the machine has none, arriving, asked for, or not asked. */
export type Peek = 'ready' | 'none' | 'coming' | 'asked' | '';
/** A file of a place, with how it stands. */
export type PlaceFile = {
  path: string; name: string; kind: string; size: number; mtime: number; created: number; big: boolean; picked: boolean; auto: boolean; synced: boolean; versions: number;
  thumb: Peek; file: Peek; fileGot?: number; fileSize?: number;
};
export type PlaceFolder = { path: string; name: string; files: number; bytes: number; newest: number };
/** One place of a machine: a folder's folders and files (or what a search found), and its counts. */
export type Place = {
  under: string; find: string; folders: PlaceFolder[]; files: PlaceFile[]; more: number;
  place: { items: number; folders: number; files: number; bytes: number; kinds: Record<string, number>; picked: number; synced: number };
};
export type TreeFolder = { path: string; files: number; bytes: number };

export const listMachines = () => apiGet<{ machines: Machine[] }>('/machine/').then((r) => r?.machines);
export const readMachine = (id: string) => apiGet<Machine>(`/machine/${id}`);
/** An invitation for a person, by their handle or email: when they sign in on Phiogy and consent, the machine is theirs. */
export const invite = (person: string) => apiPost<{ id: string; person: string }>('/machine/enroll', { name: person, person });
export const sync = (id: string) => apiPost(`/machine/${id}/sync`, {});
/** Bring these files over from the machine, once each (`on: false` calls it off). */
export const pull = (id: string, paths: string[], on = true) => apiPost(`/machine/${id}/pull`, { paths, on });
export const revoke = (id: string) => apiPost(`/machine/${id}/revoke`, {});
export const record = (id: string, on: boolean) => apiPost(`/machine/${id}/recording`, { on });
/** The folders the machine lists, each with its auto sync. */
export const choose = (id: string, folders: Folder[]) => apiPost(`/machine/${id}/folders`, { folders });
/** The machine's folders, every one, with their counts: the tree on the left. */
export const readTree = (id: string) => apiGet<{ folders: TreeFolder[] }>(`/machine/${id}/tree`).then((r) => r?.folders ?? []);
/** One place: under a folder, or what a search finds anywhere; one kind where asked; its first `count` files, in order. */
export const browse = (id: string, under: string, find: string, sort: string, kind: string, count: number) =>
  apiGet<Place>(`/machine/${id}/browse?${new URLSearchParams({ under, find, sort, kind, count: String(count) })}`);
/** Ask the machine for pictures of these files, or for one file itself, to show before it is synced. */
export const askPeek = (id: string, paths: string[], kind: 'thumb' | 'file') => apiPost<{ asked: number }>(`/machine/${id}/peek`, { paths, kind });
/** Where a preview is read from (the file's time keeps an old one from being shown for a changed file). */
export const peekUrl = (id: string, f: Pick<PlaceFile, 'path' | 'mtime'>, kind: 'thumb' | 'file', download = false) =>
  apiUrl(`/machine/${id}/peek?${new URLSearchParams({ path: f.path, kind, t: String(f.mtime), ...(download ? { download: '1' } : {}) })}`);
/** A synced file, to show or play (`inline`), else to download. */
export const fileUrl = (id: string, path: string, inline: boolean) => apiUrl(`/machine/${id}/file?${new URLSearchParams({ path, ...(inline ? { inline: '1' } : {}) })}`);

/** Whether a machine was heard from lately enough to call it online. */
export const isOnline = (m: Machine) => !!m.lastSeen && Date.now() - m.lastSeen < work.online.seconds * 1000;

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
/** Bytes as a person reads them: 1.4 GB. */
export const size = (bytes: number): string => {
  const i = Math.min(UNITS.length - 1, bytes > 0 ? Math.floor(Math.log(bytes) / Math.log(1024)) : 0);
  return `${(bytes / 1024 ** i).toFixed(i ? 1 : 0)} ${UNITS[i]}`;
};
/** A time as how long ago it was, in the page's own words. */
export const ago = (at?: number): string => {
  if (!at) return work.field.never;
  const minutes = Math.floor((Date.now() - at) / 60000);
  return minutes < 1 ? work.field.now : work.field.ago.replace('{n}', String(minutes));
};
/** A word with its blanks filled: say('{n} files', { n: 3 }). */
export const say = (line: string, fill: Record<string, string | number>) => Object.entries(fill).reduce((s, [k, v]) => s.replace('{' + k + '}', String(v)), line);
