// What a file sent to a room is, from its own bytes (data/media.json): its kind (picture, video, file), the type it is
// served as, and a picture's measures, read from its head. A name's ending only says what the file claims to be;
// the first bytes must agree (an ending with no row in `magic` is text, and goes out only as a download).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const MEDIA = JSON.parse(readFileSync(join(here, '..', 'data', 'media.json'), 'utf8'));

/** A name as it may be shown: no folders, no control characters, no longer than the data says, its ending kept. */
export const nameOf = (raw) => {
  const base = String(raw ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f"<>|]/g, '').trim();
  if (base.length <= MEDIA.name) return base;
  const dot = base.lastIndexOf('.'); const end = dot > 0 ? base.slice(dot) : '';
  return base.slice(0, MEDIA.name - end.length) + end;
};
/** A name's ending, small. */
export const endingOf = (name) => { const dot = name.lastIndexOf('.'); return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''; };
/** The kind an ending is, and the type it is served as; nothing for an ending no kind takes. */
export const claimed = (ending) => {
  for (const [kind, k] of Object.entries(MEDIA.kind)) if (k.type[ending]) return { kind, type: k.type[ending], most: k.most };
  return null;
};

const holds = (head, { at, hex, text }) => {
  const want = hex ? Buffer.from(hex, 'hex') : Buffer.from(text, 'latin1');
  return head.length >= at + want.length && head.subarray(at, at + want.length).equals(want);
};
/** Whether a file's first bytes are what its ending says: the ending's magic row holds, or it has none and the
 *  bytes hold no NUL (text). */
export const truthful = (ending, head) => {
  const row = MEDIA.magic.find((m) => m.ending.includes(ending));
  if (!row) return !head.includes(0);
  return holds(head, row) && (!row.then || holds(head, row.then));
};

/** A picture's width and height from its head (PNG, GIF, WebP, JPEG); nothing where the head does not say. */
export function measureOf(ending, b) {
  const ok = (w, h) => (w > 0 && h > 0 ? { w, h } : null);
  try {
    switch (ending) {
      case 'png': return ok(b.readUInt32BE(16), b.readUInt32BE(20));
      case 'gif': return ok(b.readUInt16LE(6), b.readUInt16LE(8));
      case 'webp': {
        const chunk = b.toString('latin1', 12, 16);
        if (chunk === 'VP8X') return ok(1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
        if (chunk === 'VP8L') { const n = b.readUInt32LE(21); return ok(1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)); }
        if (chunk === 'VP8 ') return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
        return null;
      }
      case 'jpg': case 'jpeg': {
        let i = 2;
        while (i + 9 < b.length) {
          if (b[i] !== 0xff) { i++; continue; }
          const marker = b[i + 1]; const len = b.readUInt16BE(i + 2);
          // A frame's start (SOF0-SOF15 but DHT, JPG and DAC) holds the height, then the width.
          if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return ok(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
          i += 2 + len;
        }
        return null;
      }
      default: return null;
    }
  } catch { return null; }
}

/** A video's measures as its sender tells them (the server does not open videos): whole numbers within bounds. */
export const toldOf = (q) => {
  const n = (v, most) => { const x = Math.round(Number(v)); return Number.isFinite(x) && x > 0 && x <= most ? x : null; };
  const w = n(q.get('w'), MEDIA.measure.side); const h = n(q.get('h'), MEDIA.measure.side); const ms = n(q.get('ms'), MEDIA.measure.ms);
  return { ...(w && h ? { w, h } : {}), ...(ms ? { ms } : {}) };
};
