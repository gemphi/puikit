import React, { useEffect, useRef } from 'react';
import { Box, Checkbox, Pressable, Stack, Tag, Text } from '@pui/components';
import work from '../../data/work.json';
import { peekUrl, say, size, type PlaceFile, type PlaceFolder } from '../../lib/work';
import { Icon } from './WorkSide';
import styles from './WorkPage.module.scss';

/** The picture a file is shown by: the small one its machine drew, never the file itself (that comes only when the
 *  file is pressed). */
export const pictureOf = (id: string, f: PlaceFile): string | undefined => (f.thumb === 'ready' ? peekUrl(id, f, 'thumb') : undefined);

/** A folder in the place: its icon, its name and how many files are in it. */
export const FolderTile: React.FC<{ f: PlaceFolder; list: boolean; open: () => void }> = ({ f, list, open }) => (
  <Pressable className={list ? styles.row : styles.tile} hover column={!list} row={list} gap={2} pad="sm" onClick={open}>
    <Box className={list ? styles.rowPicture : styles.picture}><Icon name={work.icon.folder} size={list ? 18 : 40} /></Box>
    <Stack direction="column" gap={0} minWidth="0" flex="1">
      <Text as="span" size="sm" weight="semibold" truncate>{f.name}</Text>
      <Text as="span" size="xs" intent="muted" truncate>{say(work.system.files, { n: f.files })} · {size(f.bytes)}</Text>
    </Stack>
  </Pressable>
);

/** A file in the place: its picture (or its kind's icon), its name, its kind and size, how it stands, and its tick
 *  (none where its folder syncs by itself: it says so instead). `seen` is told once when it comes on screen. */
export const FileTile: React.FC<{ id: string; f: PlaceFile; list: boolean; chosen: boolean; ticked: boolean; tick?: () => void; open: () => void; seen?: () => void }> = ({ id, f, list, chosen, ticked, tick, open, seen }) => {
  const picture = pictureOf(id, f);
  const here = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const at = here.current; if (!at || !seen) return;
    const watch = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { seen(); watch.disconnect(); } }); watch.observe(at); return () => watch.disconnect();
  }, [!!seen]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Box className={styles.cell}>
      <Pressable className={list ? styles.row : styles.tile} hover selected={chosen} column={!list} row={list} gap={2} pad="sm" onClick={open}>
        <Box className={list ? styles.rowPicture : styles.picture}>
          <span ref={here} />
          {picture ? <img src={picture} alt="" loading="lazy" draggable={false} /> : <Icon name={(work.icon as Record<string, string>)[f.kind] ?? work.icon.other} size={list ? 18 : 40} />}
        </Box>
        <Stack direction="column" gap={0} minWidth="0" flex="1">
          <Text as="span" size="sm" weight="semibold" truncate>{f.name}</Text>
          <Text as="span" size="xs" intent="muted" truncate>{say(work.place.tile, { kind: (work.kindOne as Record<string, string>)[f.kind] ?? work.kindOne.other, size: size(f.size) })}</Text>
          {(f.synced || f.big || f.auto || f.picked) && <Stack direction="row" gap={1}>{f.synced && <Tag size="sm" minimal round intent="success">{work.place.synced}</Tag>}{f.auto && <Tag size="sm" minimal round>{work.place.auto}</Tag>}{f.picked && !f.auto && !f.synced && <Tag size="sm" minimal round>{work.place.coming}</Tag>}{f.big && <Tag size="sm" minimal round intent="warning">{size(work.bound.fileBytes)}+</Tag>}</Stack>}
        </Stack>
      </Pressable>
      {tick && !f.big && <Box className={styles.tick}><Checkbox checked={ticked} onChange={tick} aria-label={ticked ? work.action.untick : work.action.tick} /></Box>}
    </Box>
  );
};
