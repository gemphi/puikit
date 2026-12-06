import React from 'react';
import { Box, Spinner, Stack, Text } from '@pui/components';
import { appMeta, Barred, loadApp, loadWelcome, type AppData } from './data';
import { isVisitor, useMe } from './auth';
import { useKeptOut } from './standing';
import { Gate } from './gate';
import { openSignIn } from './signin';
import gate from './gate.json';
import { Access } from './module/access';
import { resolvePulls } from './pulls';
import { loadPeople, type People } from './people';
import { Hosts, madeRoom, useHosts } from './hosts';
import { Shops, useShops } from './shops';
import { Bag } from './bag';
import { FindPeople, directWith, useDirect } from './direct';
import { Friends, useFriendEntry } from './friends';
import { Inbox, inboxOf, unreadOf, useNotice } from './notice';
import { useNews } from './room';
import { Saved } from './keep';
import { InvitePage } from './invite';
import { useRoles } from './role';
import { useStatus } from './status';
import { Loading, Moving, startMoving, stopMoving } from './loading';
import words from './words.json';
import talk from './talk.json';
import { PhiShell } from './PhiShell';
import { Block, type GridItem } from './blocks';
import { Head, ItemPanel, ownItem } from './views';
import { ItemSheet } from './blocks/ItemSheet';
import { SettingsView } from './settings';
import { Profile, useMine, buildAccountNav } from './Profile';
import { AppLanding } from './AppLanding';
import { RecordSheet } from './RecordSheet';
import { followLinks, go as goTo, onAddress, pathOf, readAddress } from './address';
import { isScreen, useScreens } from './screen';
import { ScreenStage } from './screen-box';


/** A whole Phi app from its data file: sections from `nav`, pages from `views`, built-ins You + Settings. */
export const PhiApp: React.FC<{ appKey: string }> = ({ appKey }) => {
  const app = appMeta(appKey);
  const [data, setData] = React.useState<AppData | null>(null);
  const [err, setErr] = React.useState('');
  const [people, setPeople] = React.useState<People | null>(null);
  const [route, setRoute] = React.useState(readAddress);
  // A new place is drawn in the background (a transition), so the press answers at once: the egg stands over the
  // middle of the window while the next page is made (loading.tsx), and goes once it is drawn.
  const at = React.useRef(route);
  React.useEffect(() => { at.current = route; stopMoving(); }, [route]);
  const [open, setOpen] = React.useState<GridItem | null>(null);
  const lastTab = React.useRef('');

  // ONE SIGN-IN FOR THE APPS ON INVITATION (gate.json `app`): whoever has not signed in (nobody yet, or a guest
  // account) is a visitor, and a visitor to one of them is given nothing of the app's own, no document, people, rooms
  // or records; Phiora and nginx refuse them the same. Any other app shows its pages to anyone, though never the
  // records about people, which Phiora keeps for people who have signed in, whatever app asks. The page paints from the app document at once; the records it pulls from Phiora land after.
  // A members' app (`members: true` in its config) that Phiora refuses this person is barred; it is asked again
  // whenever who is signed in changes, so signing in, or being let in, opens it.
  const [barred, setBarred] = React.useState(false);
  const me = useMe();
  // Kept out: not signed in, or signed in and not let in (standing.ts); being signed in is not being in.
  const visitor = useKeptOut(appKey);
  React.useEffect(() => {
    if (visitor) { setData(null); setPeople(null); setBarred(false); return; }
    loadApp(appKey).then((d) => { setBarred(false); setData(d); return resolvePulls(d).then(setData); }, (e) => (e instanceof Barred ? (setData(null), setBarred(true)) : setErr(String(e.message || e))));
  }, [appKey, me?.id, visitor]);
  React.useEffect(() => { if (data?.people) void loadPeople(data.people).then(setPeople, () => setPeople(null)); }, [data?.people]);
  // ONE APP, SIGNED IN OR NOT: whoever is not signed in, or not let in yet, sees the app's welcome (its public menu and
  // pages, data/welcome.json); a member sees the app. The same for every app, decided here and nowhere else. An app
  // with no welcome of its own greets a visitor with the built-in one: its name, its line and the way in.
  const [welcome, setWelcome] = React.useState<AppData | null | undefined>(undefined);
  // It paints at once, then its pulls fill (records anyone may read, as on any page).
  React.useEffect(() => { void loadWelcome(appKey).then((w) => { setWelcome(w); if (w) void resolvePulls(w).then(setWelcome, () => undefined); }, () => setWelcome(null)); }, [appKey]);
  // Accounts exist only with Phiora (VITE_PHI_API); with none there is no one to keep out, and the app shows.
  const guest = barred || visitor;
  // SCREENS FROM DATA (registry `screens`, screen.ts): an app that has them is a path of full screens for anyone kept
  // out, the sign-in among them, and keeps a few for its members (Layout, Surface). A screen the registry names as one
  // of the app's own pages (`home` is its start, `profile` You) is that page for one who is in.
  const plan = app?.screens;
  const screens = useScreens(appKey, !!plan);
  const ownPage = plan?.app && route.seg0 in plan.app ? plan.app[route.seg0] : null;
  React.useEffect(() => {
    if (!guest && ownPage !== null) { window.history.replaceState(null, '', pathOf(ownPage)); setRoute(readAddress()); }
  }, [guest, ownPage]);
  const site = guest ? (welcome === undefined ? null : welcome ?? { app: appKey, nav: [], views: {} }) : data;
  // The address is the place (address.ts): a path, followed in the page, walked by back and forward.
  // The wait is for a change of PLACE. A value changed in the address (a look picked on a runway, setQuery) tells the
  // same listener but leaves the place alone, and the effect above, which puts the wait away, only runs when the
  // place changes - so starting the wait for one would leave the egg turning over a page that had already arrived.
  React.useEffect(() => { followLinks(); return onAddress(() => {
    const next = readAddress();
    if (next.seg0 !== at.current.seg0 || next.seg1 !== at.current.seg1) startMoving();
    React.startTransition(() => setRoute(next));
  }); }, []);
  React.useEffect(() => { document.title = app ? app.name + ' · ' + app.tagline : appKey; }, [app, appKey]);

  // Every app opens on the same Welcome landing (built from its own data); it leads the rail.
  const WELCOME = { id: '_welcome', label: 'Welcome', icon: 'rocket', items: [{ id: '_welcome', label: 'Welcome', icon: 'rocket' }] };
  // An app whose first page says it all (`"start": "show"`) opens there and has no Welcome.
  const start = site?.start ?? '_welcome';
  // The hosts a person is in are groups of the menu after the app's own, and one more entry adds a host.
  const hosts = useHosts(data);
  // The shops a person has open are groups too, each with its own menu, and one more entry picks a shop.
  const shops = useShops(data);
  // The direct list: friends first, what the app's data wrote, then the way to find anyone and the conversations the
  // viewer began.
  // The viewer as their status says, wherever the shell draws them.
  const shown = useStatus(people);
  const friends = useFriendEntry(appKey, people);
  // The inbox (mentions and replies, counting the unread) and saved messages follow friends, in an app with rooms.
  const notice = useNotice(); const roles = useRoles(appKey, people);
  const rooms = people as Parameters<typeof inboxOf>[1] | null;
  // Read once each time the rooms or the viewer's notices change, not on every drawing: it reads every message.
  const news = useNews(appKey);
  const unread = React.useMemo(() => (rooms?.room ? unreadOf(inboxOf(appKey, rooms, notice, news), notice) : 0), [appKey, rooms, notice, news]);
  const inbox = rooms?.room ? [{ id: '_inbox', label: talk.notice.inbox, icon: 'bell', count: unread || undefined }, { id: '_saved', label: talk.keep.list, icon: 'bookmark' }] : [];
  const direct = useDirect(appKey, people, data?.nav.find((n) => n.id === data.direct)?.items ?? []);
  const own = (site?.nav ?? []).map((n) => (data?.direct && n.id === data.direct ? { ...n, items: [friends, ...inbox, ...(n.items ?? []), ...direct] } : n));
  // The hosts and shops a member is in are theirs alone: a visitor's menu is the welcome's.
  const theirs = site === data ? [...hosts.nav, ...(hosts.on ? [{ id: '_hosts', label: words.host.add, icon: 'plus' }] : []), ...shops.nav, ...(shops.on ? [{ id: '_shops', label: words.shop.add, icon: 'compass' }] : [])] : [];
  const nav = site ? [...(site.start ? own : [WELCOME, ...own]), ...theirs] : [];
  // A member still reaches the welcome's pages (its news, its policies) by their address.
  const views = { ...(welcome?.views ?? {}), ...(site?.views ?? {}) };
  // A record route (#/round/<id>): a second segment on a name that is not one of this app's pages.
  // An invite link (#/<invite>/<code>, the page the role file names) opens the host it is to.
  const invite = roles.invite && route.seg0 === roles.invite ? route.seg1 : null;
  // Until the app's data is in, no address is a record: a page of it may be one of its views.
  const record = data && route.seg1 && !invite && !views[route.seg0] && !shops.owns(route.seg0) ? { kind: route.seg0, id: route.seg1 } : null;
  // A record the app's own data holds (a token of one of its grids) is a page of its own; any other is Phiora's.
  const held = record ? ownItem(views, record.kind, record.id) : null;
  // A card opens over the page it was opened from (or, reached by its address, the grid that holds it).
  const tab = record ? (lastTab.current || held?.view || start) : (route.seg0 || start);
  if (!record) lastTab.current = tab;
  const cur = tab;
  const go = (x: string) => { goTo(x); setOpen(null); };
  const openItem = (it: GridItem) => { if (it.route) go(it.route); else setOpen(it); };
  // Which page creates a kind (for a record's actions): the view whose form block has that createKind.
  const formFor = (createKind: string) => Object.entries(views).find(([, v]) => v.blocks.some((b) => b.kind === 'form' && b.createKind === createKind))?.[0];
  // A room with no page written for it (a host's, of the catalogue or made here) is drawn as a room all the same.
  const isRoom = !!data?.people && (!!people?.room?.[cur] || !!madeRoom(appKey, cur) || !!directWith(cur));
  const v = site && (views[cur] ?? shops.view(cur, route.seg1) ?? (isRoom ? { title: '', blocks: [{ kind: 'chat', variant: 'room', app: appKey, source: data.people, room: cur }] } : undefined));

  // The account (You) is a dashboard: the shell's foot gets its sub-nav, filled with your own records (useMine).
  const mine = useMine(data?.profile);
  const account = data?.profile ? buildAccountNav(data.profile, mine) : undefined;
  const section = cur === '_wallet' ? 'wallet' : cur === '_account' ? 'account' : cur.startsWith('_you_') ? cur.slice(5) : undefined;
  const onAccount = ['_you', '_wallet', '_account'].includes(cur) || cur.startsWith('_you_');

  // A visitor reaches the welcome's pages and the few every app shows anyone (gate.json `page`); any other place (a
  // person, a room, a record, the people, the inbox, an account) asks for the one sign-in first, and opens once they
  // have signed in, the address kept.
  // Anyone not let in reads only the home page: the page the site starts on (its welcome's own first page) and the
  // built-in welcome (gate.json `page`); any other place shows the way in.
  const shut = guest && cur !== start && !gate.page.includes(cur);

  // The screens: anyone kept out stands on one on every address (where they are, else where a visitor starts or one
  // waiting to be let in stands); one who is in, on a screen that is no page of the app's own.
  if (plan && screens) {
    const named = (isScreen(screens, route.seg0) || route.seg0 === 'board') && ownPage === null;
    const waiting = !!me && !me.guest;
    const at = named ? route.seg0 : waiting ? plan.kept : plan.start;
    if (guest || named) return <ScreenStage s={screens} at={at} go={goTo} start={guest ? at : plan.start} onIn={() => goTo('')} />;
  }

  // A visitor a members' app is barred to sees nothing of it, no menu, rooms or people: only the way in.
  if (barred && welcome === null) return (
    <Box as="main" data-phi-gate="" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 'clamp(1rem, 3vw, 2.5rem)' }}>
      <Moving />
      <Box style={{ width: 'min(32rem, 100%)' }}><Access b={{ kind: 'access', words: words.members }} /></Box>
    </Box>);

  let page: React.ReactNode;
  if (shut) page = <Box style={{ width: 'min(32rem, 100%)', margin: 'clamp(1rem, 6vh, 4rem) auto' }}><Access b={{ kind: 'access', words: visitor ? { ...words.members, ...words.gate } : words.members }} /></Box>;
  else if (invite) page = <InvitePage app={appKey} code={invite} go={go} />;
  else if (cur === '_welcome') page = site ? <AppLanding data={site} go={go} signIn={visitor && isVisitor(me) ? openSignIn : undefined} /> : <Loading />;
  else if (onAccount) page = <Profile spec={data?.profile} section={section} mine={mine} onOpen={openItem} />;
  else if (cur === '_settings') page = <SettingsView />;
  else if (cur === '_hosts') page = <Hosts hosts={hosts} go={go} />;
  else if (cur === '_shops') page = <Shops shops={shops} go={go} />;
  else if (cur === '_bag') page = <Bag app={appKey} />;
  else if (cur === '_people') page = <FindPeople app={appKey} people={people} go={go} />;
  else if (cur === '_friends') page = <Friends app={appKey} people={people} go={go} />;
  else if (cur === '_inbox') page = <Inbox app={appKey} file={rooms} go={go} robot={data?.robot?.empty} />;
  else if (cur === '_saved') page = <Saved go={go} robot={data?.robot?.empty} />;
  else if (err) page = <Text intent="secondary" maxWidth="60ch" marginTop={2}>{err}</Text>;
  else if (!site) page = <Loading />;
  else if (!v) page = <Text intent="secondary" maxWidth="60ch" marginTop={2}>Nothing here yet.</Text>;
  else page = (
    <>
      {v.title ? <Head title={v.title} sub={v.sub} /> : null}
      {v.blocks.map((b, i) => <Block key={cur + route.seg1 + i} b={b} onOpen={openItem} />)}
    </>
  );

  // A page that is the whole app (`"bare": true`), a show or a lookbook: no rail and no bar, the page alone.
  // `width` keeps a bare page in one centred column (a product page), its blocks spaced like the shell's.
  // A card of the app's own data opens over the page it is on, never as a page of its own.
  const sheet = held ? <ItemSheet b={held.b} list={held.list} at={held.at} go={go} close={() => go(tab)} /> : null;
  // Its `top` and `foot` stand round every page of it; the column is a container, so its parts lay themselves out by
  // the width they have (one column on a phone).
  if (data?.bare) {
    const framed = <>{(data.top ?? []).map((b, i) => <Block key={'top' + i} b={b} onOpen={openItem} />)}{page}{(data.foot ?? []).map((b, i) => <Block key={'foot' + i} b={b} onOpen={openItem} />)}</>;
    return (
      <Box as="main" style={{ minHeight: '100vh', padding: 'clamp(1rem, 3vw, 2.5rem)' }}>
        {/* A bare page moves like any other, so it waits like any other: the egg over its middle. */}
        <Moving />
        <Gate app={appKey} />
        {data.width ? <Stack direction="column" gap={8} style={{ maxWidth: data.width, margin: '0 auto', containerType: 'inline-size' }}>{framed}</Stack> : framed}
        {sheet}
      </Box>);
  }

  return (
    <PhiShell app={app} nav={nav} side={data?.side} view={cur} onView={go} onRecord={openItem} account={account} people={shown} right={open ? <ItemPanel it={open} onClose={() => setOpen(null)} /> : null}>
      <Moving />
      <Gate app={appKey} />
      {page}
      {sheet}
      {record && !held ? <RecordSheet kind={record.kind} id={record.id} onClose={() => go(cur)} go={go} formFor={formFor} /> : null}
    </PhiShell>
  );
};
