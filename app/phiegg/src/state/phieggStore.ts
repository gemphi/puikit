import { DRAWER_EXIT_MS } from '@pui/components';
import { createStore } from '@pui/store';
import { D, FLAGSHIP_ID, greetingOf, lookStore, person, postById, site, storySets, t, itemOf } from '../lib/data';
import { poolStory } from '../lib/market';
import { reply, type AgentResult } from '../lib/agent';
import { chat as modelChat, hasApi, persisted } from '@phi-kit/api';
import { kindOfId, liveCreate, liveRemove } from '../lib/live';
import { PARAM_OF, PATH_OF } from '../lib/route';
import type { Shot } from '../types/phiegg';
import type { AgentChatMessage, Comment, ID, Nest, NestKind, NestMessage, StoryFrame } from '../types/phiegg';
import { record } from '../lib/activity';
import { ONBOARDING } from '../lib/onboarding';
import { PLACE } from '../lib/place';
import { openSignIn as signIn } from '@phi-kit/signin';
/** Every page param a history step keeps. */
const PARAM_KEYS = [...Object.values(PARAM_OF), 'feedKind'] as (keyof Params)[];
/** The address is a plain path (/club/<id>, /feed), never a hash; an old #/club/<id> link still opens its page. */
const BASE = PLACE;
const here = () => (typeof location === 'undefined' ? '' : /^#\//.test(location.hash) ? location.hash.slice(2) : location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : '');
const parseRoute = (path: string): { tab: string; params: Record<string, string> } => {
  const [tab = '', id] = path.replace(/^\/+/, '').split('/');
  return { tab, params: id && PARAM_OF[tab] ? { [PARAM_OF[tab]]: decodeURIComponent(id) } : {} };
};
const START = parseRoute(here());
const startTab = () => START.tab || (ONBOARDING.get().done ? 'feed' : 'welcome');
/** Keep the address on the page you are on (replaceState: no reload, no hashchange loop). */
const writeRoute = (tab: string, state: Record<string, unknown>) => {
  if (typeof history === 'undefined') return;
  const key = PARAM_OF[tab]; const id = key ? state[key] : undefined;
  const next = BASE + tab + (typeof id === 'string' && id ? '/' + encodeURIComponent(id) : '');
  if (location.pathname !== next || location.hash) history.replaceState(null, '', next + location.search);
};

/** Anything the details column can show: a person, host, cast, club, world, look… (the relations kinds). */
export type DetailRef = { kind: string; id: ID };
export type Frame = StoryFrame & { set: string; setK: number; i: number };
export type Overlay =
  | { kind: 'none' }
  | { kind: 'story'; uid: ID; frames: Frame[]; idx: number; paused: boolean }
  /** A post's comments, opened from the post's page or its card. */
  | { kind: 'comments'; postId: ID; slide: number }
  /** The agent chat sheet: agents · chat · details. `detail` is the right column's back stack (last = shown). */
  | { kind: 'chat'; agentId: ID; detail: DetailRef[] }
  | { kind: 'nest'; hostId: ID; parentId: ID | null; nestKind: NestKind }
  | { kind: 'person'; id: ID }
  | { kind: 'editProfile' }
  /** Create a record of any declared kind: the form comes from data/kinds.json. */
  | { kind: 'create'; createKind: string; initial?: Record<string, unknown>; back?: { recordKind: string; id: ID } }
  /** Any record of any declared kind: its fields as declared, links resolved, edit and remove. */
  | { kind: 'record'; recordKind: string; id: ID }
  | { kind: 'editClub'; id: ID }
  | { kind: 'cart' }
  /** Fungible swap: give an item you hold (`giveId`), pick what to take. */
  | { kind: 'swap'; giveId: ID; getId?: ID }
  /** A pool stat and the quest it links to. */
  | { kind: 'stat'; poolId: ID; metricId: string }
  /** A "see all" list (drops, clubs, events…) in the shared browse sheet. */
  | { kind: 'list'; list: string };
export interface Appearance { radius: string; gradient: string; motion: string; sidebar: string; content: string; opacity: string }
type Flags = Record<string, boolean>;
export type FlagKey = 'liked' | 'saved' | 'follow' | 'rsvp';
export interface Params { worldId?: ID; showId?: ID; clubId?: ID; profileId?: ID; cityId?: ID; storeId?: ID; poolId?: ID; nestId?: ID; hostId?: ID; feedKind?: string; postId?: ID; lookId?: ID; assetId?: ID; titleId?: ID; placeId?: ID; recordId?: ID }

export interface PhieggState extends Required<Params> {
  tab: string; liked: Flags; saved: Flags; follow: Flags; rsvp: Flags;
  /** The shop's tab (a kind) and category, shared by the shop page and the shop's own menu in the sidebar. */
  shopView: { tab: string; cat: string }; setShopView: (v: Partial<{ tab: string; cat: string }>) => void;
  /** Bumped when lib/heavy.ts or lib/live.ts lands new data, so open pages re-render over the fresh indexes. */
  dataRev: number;
  nests: Nest[]; nestMsgs: Record<ID, NestMessage[]>; comments: Record<ID, Comment[]>; chats: Record<ID, AgentChatMessage[]>;
  overlay: Overlay; /** The overlay that is sliding out (it stays a moment so its drawer leaves the way it came). */ closingOverlay: Overlay | null; toast: string | null; rail: string; searchQ: string; appearance: Appearance; view: { mode: 'tile' | 'list' | 'deck' | 'grid' | 'slide'; cols: number }; setView: (v: { mode: 'tile' | 'list' | 'deck' | 'grid' | 'slide'; cols: number }) => void;
  setRail: (r: string) => void; setAppearance: (k: keyof Appearance, v: string) => void; openPerson: (id: ID) => void; openSignIn: () => void; openEditProfile: () => void; openEditClub: (id: ID) => void; openCreate: (createKind: string, initial?: Record<string, unknown>, back?: { recordKind: string; id: ID }) => void; openRecord: (recordKind: string, id: ID) => void;
  /** Open any record: its own page when its kind has one (data/route.json), a person's profile or chat, else its record page. */
  openRef: (ref: DetailRef) => void; openId: (id: ID) => void;
  /** Delete your own shot from the one database (and the feed). */
  removeShot: (id: ID) => void;
  /** Share a shot from the composer: a real record in the one database when Phiora is on. */
  postShot: (text: string) => void;
  openLook: (id: ID) => void; openAsset: (id: ID) => void; openSwap: (giveId: ID, getId?: ID) => void; openStat: (poolId: ID, metricId: string) => void; openList: (list: string) => void; openCart: () => void; openSeries: (id: ID) => void; openPlace: (id: ID) => void;
  hist: { tab: string; p: Params }[]; back: () => void;
  go: (tab: string, p?: Params) => void; toggle: (k: FlagKey, id: ID) => void; flash: (m: string) => void; close: () => void;
  /** A post click goes to the post's page; what you do from there opens in sheets. */
  openPost: (id: ID) => void; openComments: (id: ID, slide?: number) => void;
  openStory: (uid: ID, from?: number) => void; storyStep: (d: number) => void; pause: (p: boolean) => void;
  openChat: (id: ID, text?: string, details?: boolean) => void;
  /** Push a record onto the chat sheet's details column (opens the sheet if needed). */
  openDetails: (ref: DetailRef) => void; detailBack: () => void; closeDetails: () => void; sendChat: (id: ID, text: string) => void; comment: (postId: ID, text: string, parentId?: ID) => void;
  nestMsg: (nestId: ID, text: string) => void; openNest: (hostId: ID, parentId: ID | null, k: NestKind) => void;
  createNest: (name: string, k: NestKind) => void; summon: (agentId: ID) => void;
}

/** Likes, saves, follows, RSVPs and agent chats, Phiora `/state/flags` + `/state/chats` when VITE_PHI_API is set, localStorage otherwise. */
type FlagSet = Record<FlagKey, Flags>;
const FLAGS = persisted<FlagSet>('flags', { liked: {}, saved: {}, follow: {}, rsvp: {} });
const CHATS = persisted<Record<ID, AgentChatMessage[]>>('chats', {});
/** Appearance (radius, gradient, motion, shades, opacity) follows the user across reloads and devices. */
const APPEARANCE = persisted<Appearance>('appearance', { radius: site.appearance.defaults.radius, gradient: site.appearance.defaults.gradient, motion: site.appearance.defaults.motion,
  sidebar: site.appearance.defaults.sidebar, content: site.appearance.defaults.content, opacity: site.appearance.defaults.opacity });

/** Agents hand back web-style hrefs ("/world?id=…"); map them onto tabs. */
const hrefToNav = (href: string): [string, Params] => {
  const [path, q] = href.split('?id=');
  const tab = path.replace('/', '');
  return [tab, q ? { [PARAM_OF[tab] ?? 'profileId']: q } : {}];
};

export const phieggStore = createStore<PhieggState>((set, get) => ({
  // The public home page is where a first visit lands; `#tab` in the address opens a page directly.
  tab: startTab(), dataRev: 0, worldId: D.core.worlds[0].id, showId: D.shows.shows[0]?.id ?? '', clubId: D.club.clubId, profileId: D.profile.userId, cityId: D.core.worlds[0].cities[0].id, storeId: FLAGSHIP_ID, poolId: D.pools.pools[0].id, nestId: '', hostId: D.hosts.hosts[0]?.id ?? '', postId: '', lookId: '', assetId: '', titleId: '', placeId: '', recordId: '', ...START.params,
  ...FLAGS.get(), nests: D.hosts.nests.slice(), nestMsgs: { ...D.hosts.messages }, comments: {}, chats: CHATS.get(),
  overlay: { kind: 'none' }, closingOverlay: null, toast: null, rail: 'home', searchQ: '', feedKind: 'all', shopView: { tab: '', cat: '' },
  appearance: APPEARANCE.get(),
  view: { mode: 'grid', cols: 4 }, setView: (view) => set({ view }),
  setRail: (rail) => set({ rail }),
  setAppearance: (k, v) => set({ appearance: { ...get().appearance, [k]: v } }),
  // Agents open in the chat sheet with their details beside the chat; people open their profile drawer.
  openPerson: (id) => (itemOf('agent', id) ? get().openChat(id, undefined, true) : set({ overlay: { kind: 'person', id } })),
  // A look, an asset, a title or a place is an entity: clicking one opens its page. Sheets are for what you do there.
  // An item opens in its own shop: the header's bag and the brand's menu are that shop's, wherever it was opened from.
  openLook: (id) => { record('view', id, { refKind: 'look' }); get().closeDetails(); set({ overlay: { kind: 'none' } }); const l = itemOf('look', id); get().go('look', { lookId: id, ...(l ? { storeId: lookStore(l).id } : {}) }); },
  openSwap: (giveId, getId) => set({ overlay: { kind: 'swap', giveId, getId } }),
  openStat: (poolId, metricId) => set({ overlay: { kind: 'stat', poolId, metricId } }),
  openList: (list) => set({ overlay: { kind: 'list', list } }),
  openCart: () => set({ overlay: { kind: 'cart' } }),
  // Every sign-in is the kit's one (phi-kit signin.tsx): here, or at the sign-in site and back.
  openSignIn: () => signIn(),
  openEditProfile: () => set({ overlay: { kind: 'editProfile' } }),
  openCreate: (createKind, initial, back) => set({ overlay: { kind: 'create', createKind, initial, back } }),
  openRecord: (recordKind, id) => set({ overlay: { kind: 'record', recordKind, id } }),
  openRef: ({ kind, id }) => {
    // Kinds that do more than change the page when they open (a person's chat, a look's shop, a post's view count).
    const own: Record<string, (id: ID) => void> = { person: get().openPerson, agent: get().openPerson, look: get().openLook, post: get().openPost, feedPost: get().openPost };
    if (own[kind]) { own[kind](id); return; }
    const tab = PATH_OF[kind];
    if (tab && PARAM_OF[tab]) { get().closeDetails(); set({ overlay: { kind: 'none' } }); get().go(tab, { [PARAM_OF[tab]]: id } as never); return; }
    get().openRecord(kind, id);
  },
  openId: (id) => { const kind = kindOfId(id); if (kind) get().openRef({ kind, id }); },
  openEditClub: (id) => set({ overlay: { kind: 'editClub', id } }),
  setShopView: (v) => set({ shopView: { ...get().shopView, ...v } }),
  removeShot: (id) => {
    const done = () => { set({ overlay: { kind: 'none' }, dataRev: Date.now() }); if (get().tab === 'post') get().back(); get().flash(t('shotRemoved')); };
    if (!hasApi) { const i = D.feed.shots.findIndex((x) => x.id === id); if (i >= 0) D.feed.shots.splice(i, 1); done(); return; }
    void liveRemove('shot', id).then((r) => {
      if (r.ok) done();
      else if (r.status === 401) signIn();
      else get().flash(r.message);
    });
  },
  postShot: (text) => { if (!text.trim()) return;
    const me = person(D.core.currentUserId); const clubId = me.clubIds[0] ?? null;
    const fields = { title: text.trim().split(/\s+/).slice(0, 6).join(' '), authorId: me.id, clubId, worldId: itemOf('club', clubId)?.worldIds?.[0] ?? null,
      media: { kind: 'image', tone: me.tone, ratio: '4/5', title: text.trim().split(/\s+/).slice(0, 4).join(' ') },
      caption: text.trim(), likes: 0, comments: 0, reshares: 0, createdAt: new Date().toISOString(), tags: [], lookItems: [] };
    const lead = (shot: Shot) => { const i = D.feed.shots.indexOf(shot); if (i > 0) { D.feed.shots.splice(i, 1); D.feed.shots.unshift(shot); } };
    if (hasApi) {
      void liveCreate('shot', fields).then((r) => {
        if (r.ok) { lead(r.item as unknown as Shot); set({ dataRev: Date.now() }); get().flash(t('shared')); }
        else if (r.status === 401) signIn();
        else get().flash(r.message);
      }); return; }
    const shot = { id: 's_' + Date.now(), ...fields } as unknown as Shot;
    D.feed.shots.unshift(shot); set({ dataRev: Date.now() }); get().flash(t('shared')); },
  openSeries: (id) => get().go('title', { titleId: id }),
  // A new asset opens on its own: the details panel and any sheet over the page close (the shell folds its menu).
  openAsset: (id) => { record('view', id, { refKind: 'asset' }); get().closeDetails(); set({ overlay: { kind: 'none' } }); get().go('asset', { assetId: id }); },
  openPlace: (id) => get().go('place', { placeId: id }),
  hist: [],
  go: (tab, p = {}) => { const g = get(); const hist = [...g.hist, { tab: g.tab, p: Object.fromEntries(PARAM_KEYS.map((k) => [k, g[k]])) as Params }].slice(-40);
    set({ tab, ...p, hist } as Partial<PhieggState>); writeRoute(tab, get() as unknown as Record<string, unknown>); get().close(); },
  back: () => { const hist = get().hist.slice(); const prev = hist.pop(); if (prev) { set({ tab: prev.tab, ...prev.p, hist } as Partial<PhieggState>); writeRoute(prev.tab, get() as unknown as Record<string, unknown>); get().close(); } },
  toggle: (k, id) => { const on = !get()[k][id]; record((({ liked: ['like', 'unlike'], saved: ['save', 'unsave'], follow: ['follow', 'unfollow'], rsvp: ['rsvp', 'unrsvp'] } as const)[k])[on ? 0 : 1], id);
    set({ [k]: { ...get()[k], [id]: on } } as Partial<PhieggState>); },
  flash: (toast) => { set({ toast }); setTimeout(() => get().toast === toast && set({ toast: null }), site.autoplay.toastMs); },
  // Closing slides the open sheet or drawer out first (DRAWER_EXIT_MS), then removes it; an overlay opened in the
  // meantime is a different object, so it is never the one removed.
  close: () => {
    const o = get().overlay; if (o.kind === 'none' || get().closingOverlay === o) return;
    set({ closingOverlay: o });
    setTimeout(() => { if (get().overlay === o) set({ overlay: { kind: 'none' } }); if (get().closingOverlay === o) set({ closingOverlay: null }); }, DRAWER_EXIT_MS);
  },
  openPost: (postId) => { record('open', postId, { refKind: 'post' }); get().go('post', { postId }); },
  openComments: (postId, slide = 0) => set({ overlay: { kind: 'comments', postId, slide } }),
  openStory: (uid, from = 0) => {
    const pool = itemOf('pool', uid);
    const frames = (pool ? poolStory(pool) : storySets(uid)).slice(from).flatMap((h, k) => h.frames.map((f, i) => ({ ...f, set: h.label, setK: k, i })));
    if (frames.length) set({ overlay: { kind: 'story', uid, frames, idx: 0, paused: false } }); else get().flash(t('noMoments'));
  },
  storyStep: (d) => { const o = get().overlay; if (o.kind !== 'story') return; const idx = o.idx + d;
    set({ overlay: idx >= o.frames.length ? { kind: 'none' } : { ...o, idx: Math.max(0, idx) } }); },
  pause: (paused) => { const o = get().overlay; if (o.kind === 'story') set({ overlay: { ...o, paused } }); },
  openChat: (agentId, text, details) => {
    const chats = get().chats; const o = get().overlay;
    const detail = details ? [{ kind: 'person', id: agentId }] : o.kind === 'chat' && o.agentId === agentId ? o.detail : [];
    set({ overlay: { kind: 'chat', agentId, detail }, chats: chats[agentId] ? chats : { ...chats, [agentId]: [{ role: 'agent', text: (() => { const a = itemOf('agent', agentId); return a ? greetingOf(a) : ''; })() }] } });
    if (text) get().sendChat(agentId, text);
  },
  openDetails: (ref) => {
    // A record with a page of its own is navigated to, never shown in the drawer; only people (and agents) and
    // kinds with no page yet open on the right.
    if (ref.kind !== 'person' && ref.kind !== 'agent' && PATH_OF[ref.kind] && PARAM_OF[PATH_OF[ref.kind]]) { get().openRef(ref); return; }
    const o = get().overlay;
    if (o.kind === 'chat') { const top = o.detail[o.detail.length - 1]; if (top?.kind === ref.kind && top.id === ref.id) return; set({ overlay: { ...o, detail: [...o.detail, ref] } }); return; }
    const recent = Object.keys(get().chats)[0] ?? D.agents.agents[0].id;
    get().openChat(recent); const o2 = get().overlay; if (o2.kind === 'chat') set({ overlay: { ...o2, detail: [ref] } });
  },
  detailBack: () => { const o = get().overlay; if (o.kind === 'chat') set({ overlay: { ...o, detail: o.detail.slice(0, -1) } }); },
  closeDetails: () => { const o = get().overlay; if (o.kind === 'chat') set({ overlay: { ...o, detail: [] } }); },
  sendChat: (agentId, text) => {
    const ag = itemOf('agent', agentId); if (!ag || !text.trim()) return; record('chat', agentId, { refKind: 'agent', note: text.slice(0, 120) });
    const apply = (r: AgentResult) => {
      const s = get();
      set({ chats: { ...s.chats, [agentId]: [...(s.chats[agentId] ?? []), ...r.msgs] }, rsvp: r.rsvp ? { ...s.rsvp, [r.rsvp]: true } : s.rsvp });
      if (r.href) { const [tab, p] = hrefToNav(r.href); set({ tab, ...p } as Partial<PhieggState>); }
    };
    const s0 = get(); const history = [...(s0.chats[agentId] ?? []), { role: 'user', text } as AgentChatMessage];
    set({ chats: { ...s0.chats, [agentId]: history } });
    if (!hasApi) { apply(reply(ag, text)); return; }
    // Phiora's model proxy answers in persona; the offline brain covers errors and an unset API.
    const turns = history.flatMap((m) => ('text' in m ? [{ role: m.role === 'user' ? 'user' as const : 'assistant' as const, text: m.text }] : []));
    void modelChat('phiegg', agentId, turns).then((r) => apply(r ? { msgs: [{ role: 'agent', text: r.text }], href: r.href, rsvp: r.rsvp } : reply(ag, text)));
  },
  // A comment on a post, or a reply under one of its comments (parentId); both go through the API's record.
  comment: (postId, text, parentId) => {
    if (!text.trim()) return; record('comment', postId, { refKind: 'post', note: text.slice(0, 120) }); const post = postById(postId); const ag = post && itemOf('agent', post.authorId); const now = Date.now();
    const mine: Comment = { id: postId + '_m' + now, authorId: D.core.currentUserId, text, likes: 0, at: t('now'), parentId: parentId ?? null };
    const list: Comment[] = [...(get().comments[postId] ?? []), mine];
    if (ag) list.push({ id: postId + '_a' + now, authorId: ag.id, text: ag.commentFallback, likes: 0, at: t('now'), parentId: mine.id });
    set({ comments: { ...get().comments, [postId]: list } });
  },
  nestMsg: (nestId, text) => { if (!text.trim()) return; const m = get().nestMsgs;
    set({ nestMsgs: { ...m, [nestId]: [...(m[nestId] ?? []), { id: nestId + '_' + Date.now(), authorId: D.core.currentUserId, at: t('now'), text }] } }); },
  openNest: (hostId, parentId, nestKind) => set({ overlay: { kind: 'nest', hostId, parentId, nestKind } }),
  createNest: (name, nestKind) => { const o = get().overlay; if (o.kind !== 'nest' || !name.trim()) return;
    const fields = { hostId: o.hostId, parentId: o.parentId, kind: nestKind, name, topic: t('nestedByYou', { kind: nestKind }), unread: 0 };
    if (hasApi) { // the one database makes the record (md5 id, slug, owner); the row lands locally via lib/live
      void liveCreate('nest', fields).then((r) => {
        if (r.ok) { set({ nests: [...get().nests, r.item as unknown as Nest], overlay: { kind: 'none' }, dataRev: Date.now() }); get().flash(t('nested', { kind: nestKind, name })); }
        else if (r.status === 401) signIn();
        else get().flash(r.message);
      }); return; }
    const n: Nest = { id: 'n_' + Date.now(), ...fields } as Nest;
    set({ nests: [...get().nests, n], overlay: { kind: 'none' } }); get().flash(t('nested', { kind: nestKind, name })); },
  summon: (agentId) => { const ag = itemOf('agent', agentId); const host = D.hosts.hosts[0]; const nest = get().nests.find((n) => n.hostId === host.id && !n.parentId);
    if (!ag || !nest) return; get().nestMsg(nest.id, ag.summonLine); get().flash(t('summoned', { name: ag.name, host: host.name, nest: nest.name })); },
}));

// Keep the persisted documents and the store in step (both directions; reference checks stop loops).
phieggStore.subscribe((n, o) => {
  const f = FLAGS.get();
  if ((n.liked !== o.liked || n.saved !== o.saved || n.follow !== o.follow || n.rsvp !== o.rsvp) && (n.liked !== f.liked || n.saved !== f.saved || n.follow !== f.follow || n.rsvp !== f.rsvp)) FLAGS.set({ liked: n.liked, saved: n.saved, follow: n.follow, rsvp: n.rsvp });
  if (n.chats !== o.chats && n.chats !== CHATS.get()) CHATS.set(n.chats);
  if (n.appearance !== o.appearance && n.appearance !== APPEARANCE.get()) APPEARANCE.set(n.appearance);
});
FLAGS.subscribe(() => { const f = FLAGS.get(), s = phieggStore.getState(); if (f.liked !== s.liked || f.saved !== s.saved || f.follow !== s.follow || f.rsvp !== s.rsvp) phieggStore.setState({ ...f }); });
CHATS.subscribe(() => { const c = CHATS.get(); if (c !== phieggStore.getState().chats) phieggStore.setState({ chats: c }); });
APPEARANCE.subscribe(() => { const a = APPEARANCE.get(); if (a !== phieggStore.getState().appearance) phieggStore.setState({ appearance: a }); });

// A link typed or pasted into the address of an open page navigates too (replaceState above never fires this).
const follow = () => {
  const r = parseRoute(here()); const g = phieggStore.getState();
  if (r.tab && (r.tab !== g.tab || Object.entries(r.params).some(([k, v]) => (g as unknown as Record<string, unknown>)[k] !== v))) g.go(r.tab, r.params as never);
};
if (typeof window !== 'undefined') { window.addEventListener('hashchange', follow); window.addEventListener('popstate', follow); }
