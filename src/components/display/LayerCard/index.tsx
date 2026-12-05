import React, { useRef } from 'react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import styles from './styles.module.scss';

export type LayerCardWay = 'horizontal' | 'vertical';
export type LayerCardLook = 'smooth' | 'faint' | 'soft' | 'ridge';

export type LayerCardProps = {
  /** How many layers of light lie between the card's edge and the heart of a section: 64 unless said. */
  layers?: number;
  /** How many tiers the layers rise in: 4 unless said. The first tier is the whole card's; the rest are each
   *  section's own. In the `ridge` look every tier begins at a lit crest. */
  tiers?: number;
  /** How the layers are lit. `smooth` (the default): every layer a shade lighter than the one under it, so the card
   *  brightens evenly from its rim to its hearts. `ridge`: each tier is lit at its crest and falls back to the colour
   *  before the next, as hills stand one behind another. `soft`: between the two, gentler crests on a card that
   *  still brightens toward its hearts. `faint`: between `smooth` and `soft`, the crests only a breath. */
  look?: LayerCardLook;
  /** How strongly the shades differ: 1 as the look is drawn, less for a quieter card, more for a bolder one. */
  contrast?: number;
  /** Lying (its long side across, the default) or standing (its long side up). */
  way?: LayerCardWay;
  /** Which section comes first: the thin one (the default) or the wide one, twice the thin. */
  lead?: 'thin' | 'wide';
  /** What stands in the thin section's heart, and in the wide one's. */
  thin?: React.ReactNode;
  wide?: React.ReactNode;
  /** The one colour the layers are shades of; the theme's own primary unless given. */
  color?: string;
  /** No colour at all: the card is frosted glass, light on a light page, until a theme is chosen for it. */
  glass?: boolean;
  /** Its true size: a bank card's (85.6 mm on its long side) times this. Left out, it fills what holds it. */
  scale?: number;
  /** Held flat: the card does not lean under the pointer (a small one in a tab, a list of many). */
  still?: boolean;
  'aria-label'?: string;
  className?: string;
};

type Var = React.CSSProperties & Record<`--${string}`, string | number>;

/** `count` layers, the first of them the `from`-th of the whole card, `per` to a tier. A layer is told where it
 *  stands: `--i` in the whole card (its shade, its corner, how near the eye), `--k` in its own stack (how far it
 *  steps in) and `--p` how far through its tier it is, from 0 at the crest (the `ridge` look's light). */
const LayerStack = ({ from, count, per }: { from: number; count: number; per: number }) => (<>
  {Array.from({ length: count }, (_, k) => (
    <Box as="span" key={k} className={styles.layer} aria-hidden="true"
      style={{ '--i': from + k, '--k': k, '--p': ((from + k) % per) / per } as Var} />
  ))}
</>);

/**
 * LayerCard: a card made of layers of light, as a lamp shows through its lens. The card is the one colour, whole,
 * from edge to edge; every layer over it is a thin, even wash of a shade of light, stepped in evenly from the one
 * under it and a little nearer the eye. No layer has an edge of its own to
 * see: the steps are fine and each lays down only a little, so the shades run into one another, and more layers
 * (`layers`) only make that smoother. `look` says how the light falls: evenly brighter toward the hearts (`smooth`),
 * a lit crest at the head of each tier (`ridge`), or some of each (`faint`, `soft`); `contrast` how strongly. The card always holds two sections, one thin and one twice it;
 * it lies or stands (`way`), and its size is a bank card's. Any line from its edge to a section's heart crosses
 * `layers` layers: the first tier the card's own, the rest the section's. Under the pointer it leans, so the layers
 * part and the depth shows. Colour, corners, light and motion are theme tokens; nothing is a picture.
 */
export const LayerCard = ({ layers = 64, tiers = 4, look = 'smooth', contrast, way = 'horizontal', lead = 'thin', thin, wide, color, glass, scale, still, className, ...rest }: LayerCardProps) => {
  const n = Math.max(2, Math.round(layers));
  const per = Math.max(1, Math.round(n / Math.max(1, Math.min(tiers, n))));
  const own = Math.min(n - 1, per);
  const el = useRef<HTMLElement | null>(null);
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    el.current?.style.setProperty('--pui-layer-x', String(((e.clientX - box.left) / box.width) * 2 - 1));
    el.current?.style.setProperty('--pui-layer-y', String(((e.clientY - box.top) / box.height) * 2 - 1));
  };
  const settle = () => { el.current?.style.removeProperty('--pui-layer-x'); el.current?.style.removeProperty('--pui-layer-y'); };
  const section = (part: 'thin' | 'wide', held: React.ReactNode) => (
    <Box key={part} className={cn(styles.section, styles[part])} data-part={part}>
      <LayerStack from={own} count={n - own} per={per} />
      <Box className={styles.heart} style={{ '--i': n, '--k': n - own } as Var}>{held}</Box>
    </Box>
  );
  const order = lead === 'thin' ? [section('thin', thin), section('wide', wide)] : [section('wide', wide), section('thin', thin)];
  return (
    <Box ref={el} role="group" aria-label={rest['aria-label']} className={cn('pui-layer-card', styles.card, className)} data-way={way} data-look={look} data-glass={glass ? '' : undefined} data-sized={scale ? '' : undefined} data-still={still || undefined}
      style={{ '--pui-layer-n': n, '--pui-layer-own': own, ...(color && !glass ? { '--pui-layer-color': color } : {}), ...(scale ? { '--pui-layer-scale': scale } : {}), ...(contrast != null ? { '--pui-layer-contrast': contrast } : {}) } as Var}
      {...(still ? {} : { onPointerMove: lean, onPointerLeave: settle })}>
      <Box className={styles.deck}>
        <LayerStack from={0} count={own} per={per} />
        <Box className={styles.pair}>{order}</Box>
      </Box>
    </Box>
  );
};

LayerCard.displayName = 'LayerCard';
