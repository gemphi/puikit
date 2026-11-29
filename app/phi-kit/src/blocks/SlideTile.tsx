import React from 'react';
import { Box, Player, Text } from '@pui/components';
import { assetUrl } from '../data';
import type { GridItem } from './Grid';
import s from '../kit.module.scss';

/** A card as a list's slide mode shows it (the kit's Gallery): its picture fills the tile as a Player (its blurred
 *  ground, depth and face), its name and line on a strip at its foot; a whole standing figure (`figure`) is never cut.
 *  A press opens it, as any card of the list does. */
export const SlideTile: React.FC<{ it: GridItem; figure?: boolean; onOpen: () => void }> = ({ it, figure, onOpen }) => (
  <Box as="button" {...({ type: 'button' } as object)} className={s.slideTile} onClick={onOpen}>
    <Player image={assetUrl(it.image!)} label={it.title} ratio="auto" fill fit={figure ? 'contain' : 'cover'} className={s.slidePicture} />
    <Box as="span" className={s.slideWords}>
      <Text as="span" weight="semibold">{it.title}</Text>
      {it.sub ? <Text as="span" size="sm" intent="secondary">{it.sub}</Text> : null}
    </Box>
  </Box>
);
