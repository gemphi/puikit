import { Box, LayerCard, Stack, TabList, Text, Title, type LayerCardWay } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { hsl, paletteColors, paletteOf } from '@pui/providers/palette';
import React from 'react';
import { THEMES } from '../appearance';
import type { Block } from '../data';
import s from './layercard.module.scss';

type Choice = { id: string; label: string };
type Turn = { label?: string; option?: Choice[] };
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
 * `{ "kind": "layercard", "label", "theme": [ids], "layers", "scale", "chip", "thin": {title, text}, "wide": {title, text},
 *  "place": {label, option: [{id: "top"|"left", label}]}, "way": {label, option: [{id: "horizontal"|"vertical", label}]} }`:
 * the kit's card of layers of light, tried on in each of its themes. The themes are tabs: in a row over the card
 * (`top`) or, moved to its side (`left`), standing in a column; the card lies or stands. A theme picked here is worn
 * by the card alone (its name stands in the thin section unless `thin` says other words): the person's own theme (Settings) is not touched. Every word and every theme comes from data.
 */
export const LayerCardBlock: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  const themes = ((b.theme ?? THEMES.map((t) => t.id)) as string[]).map((id) => THEMES.find((t) => t.id === id)).filter((t): t is (typeof THEMES)[number] => !!t);
  const place = (b.place ?? {}) as Turn; const way = (b.way ?? {}) as Turn;
  const [on, setOn] = React.useState(themes[0]?.id ?? '');
  const [at, setAt] = React.useState(place.option?.[0]?.id ?? 'top');
  const [lie, setLie] = React.useState<LayerCardWay>((way.option?.[0]?.id as LayerCardWay) ?? 'horizontal');
  const side = at === 'left';
  const items = themes.map((t) => ({
    id: t.id, label: t.label,
    icon: <Box as="span" className={s.chip}><LayerCard still layers={16} tiers={2} scale={b.chip ?? 0.09} color={colourOf(t.id, isDark)} /></Box>,
  }));
  const shown = themes.find((t) => t.id === on);
  return (
    <Stack direction="column" gap={4} className={s.block}>
      <Stack direction="row" gap={3} justify="between" align="center" wrap>
        {place.option?.length ? <TabList size="sm" variant="pills" place="start" aria-label={place.label} items={place.option} activeId={at} onChange={setAt} /> : <Box />}
        {way.option?.length ? <TabList size="sm" variant="pills" place="start" aria-label={way.label} items={way.option} activeId={lie} onChange={(id) => setLie(id as LayerCardWay)} /> : <Box />}
      </Stack>
      <Box className={s.stage} data-place={side ? 'left' : 'top'}>
        <Box className={s.tabs}><TabList size="sm" place={side ? 'side' : 'start'} aria-label={b.label} items={items} activeId={on} onChange={setOn} /></Box>
        <Box className={s.holder}>
          <LayerCard layers={b.layers} scale={b.scale ?? 1} way={lie} color={colourOf(on, isDark)} aria-label={shown?.label}
            thin={<Held w={{ text: shown?.label, ...(b.thin as Words) }} />} wide={<Held w={b.wide as Words} />} />
        </Box>
      </Box>
    </Stack>
  );
};
