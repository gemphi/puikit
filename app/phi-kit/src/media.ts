/**
 * Pictures, videos and files shared in a room (`app/phiora-server/src/media.mjs`): a file goes to the room first, with
 * how far it has gone as it goes, and the message then carries it by its id. A video is measured here and a frame of
 * it sent as its poster, so a window or a phone that cannot open the video still shows it. Only the room's people
 * read what was shared: each file is read through Phiora, under the room's own rule, never from a public address.
 * Without Phiora the stand-in keeps the file on this page only.
 */
import { apiUrl, hasApi } from './api';
import words from './words.json';

/** A file a message carries, as Phiora keeps it: its id in the room, its kind, type, name, size, a picture's or
 *  video's measures (a video's length in ms) and a video's poster (a picture's id). */
export type Carried = { id: string; kind: 'picture' | 'video' | 'file'; type: string; name: string; size: number; w?: number; h?: number; ms?: number; poster?: string; local?: string };
/** What the sending of one file says: done, or not, and why. */
export type Sent = { ok: true; media: Carried } | { ok: false; message: string };

const pathOf = (store: string) => '/room/' + store.split('/').map(encodeURIComponent).join('/') + '/media';
/** Where a shared file of a room is read (`download`: as a download, whatever its kind). */
export const mediaUrl = (store: string, id: string, download = false, local?: string) => local ?? apiUrl(pathOf(store) + '/' + encodeURIComponent(id) + (download ? '?download' : ''));
/** How big a file is, in the words the kit's file says it. */
export const sizeOf = (n: number) => {
  const unit = words.room.size; let i = 0; let x = n;
  while (x >= 1024 && i < unit.length - 1) { x /= 1024; i++; }
  return (i ? x.toFixed(x < 10 ? 1 : 0) : String(x)) + ' ' + unit[i];
};
/** The kind a file is, as the device says (the server decides it again from its bytes). */
export const kindOf = (f: File): Carried['kind'] => (f.type.startsWith('image/') ? 'picture' : f.type.startsWith('video/') ? 'video' : 'file');

/** Send one file to a room, saying how far it has gone (0 to 1), and hear what Phiora kept. */
export const sendFile = (store: string, file: Blob, name: string, told: Record<string, number> = {}, onPart?: (part: number) => void): Promise<Sent> => {
  if (!hasApi) {
    const local = URL.createObjectURL(file);
    return Promise.resolve({ ok: true, media: { id: 'local-' + Date.now() + '-' + name, kind: kindOf(new File([file], name, { type: file.type })), type: file.type, name, size: file.size, local, ...told } });
  }
  const q = new URLSearchParams({ name, ...Object.fromEntries(Object.entries(told).map(([k, v]) => [k, String(v)])) });
  return new Promise((ok) => {
    const x = new XMLHttpRequest();
    x.open('POST', apiUrl(pathOf(store) + '?' + q.toString())); x.withCredentials = true;
    x.setRequestHeader('content-type', file.type || 'application/octet-stream');
    x.upload.onprogress = (e) => { if (e.lengthComputable) onPart?.(e.loaded / e.total); };
    x.onload = () => {
      let said: { media?: Carried; message?: string } = {};
      try { said = JSON.parse(x.responseText); } catch { /* not JSON: said below */ }
      ok(x.status === 201 && said.media ? { ok: true, media: said.media } : { ok: false, message: said.message ?? words.room.unsentWhy });
    };
    x.onerror = () => ok({ ok: false, message: words.room.unsentWhy });
    x.send(file);
  });
};

/** A video's measures and a frame of it (a second in, or its middle when shorter) as a picture: nothing where this
 *  browser cannot open it. */
export const frameOf = (file: File): Promise<{ w: number; h: number; ms: number; poster: Blob | null } | null> => new Promise((ok) => {
  const v = document.createElement('video'); const src = URL.createObjectURL(file);
  const done = (r: Awaited<ReturnType<typeof frameOf>>) => { URL.revokeObjectURL(src); ok(r); };
  v.muted = true; v.preload = 'metadata'; v.playsInline = true;
  v.onerror = () => done(null);
  v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 2); };
  v.onseeked = () => {
    const w = v.videoWidth; const h = v.videoHeight; const ms = Math.round((v.duration || 0) * 1000);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d')?.drawImage(v, 0, 0, w, h);
    c.toBlob((poster) => done({ w, h, ms, poster }), 'image/jpeg', 0.86);
  };
  v.src = src;
});

/** Send what the person chose: each picture and file as it is, each video with its measures and poster. What came
 *  back for each, in order (what a message then carries), and why any was refused; `onPart` says how far each has gone. */
export const sendAll = async (store: string, files: File[], onPart: (name: string, part: number) => void): Promise<{ media: Carried[]; refused: string[] }> => {
  const media: Carried[] = []; const refused: string[] = [];
  for (const f of files) {
    const frame = kindOf(f) === 'video' ? await frameOf(f) : null;
    const poster = frame?.poster ? await sendFile(store, frame.poster, f.name.replace(/\.[^.]+$/, '') + '-poster.jpg', { poster: 1 }) : null;
    const sent = await sendFile(store, f, f.name, frame ? { w: frame.w, h: frame.h, ms: frame.ms } : {}, (part) => onPart(f.name, part));
    // Phiora reads only each one's id and poster; the rest shows it at once, before the room is read again.
    if (sent.ok) media.push({ ...sent.media, ...(poster?.ok && hasApi ? { poster: poster.media.id } : {}) });
    else refused.push(words.room.unsent.replace('{name}', f.name).replace('{why}', sent.message));
  }
  return { media, refused };
};
