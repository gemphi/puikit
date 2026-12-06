import { Box, LayerCard, Stack, TabList, Text, Title, type LayerCardLook, type LayerCardWay } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { hsl, paletteColors, paletteOf } from '@pui/providers/palette';
import React from 'react';
import { THEMES } from '../appearance';
import { Ways } from '../blocks/Site';
import { appMeta, currentAppKey, type Block } from '../data';
import { AppGlyph } from '../icons';
import s from './layercard.module.scss';

export type Choice = { id: string; label: string };
export type Turn = { label?: string; open?: string; option?: Choice[] };
/** A choice as data writes it: its options (a control is shown), or the one value it is (no control). */
export const turn = (x: unknown): Turn => (x && typeof x === 'object' ? (x as Turn) : x == null ? {} : { open: String(x) });
/** The option a choice opens on: the one it names, or its first. */
export const first = (t: Turn) => t.open ?? t.option?.[0]?.id;
export type Words = { title?: string; text?: string; /** The name as a logo, in place of a title; `short`: with the app's mark as its first letter. */ logo?: string; short?: Short };

/** The tab that is no theme: the card as glass. */
export const GLASS = '_glass';

/** A theme's one colour in this mode (the kit derives it from the theme's palette), or its picture's when the kit
 *  has no palette for it. */
export const colourOf = (id: string, dark: boolean): string | undefined => {
  const p = paletteOf(id);
  return p ? hsl(paletteColors(p, dark).accent) : THEMES.find((t) => t.id === id)?.swatch[1];
};

/** A logo: the name in Phi-Pill, the house's letters that are drawn flat to stand in depth, always in small
 *  letters. One drawing for every place a logo stands: a nav's brand, a landing's head, a box's lid. `short`: its
 *  first letter is the app's mark in the letter's place (a p with a short tail for a tall one), in the face's own
 *  colours, so the name sits lower and tighter. `short="letter"`: the mark as the registry draws it for the word (its
 *  `letter`: the same p without the upright pill), where the app has one. */
export type Short = boolean | 'letter';
export const Logo: React.FC<{ children?: React.ReactNode; short?: Short; className?: string }> = ({ children, short, className }) => {
  const name = typeof children === 'string' ? children : '';
  return (
    <Box as="span" className={className ? s.logo + ' ' + className : s.logo} aria-label={name || undefined}>
      {short && name ? <><Mark className={s.letter} letter={short === 'letter'} />{name.slice(1)}</> : children}
    </Box>);
};

/** A mark: the app's own icon (its `icon` in the registry, which scripts/mark.py makes of a letter of the logo's
 *  face), in the ink of what it stands on. It is what stands for the app where there is no room for its name. */
export const Mark: React.FC<{ size?: number; className?: string; letter?: boolean }> = ({ size = 34, className, letter }) => {
  const app = appMeta(currentAppKey()) as (ReturnType<typeof appMeta> & { letter?: NonNullable<ReturnType<typeof appMeta>>['icon'] }) | undefined;
  const paths = (letter && app?.letter) || app?.icon;
  return paths ? <Box as="span" className={className ? s.mark + ' ' + className : s.mark}><AppGlyph paths={paths} size={size} /></Box> : null;
};

export const Held: React.FC<{ w?: Words }> = ({ w }) => (w?.title || w?.text || w?.logo ? (<>
  {w.logo ? <Logo short={w.short}>{w.logo}</Logo> : null}
  {w.title ? <Title level={3} className={s.word + ' ' + s.name}>{w.title}</Title> : null}
  {w.text ? <Text as="span" size="inherit" intent="inherit" className={s.word}>{w.text}</Text> : null}
</>) : null);

/**
 * `{ "kind": "layercard", "label", "theme": [ids], "scale", "chip", "thin": {title, text}, "wide": {title, text},
 *  "glass": {label}, "place", "way", "look", "contrast", "layers" }`: the kit's card of layers of light.
 *
 * `glass`: the card opens as frosted glass, light, with no theme; in the themes' tabs it is the first, under its
 * `label`, and a theme is then chosen after it.
 *
 * Each of the five choices is its options, `{label, open, option: [{id, label}]}` (a control is shown, opening on
 * `open` or the first), or one plain value (no control): `place` top | left, `way` horizontal | vertical, `look`
 * smooth | faint | soft | ridge, `contrast` a strength (1 as drawn), `layers` a count.
 *
 * Plain, it is the card tried on in each of its themes: the themes are tabs, in a row over the card (`top`) or,
 * moved to its side (`left`), standing in a column; the theme's name stands in the thin section unless `thin` says
 * other words. A theme picked here is worn by the card alone: the person's own theme (Settings) is not touched.
 *
 * `box: {open, shut, after}`: the card is a box, shut at first: its lid shows `cover`, opens on a press (and by
 * itself `after` so many thousandths of a second, when said) and then shows `lid`, the words of its inside; `open`
 * and `shut` are what the press is called to someone who cannot see it.
 *
 * `variant: "split"` is a landing in the card's own shape, one to two: the words (`logo`, the name as a logo, or `heading`; `subtitle`, `body`
 * and the ways in, `actions`, as a hero writes them) in the thin column, the card in the wide one, in its first
 * theme; one column in a narrow block. Every word and every theme comes from data.
 */
export const LayerCardBlock: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  const themes = ((b.theme ?? THEMES.map((t) => t.id)) as string[]).map((id) => THEMES.find((t) => t.id === id)).filter((t): t is (typeof THEMES)[number] => !!t);
  const place = turn(b.place); const way = turn(b.way); const look = turn(b.look); const tone = turn(b.contrast); const count = turn(b.layers);
  const glass = b.glass as { label?: string } | undefined;
  const [on, setOn] = React.useState(glass ? GLASS : themes[0]?.id ?? '');
  const [at, setAt] = React.useState(first(place) ?? 'top');
  const [lie, setLie] = React.useState<LayerCardWay>((first(way) as LayerCardWay) ?? 'horizontal');
  const [lit, setLit] = React.useState<LayerCardLook>((first(look) as LayerCardLook) ?? 'smooth');
  const [many, setMany] = React.useState(first(count) ?? '');
  const [strong, setStrong] = React.useState(first(tone) ?? '');
  const contrast = strong ? Number(strong) : undefined;
  // A box opens by itself once, a moment after it is shown, when its data says after how long; a press opens and shuts it.
  const box = b.box as { open?: string; shut?: string; after?: number } | undefined;
  const [opened, setOpened] = React.useState(false);
  React.useEffect(() => {
    if (box?.after == null) return;
    const t = window.setTimeout(() => setOpened(true), box.after);
    return () => window.clearTimeout(t);
  }, [box?.after]);
  const boxed = box ? { open: opened, onPress: () => setOpened((o) => !o), cover: <Held w={b.cover as Words} />, lid: <Held w={b.lid as Words} /> } : {};
  const shown = themes.find((t) => t.id === on);
  const split = b.variant === 'split';
  const card = (
    <LayerCard layers={Number(many) || undefined} look={lit} contrast={contrast} scale={b.scale ?? 1} way={lie} glass={on === GLASS} color={colourOf(on, isDark)} {...boxed}
      aria-label={box ? (opened ? box.shut : box.open) : shown?.label ?? glass?.label}
      thin={<Held w={split ? (b.thin as Words) : { text: shown?.label ?? glass?.label, ...(b.thin as Words) }} />} wide={<Held w={b.wide as Words} />} />
  );
  if (split) return (
    <Box as="section" surface="card" className={s.split}>
      <Stack direction="column" gap={4} className={s.words}>
        {b.logo ? <Title level={1} className={s.word}><Logo className={s.big} short={b.short}>{b.logo}</Logo></Title> : <Title level={1} size="3xl">{b.heading}</Title>}
        {b.subtitle ? <Text size="xl" intent="secondary">{b.subtitle}</Text> : null}
        {b.body ? <Text intent="secondary">{b.body}</Text> : null}
        <Ways items={b.actions} />
      </Stack>
      <Box className={s.holder}>{card}</Box>
    </Box>
  );
  const side = at === 'left';
  const pick = (t: Turn, on: string, set: (id: string) => void) => (t.option?.length
    ? <TabList size="sm" variant="pills" place="start" aria-label={t.label} items={t.option} activeId={on} onChange={set} /> : null);
  const chip = (id: string) => <Box as="span" className={s.chip}><LayerCard still layers={16} tiers={2} look={lit} contrast={contrast} scale={b.chip ?? 0.09} glass={id === GLASS} color={colourOf(id, isDark)} /></Box>;
  const items = [...(glass ? [{ id: GLASS, label: glass.label ?? '' }] : []), ...themes].map((t) => ({ id: t.id, label: t.label, icon: chip(t.id) }));
  return (
    <Stack direction="column" gap={4} className={s.block}>
      <Stack direction="row" gap={3} justify="between" align="center" wrap>
        {pick(place, at, setAt)}
        {pick(look, lit, (id) => setLit(id as LayerCardLook))}
        {pick(tone, strong, setStrong)}
        {pick(count, many, setMany)}
        {pick(way, lie, (id) => setLie(id as LayerCardWay))}
      </Stack>
      <Box className={s.stage} data-place={side ? 'left' : 'top'}>
        <Box className={s.tabs}><TabList size="sm" place={side ? 'side' : 'start'} aria-label={b.label} items={items} activeId={on} onChange={setOn} /></Box>
        <Box className={s.holder}>{card}</Box>
      </Box>
    </Stack>
  );
};
