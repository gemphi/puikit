import { Box, CommentsDrawer, PostList, formatCount } from '@pui/components';
import React from 'react';
import { assetUrl, type Block } from '../data';
import { useMe } from '../auth';
import { fetchRows, type Pull } from '../pulls';
import type { GridItem } from '../blocks/Grid';

type Row = Record<string, unknown> & { id: string };
/** Which record field fills which part of a post. Paths may go through a join: `club.name`. The counts, the sound and
 *  the person (`who`, a page of the app the author's picture leads to) are read by the immersive feed's rail alone. */
type FeedMap = { author?: string; avatar?: string; caption?: string; tags?: string; views?: string; image?: string;
  likes?: string; comments?: string; saves?: string; shares?: string; sound?: string; handle?: string; who?: string; said?: string };

const DEFAULT_MAP: FeedMap = { author: 'name', caption: 'caption', tags: 'tags', views: 'likes', image: 'image',
  likes: 'likes', comments: 'comments', saves: 'saves', shares: 'shares', sound: 'sound', handle: 'handle', who: 'who', said: 'said' };
const dig = (r: unknown, path?: string): unknown => (path ? path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), r) : undefined);
const text = (v: unknown) => (v == null || typeof v === 'object' ? '' : String(v));
const art = (v: unknown) => { const s = text(v); return !s ? undefined : /^[a-z]+:/.test(s) ? s : 'phiegg:' + s.replace(/^assets\//, ''); };

const postOf = (r: Row, map: FeedMap) => {
  const name = text(dig(r, map.author)) || text(r.slug) || 'Phiace';
  const views = Number(dig(r, map.views));
  const image = art(dig(r, map.image));
  return {
    id: r.id,
    author: { handle: name, name, avatar: assetUrl(art(dig(r, map.avatar))) },
    caption: text(dig(r, map.caption)),
    hashtags: ((dig(r, map.tags) as string[] | undefined) ?? []).map((t) => String(t).replace(/^#/, '')),
    poster: assetUrl(image),
    views: Number.isFinite(views) ? formatCount(views) : undefined,
  };
};

/** A post's sound line: `{ "title", "artist" }`, or a title alone, which is the author's own sound. */
const soundOf = (r: Row, map: FeedMap, by: string) => {
  const v = dig(r, map.sound);
  if (v && typeof v === 'object') { const o = v as Record<string, unknown>; return text(o.title) ? { title: text(o.title), artist: text(o.artist) || by } : undefined; }
  return text(v) ? { title: text(v), artist: by } : undefined;
};
const count = (r: Row, path: string | undefined, more = 0) => { const n = Number(dig(r, path)); return formatCount((Number.isFinite(n) ? n : 0) + more); };

type Said = { id: string; author: { handle: string; name: string }; body: string; likes: string; when?: string };
/** What a post's record says was written under it (`said`: `{ name, handle, text, likes, when }` each), as comments. */
const saidOf = (r: Row, map: FeedMap): Said[] => ((dig(r, map.said) as Record<string, unknown>[] | undefined) ?? []).map((c, i) => {
  const name = text(c.name) || 'Phiace';
  return { id: r.id + '/' + i, author: { handle: text(c.handle) || name, name }, body: text(c.text), likes: formatCount(Number(c.likes) || 0), when: text(c.when) || undefined };
});
/** What the viewer did to the posts of one feed: the posts liked, saved and sent on, the authors followed, and what
 *  they wrote under each post. Kept while the page is open: the rail answers a tap, and nothing is sent anywhere. */
type Mine = { like: Record<string, boolean>; save: Record<string, boolean>; share: Record<string, boolean>; follow: Record<string, boolean>; said: Record<string, Said[]> };
const NONE: Mine = { like: {}, save: {}, share: {}, follow: {}, said: {} };

/**
 * The feed every app shares. Config: { "kind": "feed", "pull": { "kind": "shot", "n": 12, "sort": "likes",
 * "join": ["clubId"] }, "map": { "author": "club.name", "image": "club.image" }, "variant": "card" }. Any kind can be
 * a feed; a post opens the record's sheet like any other record.
 *
 * `"variant": "immersive"` is the snap feed, one post a screen, with the rail beside each: like, comments, save and
 * share with their counts (`likes`, `comments`, `saves`, `shares` of the record), the author to follow, and the
 * post's `sound`. Written posts (`items`, no `pull`) have no record behind them, so a press on one opens nothing.
 */
export const Feed: React.FC<{ b: Block; onOpen: (it: GridItem) => void }> = ({ b, onOpen }) => {
  const pull = b.pull as Pull | undefined;
  const map: FeedMap = { ...DEFAULT_MAP, ...(b.map as FeedMap | undefined) };
  const [rows, setRows] = React.useState<Row[] | null>(b.items ?? null);
  const key = JSON.stringify(pull);
  React.useEffect(() => {
    if (!pull) return;
    void fetchRows(pull).then((r) => setRows((r?.rows as Row[] | undefined) ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const open = (id: string) => onOpen({ title: '', route: (pull?.kind ?? 'post') + '/' + encodeURIComponent(id) });
  const immersive = b.variant === 'immersive';
  const [mine, setMine] = React.useState<Mine>(NONE);
  const [talk, setTalk] = React.useState<string | null>(null);
  const me = useMe();
  // The snap feed is as tall as the page it is on: the room of the page's own scroll box (the shell's content under
  // its bar), measured, so one post fills one screen on a phone and on a desk alike. How it lays itself out in that
  // room (the rail beside the frame, or over it on a phone) is the library's own. The feed is drawn once its height
  // is known and never before: drawn at a guessed height and then resized, a browser can keep the guess.
  const stage = React.useRef<HTMLDivElement>(null);
  const [tall, setTall] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    if (!immersive) return;
    let page = stage.current?.parentElement ?? null;
    // The nearest box that clips what is in it: the page's scroll box, which is locked (hidden) while a menu is open.
    // A page with no such box (a bare one) has the window.
    while (page && !/auto|scroll|hidden|clip/.test(getComputedStyle(page).overflowY)) page = page.parentElement;
    const box = page ?? document.documentElement;
    const fit = () => { const c = getComputedStyle(box); setTall(Math.max(0, box.clientHeight - parseFloat(c.paddingTop) - parseFloat(c.paddingBottom))); };
    fit();
    const seen = new ResizeObserver(fit); seen.observe(box);
    return () => seen.disconnect();
  }, [immersive]);
  if (!immersive) return (
    <PostList
      variant={b.variant ?? 'card'}
      columns={b.columns}
      loading={rows === null}
      posts={(rows ?? []).map((r) => ({ ...postOf(r, map), onOpen: open }))}
      empty={{ title: b.emptyTitle ?? 'Nothing here yet' }}
    />
  );

  const flip = (what: 'like' | 'save' | 'follow', id: string) => setMine((m) => ({ ...m, [what]: { ...m[what], [id]: !m[what][id] } }));
  // Sending a post on hands its address to the phone's own share sheet, or copies it where there is none.
  const share = (id: string) => {
    const url = window.location.href;
    try { if (navigator.share) void navigator.share({ url }).catch(() => undefined); else void navigator.clipboard?.writeText(url); } catch { /* nowhere to send it */ }
    setMine((m) => ({ ...m, share: { ...m.share, [id]: true } }));
  };
  const say = (id: string, body: string) => setMine((m) => {
    const name = me?.name || 'You'; const list = m.said[id] ?? [];
    return { ...m, said: { ...m.said, [id]: [...list, { id: id + '/mine/' + list.length, author: { handle: me?.handle || name, name }, body, likes: '0', when: 'now' }] } };
  });
  const posts = (rows ?? []).map((r) => {
    const post = postOf(r, map); const by = text(dig(r, map.handle)) || post.author.handle; const who = text(dig(r, map.who));
    return {
      ...post,
      author: { ...post.author, handle: by },
      sound: soundOf(r, map, post.author.name),
      onOpen: pull ? open : undefined,
      rail: {
        counts: { likes: count(r, map.likes, mine.like[r.id] ? 1 : 0), comments: count(r, map.comments, mine.said[r.id]?.length), saves: count(r, map.saves, mine.save[r.id] ? 1 : 0), shares: count(r, map.shares, mine.share[r.id] ? 1 : 0) },
        liked: !!mine.like[r.id], saved: !!mine.save[r.id], following: !!mine.follow[by],
        onLike: () => flip('like', r.id), onSave: () => flip('save', r.id), onFollow: () => flip('follow', by),
        onComment: () => setTalk(r.id), onShare: () => share(r.id),
        onOpenAuthor: who ? () => onOpen({ title: '', route: who }) : undefined,
      },
    };
  });
  const told = rows?.find((r) => r.id === talk);
  return (
    <Box ref={stage} style={{ height: tall ?? 0, flex: 'none' }}>
      {tall === null ? null : <PostList variant="immersive" loading={rows === null} posts={posts} empty={{ title: b.emptyTitle ?? 'Nothing here yet' }} />}
      <CommentsDrawer
        isOpen={!!told}
        onClose={() => setTalk(null)}
        comments={told ? [...saidOf(told, map), ...(mine.said[told.id] ?? [])] : []}
        onSubmit={told ? (body) => say(told.id, body) : undefined}
        labels={{ title: () => (told ? count(told, map.comments, mine.said[told.id]?.length) + ' comments' : ''), empty: 'Nothing to read here yet' }}
      />
    </Box>
  );
};
