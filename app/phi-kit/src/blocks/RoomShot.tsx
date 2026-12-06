import React from 'react';
import { Clip, FileCard, Frame, Lightbox, Picture, Pressable, Stack, type LightboxItem } from '@pui/components';
import { assetUrl } from '../data';
import { mediaUrl, sizeOf, type Carried } from '../media';
import words from '../words.json';

const W = words.view;
const say = (s: string, k: string, v: string) => s.replace('{' + k + '}', v);

/** A picture or a video that was posted: its file (as app data names it, or `url` already where it is read), and who
 *  posted it and when. A video plays in the viewer; its poster stands for it. */
export type Seen = { src: string; name?: string; when?: string; face?: React.ReactNode; url?: boolean; video?: boolean; poster?: string; file?: string; download?: string };

/** What a room's message carries, as the viewer and the strip read it: its pictures and videos, each read through
 *  Phiora under the room's rule (`media.ts`). */
export const seenOf = (store: string, list: Carried[], who: Omit<Seen, 'src'>): Seen[] => list.filter((x) => x.kind !== 'file').map((x) => ({
  ...who, url: true, src: mediaUrl(store, x.id, false, x.local), file: x.name, download: mediaUrl(store, x.id, true, x.local),
  ...(x.kind === 'video' ? { video: true, poster: x.poster ? mediaUrl(store, x.poster) : undefined } : {}),
}));

/** The viewer over the app, on one of `seen`. */
const View: React.FC<{ seen: Seen[]; at: number | null; onAt: (at: number | null) => void; label: string }> = ({ seen, at, onAt, label }) => {
  const item: LightboxItem[] = seen.map((s) => ({ ...s, src: s.url ? s.src : assetUrl(s.src), alt: s.name }));
  return at != null ? <Lightbox list={item} index={at} onIndex={onAt} onClose={() => onAt(null)} label={label} labels={W} /> : null;
};

/**
 * The pictures of a message (or a person's, on their profile): each whole in its own frame, never cropped. A press
 * on one opens it over the app in the kit's viewer, where every picture of `all` can be stepped through (a room
 * gives all of its own, so the strip at the viewer's foot is the room's); with no `all` they are the ones shown here.
 */
export const Shot: React.FC<{ list: string[]; alt: string; all?: Seen[]; label?: string }> = ({ list, alt, all, label }) => {
  const seen: Seen[] = all?.length ? all : list.map((src) => ({ src, name: alt }));
  const [at, setAt] = React.useState<number | null>(null);
  return (
    <>
      <Stack direction="row" gap={2} wrap>
        {list.map((src) => (
          <Pressable key={src} aria-label={say(W.see, 'name', alt)} onClick={() => setAt(Math.max(0, seen.findIndex((s) => s.src === src)))}>
            <Frame ratio="1/1" width="min(12.5rem, 100%)" rounded="md"><Picture src={assetUrl(src)} alt={alt} /></Frame>
          </Pressable>))}
      </Stack>
      <View seen={seen} at={at} onAt={setAt} label={label ?? say(W.of, 'name', alt)} />
    </>
  );
};

/**
 * What people shared in a room's message: pictures and videos in frames of their own shape (a press opens the viewer
 * on the room's whole strip, where a video plays), and files as cards with their name, size and a download. Every
 * file is read through Phiora, so only the room's people reach it.
 */
export const Carry: React.FC<{ store: string; list: Carried[]; alt: string; all: Seen[]; label: string }> = ({ store, list, alt, all, label }) => {
  const [at, setAt] = React.useState<number | null>(null);
  const shown = list.filter((x) => x.kind !== 'file'); const files = list.filter((x) => x.kind === 'file');
  const ratio = (x: Carried) => (x.w && x.h ? Math.min(2, Math.max(0.5, x.w / x.h)) : 1);
  return (
    <Stack direction="column" gap={2}>
      {shown.length ? <Stack direction="row" gap={2} wrap>
        {shown.map((x) => {
          const src = mediaUrl(store, x.id, false, x.local);
          const open = () => setAt(Math.max(0, all.findIndex((s) => s.src === src)));
          const what = say(x.kind === 'video' ? words.room.play : W.see, 'name', alt);
          return (
            <Pressable key={x.id} aria-label={what} onClick={open}>
              <Frame ratio={String(ratio(x))} width="min(16rem, 100%)" rounded="md">
                {x.kind === 'video' ? <Clip src={src} poster={x.poster ? mediaUrl(store, x.poster) : undefined} label={x.name} /> : <Picture src={src} alt={x.name} />}
              </Frame>
            </Pressable>);
        })}
      </Stack> : null}
      {files.map((x) => <FileCard key={x.id} name={x.name} size={sizeOf(x.size)} href={mediaUrl(store, x.id, true, x.local)} download={words.room.download} />)}
      <View seen={all} at={at} onAt={setAt} label={label} />
    </Stack>
  );
};
