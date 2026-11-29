import React, { useEffect, useState } from 'react';
import { Box, Button, Stack, Text, Title } from '@pui/components';
import work from '../../data/work.json';
import { askPeek, fileUrl, peekUrl, pull, say, size, type Machine, type PlaceFile } from '../../lib/work';
import { Icon } from './WorkSide';
import { WorkMachine } from './WorkMachine';
import styles from './WorkPage.module.scss';

/** Kinds read as words: their first part is shown as text. */
const WORDS = ['code', 'document'];
const TEXT_ENDS = /\.(txt|md|csv|json|usda|rs|py|js|mjs|ts|tsx|jsx|c|cc|cpp|h|hh|hpp|glsl|osl|cmake|toml|ya?ml|html|css|scss|sh|ps1|bat|go|java|kt|swift|lua|cs|sql|xml|log)$/i;

/** The file shown as it is: a picture, a video or sound to play, a document to read, the first of a text. */
const Shown: React.FC<{ f: PlaceFile; src: string; poster?: string }> = ({ f, src, poster }) => {
  const [text, setText] = useState<string>();
  const words = WORDS.includes(f.kind) && TEXT_ENDS.test(f.name) || (f.kind === 'model' && /\.usda$/i.test(f.name));
  useEffect(() => { setText(undefined); if (words) void fetch(src, { credentials: 'include', headers: { range: 'bytes=0-65535' } }).then((r) => r.text()).then(setText); }, [src, words]);
  if (f.kind === 'picture') return <img className={styles.shown} src={src} alt={f.name} />;
  if (f.kind === 'video') return <video className={styles.shown} src={src} poster={poster} controls playsInline preload="metadata" />;
  if (f.kind === 'sound') return <audio src={src} controls preload="metadata" />;
  if (/\.pdf$/i.test(f.name)) return <iframe className={styles.paper} src={src} title={f.name} />;
  if (words) return <Box as="pre" className={styles.words}>{text ?? ''}</Box>;
  return poster ? <img className={styles.shown} src={poster} alt={f.name} /> : null;
};

/**
 * The right of the page: the file pressed, shown and played before it is synced (the machine is asked for it, and it
 * comes while the page is open), with everything known of it and its tick; else the machine itself.
 */
export const WorkInspect: React.FC<{ machine: Machine; file?: PlaceFile; live: boolean; reload: () => void }> = ({ machine, file: f, live, reload }) => {
  const host = machine.host || machine.name;
  const src = !f ? undefined : f.synced ? fileUrl(machine.id, f.path, true) : f.file === 'ready' ? peekUrl(machine.id, f, 'file') : undefined;
  const shows = !!f && !f.big && (work.showable.includes(f.kind) || /\.pdf$/i.test(f.name) || TEXT_ENDS.test(f.name));
  const ask = () => f && void askPeek(machine.id, [f.path], 'file').then(reload);
  // A file small enough is asked for as soon as it is pressed; a big one waits for the button.
  useEffect(() => { if (f && shows && live && !src && f.file === '' && f.size <= work.bound.showBytes) ask(); }, [f?.path, live]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return <WorkMachine machine={machine} reload={reload} none={work.inspect.none} />;
  const poster = f.thumb === 'ready' ? peekUrl(machine.id, f, 'thumb') : undefined;
  const coming = (machine.pick ?? []).includes(f.path);
  const bring = () => void pull(machine.id, [f.path], !coming).then(reload);
  const state = f.big ? say(work.inspect.big, { size: size(work.bound.fileBytes) })
    : !shows ? work.inspect.unshown
      : src ? '' : !live ? (machine.recording ? say(work.inspect.away, { host }) : work.inspect.paused)
        : f.file === 'coming' ? say(work.inspect.coming, { host, got: size(f.fileGot ?? 0), size: size(f.fileSize || f.size) })
          : f.file === 'asked' ? say(work.inspect.asked, { host }) : '';
  const rows: [string, string][] = [
    [work.inspect.name, f.name], [work.inspect.folder, f.path.split('/').slice(0, -1).join('/')], [work.inspect.kind, (work.kindOne as Record<string, string>)[f.kind] ?? work.kindOne.other],
    [work.inspect.size, size(f.size)], [work.inspect.made, new Date(f.created).toLocaleString()], [work.inspect.changed, new Date(f.mtime).toLocaleString()],
    [work.inspect.server, f.synced ? (f.versions === 1 ? work.inspect.version : say(work.inspect.versions, { n: f.versions })) : work.inspect.notYet],
    [work.inspect.picked, f.auto ? work.inspect.auto : coming ? work.inspect.yes : work.inspect.no],
  ];
  return (
    <Stack direction="column" gap={3} className={styles.inspect}>
      <Box surface="region" className={styles.stage}>
        {src ? <Shown f={f} src={src} poster={poster} /> : poster ? <img className={styles.shown} src={poster} alt={f.name} /> : <Icon name={(work.icon as Record<string, string>)[f.kind] ?? work.icon.other} size={56} />}
      </Box>
      {state && <Text size="sm" intent="muted" role="status">{state}</Text>}
      {shows && !src && live && f.file === '' && <Stack direction="row"><Button variant="glass" size="sm" icon={<Icon name={work.ui.show} />} onClick={ask}>{f.size > work.bound.showBytes ? say(work.action.bring, { size: size(f.size) }) : work.action.show}</Button></Stack>}
      <Title level={3} size="md" className={styles.name}>{f.name}</Title>
      <Stack direction="row" gap={1} wrap>
        {!f.big && !f.auto && <Button variant={coming ? 'glass' : 'primary'} size="sm" icon={<Icon name={work.ui.sync} />} onClick={bring}>{coming ? work.action.unpull : work.action.pull}</Button>}
        {f.synced && <Button variant="glass" size="sm" icon={<Icon name={work.ui.download} />} href={fileUrl(machine.id, f.path, false)}>{work.action.download}</Button>}
        {/* Not on the server: downloaded straight from the machine, as a preview copy that is not kept. */}
        {!f.synced && !f.big && f.file === 'ready' && <Button variant="glass" size="sm" icon={<Icon name={work.ui.download} />} href={peekUrl(machine.id, f, 'file', true)}>{work.action.download}</Button>}
        {!f.synced && !f.big && live && f.file === '' && !shows && <Button variant="glass" size="sm" icon={<Icon name={work.ui.download} />} onClick={ask}>{say(work.action.direct, { size: size(f.size) })}</Button>}
      </Stack>
      <Box surface="region" className={styles.group}>
        <Box className={styles.facts}>{rows.map(([k, v]) => <React.Fragment key={k}><Text size="sm" intent="muted">{k}</Text><Text size="sm" className={styles.value}>{v}</Text></React.Fragment>)}</Box>
      </Box>
    </Stack>
  );
};
