import React from 'react';
import { Box, CardStage, Player, Stack, Title } from '@pui/components';
import { assetUrl, type Block } from '../data';
import { Mini } from '../mini';
import { ScreenOf } from './Content';
import type { Mini as MiniSpec } from '../prefs';
import { linkOf, type SiteLink } from './Site';

/** One card of a stage: a screen drawn in the look that is on (`mini`, as the theme cards are) or a picture, its
 *  words, its kind, and where a press leads (Site.tsx's links). */
type StageItem = SiteLink & { id: string; image?: string; mini?: MiniSpec; screen?: { view: string; device?: 'phone' | 'tablet' | 'desktop' }; title: string; sub?: string; kind: string };

/**
 * `kind: "stage"`: the kit's CardStage, the way Phiegg's Home shows what it has: the one in front large, the next
 * ones beside it, each picture a Player (its blurred ground, depth and face), pills for its `kinds` and arrows, and
 * it moves on by itself until the pointer comes. A press follows the card's link. Its `heading` stands in its card.
 * All by data.
 */
export const Stage: React.FC<{ b: Block }> = ({ b }) => {
  const items: StageItem[] = b.items ?? [];
  const cards = items.map((it) => ({ id: it.id, image: it.image ? assetUrl(it.image) : undefined, picture: it.screen ? <ScreenOf screen={it.screen} label={it.title} mini={it.mini} /> : it.mini ? <Player fill label={it.title}><Mini mini={it.mini} /></Player> : undefined, title: it.title, sub: it.sub, kind: it.kind }));
  const open = (id: string) => { const it = items.find((x) => x.id === id); if (it) window.location.assign(linkOf(it)); };
  // On the kit's one surface: nothing sits on the bare page.
  return (
    <Box surface="card"><Stack direction="column" gap={3}>
      {b.heading ? <Title level={2} size="lg">{b.heading}</Title> : null}
      <CardStage cards={cards} kinds={b.kinds ?? []} onOpen={open} auto={b.auto ?? 6000} labels={b.labels} slide={b.variant === 'slide'} />
    </Stack></Box>);
};
