
import React from 'react';
import { Box, Frame, Image, Player, Screen, Stack, Tag, Text, Title, type ScreenDevice } from '@pui/components';
import { assetUrl, type Block } from '../data';
import s from '../kit.module.scss';
import { Mini } from '../mini';
import { HeroSplit, Ways } from './Site';
import { pathOf } from '../address';

/** The ways in a hero offers, the same in every variant (Site.tsx's Ways: an `off` one cannot be pressed). */
const heroActions = (b: Block) => <Ways items={b.actions} />;

/** A hero's picture as the kit's Player: three times over (its blurred ground, its depth, its face), so it sinks into
 *  the card it stands on and draws back under the pointer. `mini` draws a screen (settings.tsx Mini, as the theme
 *  cards are drawn) in the look that is on, so it changes with the theme; else `image`. `ratio` keeps its shape. */
export const HeroPlayer: React.FC<{ b: Block }> = ({ b }) => (b.screen
  ? <ScreenOf screen={b.screen} label={b.heading} mini={b.mini} />
  : b.mini ? <ScreenStand><MiniDesk mini={b.mini} label={b.heading} /></ScreenStand>
  : b.image ? <Player image={assetUrl(b.image)} label={b.heading} ratio={b.ratio ?? '16/10'} /> : null);

/** A drawn screen (mini.tsx) as a desk: it fills its holder at a desk's shape, whole and uncut, as a live Screen does
 *  (no Player: a Player's face is inset and held large, which cuts a drawing and leaves the ground round it bare). */
const MiniDesk: React.FC<{ mini: NonNullable<Block['mini']>; label: string }> = ({ mini, label }) => (
  <div className={s.miniDesk} role="img" aria-label={label}><Mini mini={mini} /></div>
);

/** A screen's stand: its ground and the holder close round it (kit.module.scss .screenGround / .screenHolder); `tall` for a
 *  phone or a tablet, whose ground hugs the device instead of spreading 16/10. */
const ScreenStand: React.FC<{ tall?: boolean; children: React.ReactNode }> = ({ tall: isTall, children }) => (
  <div className={isTall ? s.screenGround + ' ' + s.screenTall : s.screenGround}><div className={s.screenHolder}>{children}</div></div>
);

/** A screen standing taller than wide (a phone, a tablet): its ground hugs it instead of spreading 16/10. */
const tall = (screen?: Block['screen']) => Boolean(screen && screen.device && screen.device !== 'desktop');

/** A `screen` (a page of this site, `view`, on a `device`): the site rendered inside itself, in a holder close round
 *  the device (the house's uneven paddings) on the theme's own ground, softened by two of the kit's lights, as a
 *  theme's card is; inside another screen its `mini` drawing stands in. */
export const ScreenOf: React.FC<{ screen: { view: string; device?: ScreenDevice }; label: string; mini?: Block['mini'] }> = ({ screen, label, mini }) => (
  <ScreenStand tall={tall(screen)}><Screen src={pathOf(screen.view)} device={screen.device} label={label} fallback={mini ? <MiniDesk mini={mini} label={label} /> : null} /></ScreenStand>
);

/** `variant: "card"`: a site card on the kit's one surface (its gradient and blur), its picture a Player and its
 *  words beside it, every card the same two columns; `flip` puts the words first and runs the screen's ground the
 *  other way, so the grounds alternate card by card. */
const HeroCard: React.FC<{ b: Block }> = ({ b }) => (
  <Box as="section" surface="card" className={b.flip ? s.siteCard + ' ' + s.siteCardFlip : s.siteCard}>
    <div className={s.siteCardPicture}><HeroPlayer b={b} /></div>
    <div className={s.siteCardWords}>
      <h2 className={s.siteCardTitle}>{b.heading}</h2>
      {b.body ? <p className={s.siteCardBody}>{b.body}</p> : null}
      {heroActions(b)}
    </div>
  </Box>
);

/** Hero band for an app's Home view. `variant: "wide"` is a product page's, on the kit's one surface: the name, one
 *  line and the ways in, centred, then its picture across it, and its `figures` standing in a row at its foot. */
export const Hero: React.FC<{ b: Block }> = ({ b }) => (b.variant === 'split' ? <HeroSplit b={b} actions={heroActions(b)} picture={<HeroPlayer b={b} />} /> : b.variant === 'card' ? <HeroCard b={b} /> : b.variant === 'wide' ? (
  <Box as="section" surface="card"><Stack direction="column" gap={6} align="center" paddingY={6}>
    <Stack direction="column" gap={3} align="center">
      <Title level={1} size="3xl" align="center">{b.heading}</Title>
      {b.subtitle ? <Text size="xl" intent="secondary" maxWidth="40ch" align="center">{b.subtitle}</Text> : null}
      <Ways items={b.actions} justify="center" />
    </Stack>
    {/* The picture across the page, as the kit's Player. */}
    <HeroPlayer b={b} />
    {b.figures?.length ? <div className={s.heroFigures}>{(b.figures as string[]).map((f) => <img key={f} src={assetUrl(f)} alt="" loading="lazy" />)}</div> : null}
  </Stack></Box>
) : (
  <Stack direction="row" gap={6} padding={8} rounded="lg" background="gradient-sidebar" wrap align="center">
  {/* `flip` puts the picture first, so rows of a page can take turns (a product page's features). */}
  {b.flip ? heroPicture(b) : null}
  <Stack direction="column" gap={3} flex="1 1 22rem" minWidth="0">
    <Title level={1} size="3xl">{b.heading}</Title>
    {b.subtitle ? <Text size="lg" intent="secondary">{b.subtitle}</Text> : null}
    {b.body ? <Text intent="secondary" maxWidth="64ch">{b.body}</Text> : null}
    {heroActions(b)}
  </Stack>
  {b.flip ? null : heroPicture(b)}
  </Stack>
));

/** A hero's picture: `ratio` keeps its own shape (a square portrait: "1/1"), `pictureWidth` how wide it may grow
 *  (a screenshot wants more than a portrait). */
const heroPicture = (b: Block) => (b.image || b.mini ? (
  <Box width={`min(100%, ${b.pictureWidth ?? '26rem'})`} flex={`0 1 ${b.pictureWidth ?? '26rem'}`}><HeroPlayer b={b} /></Box>
) : null);

/** A section's ground: the kit's one surface, the brand's light, round every section of a page (a story, a part of
 *  an About, a question), never a line between them. The same on a phone as on a desk. */
const Ground: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box surface="region" style={{ padding: 'var(--phi-space-4)', borderRadius: 'var(--phi-radius-lg, 1rem)' }}>{children}</Box>
);

/** Dated news / announcement list: one card holding every story, each story on its ground. */
export const News: React.FC<{ b: Block }> = ({ b }) => (
  <Stack direction="column" gap={3} surface="card">
    {(b.items || []).map((n: any, i: number) => (
      <Ground key={i}>
        <Stack direction="row" gap={4} align="start">
          {n.image ? <Frame ratio="4/3" rounded="md" width="8.5rem" flex="none"><Image src={assetUrl(n.image)} alt="" fit="cover" fill loading="lazy" /></Frame> : null}
          <Stack direction="column" gap={1} minWidth="0">
            <Stack direction="row" gap={2} wrap align="baseline">{n.tag ? <Text size="xs" weight="medium" as="span">{n.tag}</Text> : null}<Text size="xs" intent="muted" as="span">{n.date}</Text></Stack>
            <Title level={3} size="md">{n.title}</Title>
            <Text size="sm" intent="secondary">{n.body}</Text>
          </Stack>
        </Stack>
      </Ground>
    ))}
  </Stack>
);

/** Long-form prose sections (About, the policies, the steps of a how-to): one card holding them all, its lead across
 *  the top on the card's own ground (no strip of its own), then each section on its ground in rows that are always
 *  full (kit.module.scss .sectionGrid), never one long column. */
export const Prose: React.FC<{ b: Block }> = ({ b }) => (
  <Stack direction="column" gap={3} surface="card">
    {b.lead ? <Text size="lg" intent="secondary">{b.lead}</Text> : null}
    <div className={s.sectionGrid}>{(b.sections || []).map((sec: any, i: number) => (
      <Ground key={i}><Stack direction="column" gap={1}><Title level={2} size="lg">{sec.title}</Title><Text size="sm" intent="secondary">{sec.body}</Text></Stack></Ground>
    ))}</div>
  </Stack>
);

/** Question / answer list (FAQ): one card holding every question, each on its ground, in the same rows as prose. */
export const Faq: React.FC<{ b: Block }> = ({ b }) => (
  <Box surface="card"><div className={s.sectionGrid}>{(b.items || []).map((f: any, i: number) => (
    <Ground key={i}><Stack direction="column" gap={1}><Text weight="bold">{f.q}</Text><Text size="sm" intent="secondary">{f.a}</Text></Stack></Ground>
  ))}</div></Box>
);
