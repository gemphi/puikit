import React, { useEffect, useRef, useState } from 'react';
import { Box, Button, Input, Stack, Text } from '@pui/components';
import work from '../../data/work.json';
import { pull, say, size, sync, type Machine, type Place } from '../../lib/work';
import type { Where } from './WorkPage';
import { FileTile, FolderTile } from './WorkTile';
import { Icon } from './WorkSide';
import styles from './WorkPage.module.scss';

/**
 * The middle of the page: where you are on the machine (back, forward, up, and each folder of the way), a search of
 * the whole machine, the kinds to show, how to sort and lay them; the place's folders and files as pictures, each
 * ticked to bring over or not (none is, until somebody ticks it), or marked as syncing by itself where its folder's auto
 * sync is on; and the place's counts, as Phiogy's library gives them.
 */
export const WorkPlace: React.FC<{
  machine: Machine; place?: Place; where: Where; go: (w: Partial<Where>, step?: boolean) => void; reload: () => void;
  /** Ask the machine for pictures of these files (tiles that came on screen). */ look: (paths: string[]) => void;
  /** Ask for the next page of the place (the end of it came on screen). */ more: () => void;
}> = ({ machine, place, where, go, reload, look, more }) => {
  const [find, setFind] = useState(where.q);
  const [list, setList] = useState(false);
  // What is ticked is a choice on this page; nothing comes over until Pull is pressed.
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  useEffect(() => setTicked(new Set()), [machine.id]);
  useEffect(() => setFind(where.q), [where.q]);
  const parts = where.at ? where.at.split('/') : [];
  const kind = where.k || 'all';
  const files = place?.files ?? [];
  // Tiles that came on screen are gathered for a moment and asked for together, in the place's order.
  const seen = useRef(new Set<string>()); const timer = useRef<number>(0);
  const onScreen = (path: string) => {
    seen.current.add(path); window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { const order = files.map((f) => f.path); const paths = [...seen.current].sort((a, b) => order.indexOf(a) - order.indexOf(b)); seen.current.clear(); look(paths); }, work.bound.seenMs);
  };
  // The end of the place on screen: the next page.
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const at = end.current; if (!at || !place?.more) return;
    const watch = new IntersectionObserver((hits) => hits.some((e) => e.isIntersecting) && more()); watch.observe(at); return () => watch.disconnect();
  }, [place?.more, files.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = (next: Set<string>) => setTicked(next);
  const tick = (path: string) => { const next = new Set(ticked); if (next.has(path)) next.delete(path); else next.add(path); keep(next); };
  // The ticks stay where the pull did not reach the server, so it can be pressed again.
  const pullTicked = () => void pull(machine.id, [...ticked]).then((done) => { if (done) setTicked(new Set()); reload(); });
  const all = (on: boolean) => { const next = new Set(ticked); for (const f of files) if (!f.big && !f.auto) { if (on) next.add(f.path); else next.delete(f.path); } keep(next); };
  const kinds = Object.entries(place?.place.kinds ?? {}).sort((a, b) => b[1] - a[1]);
  const facts: [string, string][] = place ? [
    [work.place.items, String(place.place.items)], [work.place.folders, String(place.place.folders)],
    ...kinds.map(([k, n]): [string, string] => [(work.kind as Record<string, string>)[k] ?? k, String(n)]),
    [work.place.size, size(place.place.bytes)], [work.place.synced, String(place.place.synced)], [work.place.picked, String(place.place.picked)],
  ] : [];
  return (
    <Stack direction="column" gap={3} className={styles.place}>
      <Box surface="region" className={styles.bar}>
        <Stack direction="row" gap={1} align="center" wrap>
          <Button variant="glass" size="sm" icon={<Icon name={work.ui.back} />} aria-label={work.go.back} onClick={() => history.back()} />
          <Button variant="glass" size="sm" icon={<Icon name={work.ui.forward} />} aria-label={work.go.forward} onClick={() => history.forward()} />
          <Button variant="glass" size="sm" icon={<Icon name={work.ui.up} />} aria-label={work.go.up} disabled={!parts.length} onClick={() => go({ at: parts.slice(0, -1).join('/'), f: '' })} />
          <Button variant="glass" size="sm" onClick={() => go({ at: '', f: '', q: '' })}>{machine.host || machine.name}</Button>
          {parts.map((p, i) => <React.Fragment key={i}><Icon name={work.ui.along} size={14} /><Button variant="glass" size="sm" onClick={() => go({ at: parts.slice(0, i + 1).join('/'), f: '', q: '' })}>{p}</Button></React.Fragment>)}
          <Box flex="1" />
          <Input icon={<Icon name={work.ui.find} size={14} />} value={find} placeholder={work.find} aria-label={work.find} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFind(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && go({ q: find.trim(), f: '' })} />
        </Stack>
        <Stack direction="row" gap={1} align="center" wrap>
          {['all', ...kinds.map(([k]) => k)].map((k) => <Button key={k} variant={kind === k ? 'primary' : 'glass'} size="sm" onClick={() => go({ k: k === 'all' ? '' : k }, false)}>{(work.kind as Record<string, string>)[k] ?? k}</Button>)}
          <Box flex="1" />
          {Object.entries(work.sort).map(([k, label]) => <Button key={k} variant={(where.s || 'new') === k ? 'primary' : 'glass'} size="sm" onClick={() => go({ s: k === 'new' ? '' : k }, false)}>{label}</Button>)}
          <Button variant="glass" size="sm" icon={<Icon name={list ? work.ui.grid : work.ui.list} />} aria-label={list ? work.view.grid : work.view.list} onClick={() => setList(!list)} />
        </Stack>
        <Stack direction="row" gap={1} align="center" wrap>
          <Button variant="glass" size="sm" onClick={() => all(true)}>{work.action.all}</Button>
          <Button variant="glass" size="sm" onClick={() => all(false)}>{work.action.none}</Button>
          <Button variant="primary" size="sm" icon={<Icon name={work.ui.download} />} disabled={!ticked.size} onClick={pullTicked}>{say(work.action.pullTicked, { n: ticked.size })}</Button>
          {machine.recording && <Button variant="glass" size="sm" icon={<Icon name={work.ui.sync} />} onClick={() => void sync(machine.id).then(reload)}>{work.action.sync}</Button>}
        </Stack>
      </Box>
      {!place ? null : place.folders.length + files.length === 0
        ? <Text size="sm" intent="muted">{place.place.items ? work.place.empty : work.place.listing}</Text>
        : (
          <Box className={list ? styles.list : styles.grid}>
            {!where.q && place.folders.map((f) => <FolderTile key={f.path} f={f} list={list} open={() => go({ at: f.path, f: '' })} />)}
            {files.map((f) => <FileTile key={f.path} id={machine.id} f={f} list={list} chosen={f.path === where.f} ticked={ticked.has(f.path)} tick={f.auto ? undefined : () => tick(f.path)} open={() => go({ f: f.path })}
              seen={f.thumb === '' && work.thumbed.includes(f.kind) ? () => onScreen(f.path) : undefined} />)}
          </Box>)}
      {!!place?.more && <div ref={end}><Text size="sm" intent="muted">{say(work.place.more, { n: place.more })}</Text></div>}
      {place && (
        <Box surface="region" className={styles.group}>
          <Text as="span" size="sm" weight="semibold">{work.place.title}</Text>
          <Box className={styles.facts}>{facts.map(([k, v]) => <React.Fragment key={k}><Text size="sm" intent="muted">{k}</Text><Text size="sm">{v}</Text></React.Fragment>)}</Box>
        </Box>)}
    </Stack>
  );
};
