import React, { useCallback, useEffect, useState } from 'react';
import { Box, EmptyState, Panes } from '@pui/components';
import { useMe } from '@phi-kit/auth';
import work from '../../data/work.json';
import { askPeek, browse, isOnline, listMachines, readMachine, readTree, type Machine, type Place, type TreeFolder } from '../../lib/work';
import { Icon, WorkSide } from './WorkSide';
import { WorkPlace } from './WorkPlace';
import { WorkInspect } from './WorkInspect';
import styles from './WorkPage.module.scss';

/** The house's marks for a page with nothing to show, by the names the data gives them. */
const mark = (name: string): React.FC<{ size?: number }> => ({ size }) => <Icon name={name} size={size} />;
const Denied = mark(work.ui.denied);
const Empty = mark(work.ui.empty);

/**
 * The work machines page (/work), for administrators, laid as Phiogy's library is: on the left the people and their
 * machines (who is online), the open machine's own folders and its folder tree; in the middle the place open, as
 * pictures; on the right whatever was pressed, shown or played before it is synced, with its details, else the
 * machine itself. Where you are is in the address (?m=<machine>&at=<folder>&f=<file>&q=<search>), so a link to a file
 * opens it for whoever it is sent to. Every word is data/work.json; what Phiora answers is lib/work.ts.
 */
export type Where = { m: string; at: string; f: string; q: string; k: string; s: string };
const KEYS: (keyof Where)[] = ['m', 'at', 'f', 'q', 'k', 's'];
const read = (): Where => { const p = new URLSearchParams(location.search); return Object.fromEntries(KEYS.map((k) => [k, p.get(k) ?? ''])) as Where; };

/** Where the page is, from its address; `go` moves it, a step the browser's back and forward walk. */
const useWhere = () => {
  const [where, setWhere] = useState<Where>(read);
  useEffect(() => { const back = () => setWhere(read()); window.addEventListener('popstate', back); return () => window.removeEventListener('popstate', back); }, []);
  const go = useCallback((change: Partial<Where>, step = true) => {
    const next = { ...read(), ...change }; const q = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]);
    const url = location.pathname + (q.toString() ? '?' + q : '');
    if (step) history.pushState(null, '', url); else history.replaceState(null, '', url);
    setWhere(next);
  }, []);
  return [where, go] as const;
};

/** Read again every `ms` (and at once when what it reads from changes); stops when the page closes. */
const usePoll = (read: () => Promise<unknown>, ms: number, on: unknown[]) => {
  useEffect(() => { let live = true; const tick = () => live && void read(); tick(); const t = setInterval(tick, ms); return () => { live = false; clearInterval(t); }; }, [ms, ...on]); // eslint-disable-line react-hooks/exhaustive-deps
};

export const WorkPage: React.FC = () => {
  const me = useMe();
  const [where, go] = useWhere();
  // Nothing is said of the machines until Phiora has answered (a slow answer is not "no machines").
  const [list, setList] = useState<Machine[]>();
  const [one, setOne] = useState<Machine>();
  const [tree, setTree] = useState<TreeFolder[]>([]);
  const [place, setPlace] = useState<Place>();
  // After a tick or a sync the machine sends soon: the place is read often for a while, so it shows when it has come.
  const [hurry, setHurry] = useState(0);
  const admin = !!me?.admin;
  const id = where.m || list?.find((m) => m.state === 'active')?.id || list?.[0]?.id || '';
  // The place comes a page at a time, in its order: more is asked for as it is scrolled.
  const [count, setCount] = useState(work.bound.page);
  useEffect(() => setCount(work.bound.page), [id, where.at, where.q, where.s, where.k]);

  usePoll(() => (admin ? listMachines().then((l) => l && setList(l)) : Promise.resolve()), work.bound.slow, [admin]);
  const loadOne = useCallback(() => (admin && id ? readMachine(id).then((m) => m && setOne(m)) : Promise.resolve()), [admin, id]);
  usePoll(loadOne, work.bound.slow, [loadOne]);
  usePoll(() => (admin && id ? readTree(id).then(setTree) : Promise.resolve()), work.bound.slow * 4, [admin, id]);
  const loadPlace = useCallback(() => (admin && id ? browse(id, where.at, where.q, where.s || 'new', where.k, count).then((p) => p && setPlace(p)) : Promise.resolve()), [admin, id, where.at, where.q, where.s, where.k, count]);
  // While a preview or a pulled file is on its way the place is read often, else seldom.
  const waiting = Date.now() - hurry < work.bound.hurry || !!place?.files.some((f) => f.thumb === 'asked' || f.thumb === 'coming' || f.file === 'asked' || f.file === 'coming' || (f.picked && !f.auto && !f.synced));
  usePoll(loadPlace, waiting ? work.bound.fast : work.bound.slow, [loadPlace]);
  useEffect(() => { setPlace(undefined); setOne(undefined); setTree([]); }, [id]);

  const machine = one ?? list?.find((m) => m.id === id);
  const live = !!machine && isOnline(machine) && machine.recording;
  // Pictures only of the tiles on screen, in their order, as they come into view; then the place is read again at once,
  // so what was asked shows as on its way. Nothing else is fetched until a file is pressed.
  const look = useCallback((paths: string[]) => { if (live && paths.length) void askPeek(id, paths, 'thumb').then(() => loadPlace()); }, [live, id, loadPlace]);

  if (!admin) return <EmptyState icon={Denied} title={work.denied.title} description={work.denied.body} />;
  const reload = () => { setHurry(Date.now()); void loadOne(); void loadPlace(); void listMachines().then((l) => l && setList(l)); };
  const more = () => setCount((n) => n + work.bound.page);
  const file = place?.files.find((f) => f.path === where.f);
  const panes = [
    { id: 'side', weight: 1, node: <WorkSide list={list ?? []} machine={machine} tree={tree} where={where} go={go} reload={reload} /> },
    { id: 'place', title: work.pane.place, weight: 2.6, node: machine ? <WorkPlace machine={machine} place={place} where={where} go={go} reload={reload} look={look} more={more} /> : list ? <EmptyState icon={Empty} title={work.empty.title} description={work.empty.body} /> : null },
    { id: 'inspect', title: work.pane.inspect, weight: 1.3, node: machine ? <WorkInspect machine={machine} file={file} live={live} reload={reload} /> : null },
  ];
  return <Box className={styles.page}><Panes panes={panes} reorderable={false} minPaneWidth={240} /></Box>;
};
