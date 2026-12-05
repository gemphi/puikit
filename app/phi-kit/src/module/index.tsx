import { Box, Gallery, Stack, Title, WithHeadTools } from '@pui/components';
import React from 'react';
import type { Block as B } from '../data';
import { Agent } from '../blocks/Agent';
import { Chat } from '../blocks/Chat';
import { Faq, Hero, News, Prose } from '../blocks/Content';
import { Figure } from '../blocks/Figure';
import { Form } from '../blocks/Form';
import { Grid, type GridItem } from '../blocks/Grid';
import { Stage } from '../blocks/Stage';
import { Stats } from '../blocks/Stats';
import { Swap } from '../blocks/Swap';
import { Table } from '../blocks/Table';
import { Terminal } from '../blocks/Terminal';
import { Marquee, SiteBar, SiteFooter } from '../blocks/Site';
import { Access } from './access';
import { Feed } from './feed';
import { Help } from './help';
import { LayerCardBlock } from './layercard';
import { LayerShell } from './layershell';
import { LayerShot } from './layershot';
import { Product } from './product';
import { Query } from './query';
import { Runway } from './runway';
import { Tabs } from './tabs';
import s from '../kit.module.scss';

export type ModuleProps = { b: B; onOpen: (it: GridItem) => void };
export type ModuleView = React.FC<ModuleProps>;

/**
 * Every module any app can show, once, named in the singular. An app turns one on by naming it in its config
 * (`{ "kind": "feed", ... }` in <key>.json); it never carries its own copy. A feature only one app needs still lands
 * here, or that app contributes it with registerModule, and the next app gets it by config.
 */
const MODULE: Record<string, ModuleView> = {
  agent: ({ b }) => <Agent b={b} />,
  bar: ({ b }) => <SiteBar b={b} />,
  carousel: (p) => <Carousel {...p} />,
  chat: ({ b }) => <Chat b={b} />,
  faq: ({ b }) => <Faq b={b} />,
  feed: Feed,
  figure: ({ b }) => <Figure b={b} />,
  footer: ({ b }) => <SiteFooter b={b} />,
  access: ({ b }) => <Access b={b} />,
  form: ({ b }) => <Form b={b} />,
  grid: Grid,
  help: ({ b }) => <Help b={b} />,
  hero: ({ b }) => <Hero b={b} />,
  layercard: ({ b }) => <LayerCardBlock b={b} />,
  layershell: ({ b }) => <LayerShell b={b} />,
  layershot: ({ b }) => <LayerShot b={b} />,
  marquee: ({ b }) => <Marquee b={b} />,
  news: ({ b }) => <News b={b} />,
  product: ({ b }) => <Product b={b} />,
  prose: ({ b }) => <Prose b={b} />,
  query: ({ b }) => <Query b={b} />,
  runway: ({ b }) => <Runway b={b} />,
  stage: ({ b }) => <Stage b={b} />,
  stats: ({ b }) => <Stats b={b} />,
  swap: ({ b }) => <Swap b={b} />,
  tabs: ({ b }) => <Tabs b={b} />,
  table: ({ b, onOpen }) => <Table b={b} onRoute={(hash) => onOpen({ title: '', route: hash })} />,
  terminal: ({ b }) => <Terminal b={b} />,
};

/** `{ "kind": "carousel", "blocks": [...], "label", "prev", "next", "share", "pattern", "height" }`: its blocks side by
 *  side in one row that slides left and right (the kit's Gallery: a swipe, or its arrows). Every one the same width
 *  (`share` of the page, 0.62 by default), or the columns of `pattern` in turn (a share each, one card or two stacked)
 *  at `height`; each card lays itself out by its own shape (a tall one stacks, a wide one sits side by side). */
const Carousel: ModuleView = ({ b, onOpen }) => (
  <Gallery className={b.height ? s.carousel + ' ' + s.shaped : s.carousel} pattern={b.pattern ?? [{ share: b.share ?? 0.62 }]} height={b.height ?? 'auto'} prevLabel={b.prev} nextLabel={b.next} aria-label={b.label}>
    {((b.blocks ?? []) as B[]).map((c, i) => <Block key={i} b={c} onOpen={onOpen} />)}
  </Gallery>
);

export const registerModule = (kind: string, view: ModuleView) => { MODULE[kind] = view; };

/** One block of an app's config, drawn by its module. */
export const Block: React.FC<ModuleProps> = ({ b, onOpen }) => {
  const View = MODULE[b.kind];
  if (!View) return null;
  // A titled block's heading is a header that takes tools: a list in it puts its total and layout right after the
  // title, its search and tabs in the room between, its filter and sort at the far end. With no title there is no
  // header, and the list draws its own bar.
  // Every block is a container, so what is in it lays itself out by the block's own width (a hero or a site card folds
  // to one column on a phone), whatever shell or page holds it.
  if (!b.title) return <Stack as="section" direction="column" gap={3} className={s.block}><View b={b} onOpen={onOpen} /></Stack>;
  return (
    <WithHeadTools>{(slot) => (
      // A titled block is one card: its ground holds its heading and everything under it (the heading has none of its own).
      <Stack as="section" direction="column" gap={3} surface="card" className={s.block}>
        <Stack direction="row" gap={2} align="center" wrap><Box minWidth="0"><Title level={2} size="lg">{b.title}</Title></Box>{slot.start}{slot.center}{slot.end}</Stack>
        <View b={b} onOpen={onOpen} />
      </Stack>)}
    </WithHeadTools>
  );
};
