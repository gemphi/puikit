import { Box, LayerCard, Stack, TabList, Text, Title, type LayerCardLook, type LayerCardWay } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { hsl, paletteColors, paletteOf } from '@pui/providers/palette';
import React from 'react';
import { THEMES } from '../appearance';
import type { Block } from '../data';
import s from './layercard.module.scss';

type Choice = { id: string; label: string };
type Turn = { label?: string; open?: string; option?: Choice[] };
/** The option a choice opens on: the one it names, or its first. */
const first = (t: Turn) => t.open ?? t.option?.[0]?.id;
type Words = { title?: string; text?: string };

/** A theme's one colour in this mode (the kit derives it from the theme's palette), or its picture's when the kit
 *  has no palette for it. */
const colourOf = (id: string, dark: boolean): string | undefined => {
  const p = paletteOf(id);
  return p ? hsl(paletteColors(p, dark).accent) : THEMES.find((t) => t.id === id)?.swatch[1];
};

const Held: React.FC<{ w?: Words }> = ({ w }) => (w?.title || w?.text ? (<>
  {w.title ? <Title level={3} className={s.word + ' ' + s.name}>{w.title}</Title> : null}
  {w.text ? <Text as="span" size="inherit" intent="inherit" className={s.word}>{w.text}</Text> : null}
</>) : null);

/**
 * `{ "kind": "layercard", "label", "theme": [ids], "scale", "chip", "thin": {title, text}, "wide": {title, text},
 *  "place": {label, option: [{id: "top"|"left", label}]}, "way": {label, option: [{id: "horizontal"|"vertical", label}]},
 *  "look": {label, option: [{id: "smooth"|"soft"|"ridge", label}]}, "contrast": {label, option: [{id: "1", label}, ...]},
 *  "layers": {label, option: [{id: "64", label}, ...]} }`:
 * the kit's card of layers of light, tried on in each of its themes. The themes are tabs: in a row over the card
 * (`top`) or, moved to its side (`left`), standing in a column. The card lies or stands, is lit smoothly, in ridges or
 * between the two, with more or less contrast between its shades (`contrast`: each option's id is its strength),
 * and is made of as many layers as the choice says (`layers` may also be one number). Each choice opens on its
 * `open` option, or its first; one left out of the data shows no control. A theme picked here is worn by the card alone (its
 * name stands in the thin section unless `thin` says other words): the person's own theme (Settings) is not
 * touched. Every word and every theme comes from data.
 */
export const LayerCardBlock: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  const themes = ((b.theme ?? THEMES.map((t) => t.id)) as string[]).map((id) => THEMES.find((t) => t.id === id)).filter((t): t is (typeof THEMES)[number] => !!t);
  const place = (b.place ?? {}) as Turn; const way = (b.way ?? {}) as Turn; const look = (b.look ?? {}) as Turn; const tone = (b.contrast ?? {}) as Turn;
  const count = (typeof b.layers === 'object' && b.layers ? b.layers : {}) as Turn;
  const [on, setOn] = React.useState(themes[0]?.id ?? '');
  const [at, setAt] = React.useState(first(place) ?? 'top');
  const [lie, setLie] = React.useState<LayerCardWay>((first(way) as LayerCardWay) ?? 'horizontal');
  const [lit, setLit] = React.useState<LayerCardLook>((first(look) as LayerCardLook) ?? 'smooth');
  const [many, setMany] = React.useState(first(count) ?? '');
  const [strong, setStrong] = React.useState(first(tone) ?? '');
  const contrast = strong ? Number(strong) : undefined;
  const layers = Number(many) || (typeof b.layers === 'number' ? b.layers : undefined);
  const side = at === 'left';
  const pick = (t: Turn, on: string, set: (id: string) => void) => (t.option?.length
    ? <TabList size="sm" variant="pills" place="start" aria-label={t.label} items={t.option} activeId={on} onChange={set} /> : null);
  const items = themes.map((t) => ({
    id: t.id, label: t.label,
    icon: <Box as="span" className={s.chip}><LayerCard still layers={16} tiers={2} look={lit} contrast={contrast} scale={b.chip ?? 0.09} color={colourOf(t.id, isDark)} /></Box>,
  }));
  const shown = themes.find((t) => t.id === on);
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
        <Box className={s.holder}>
          <LayerCard layers={layers} look={lit} contrast={contrast} scale={b.scale ?? 1} way={lie} color={colourOf(on, isDark)} aria-label={shown?.label}
            thin={<Held w={{ text: shown?.label, ...(b.thin as Words) }} />} wide={<Held w={b.wide as Words} />} />
        </Box>
      </Box>
    </Stack>
  );
};
