import React, { useRef } from 'react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import styles from './styles.module.scss';

export type LayerCardWay = 'horizontal' | 'vertical';

export type LayerCardProps = {
  /** How many layers of light lie between the card's edge and the heart of a section: 64 unless said. */
  layers?: number;
  /** How many tiers the layers rise in, a ledge between one tier and the next: 4 unless said. The first tier is the
   *  whole card's; the rest are each section's own. */
  tiers?: number;
  /** Lying (its long side across, the default) or standing (its long side up). */
  way?: LayerCardWay;
  /** Which section comes first: the thin one (the default) or the wide one, twice the thin. */
  lead?: 'thin' | 'wide';
  /** What stands in the thin section's heart, and in the wide one's. */
  thin?: React.ReactNode;
  wide?: React.ReactNode;
  /** The one colour the layers are shades of; the theme's own primary unless given. */
  color?: string;
  /** Its true size: a bank card's (85.6 mm on its long side) times this. Left out, it fills what holds it. */
  scale?: number;
  /** Held flat: the card does not lean under the pointer (a small one in a tab, a list of many). */
  still?: boolean;
  'aria-label'?: string;
  className?: string;
};

type Var = React.CSSProperties & Record<`--${string}`, string | number>;

/** `count` layers, the first of them the `from`-th of the whole card, `per` to a tier. A layer is told where it
 *  stands: `--i` in the whole card and `--j` the ledges under it there (its shade, its corner, how near the eye);
 *  `--k` in its own stack and `--g` the ledges under it there (how far it steps in). */
const LayerStack = ({ from, count, per }: { from: number; count: number; per: number }) => (<>
  {Array.from({ length: count }, (_, k) => (
    <Box as="span" key={k} className={styles.layer} aria-hidden="true"
      style={{ '--i': from + k, '--j': Math.floor((from + k) / per), '--k': k, '--g': Math.floor(k / per) } as Var} />
  ))}
</>);

/**
 * LayerCard: a card made of layers of light, as a lamp shows through its lens. Every layer is a faint wash of the
 * one colour, stepped in from the one under it and a little nearer the eye, lit from the side against the one that
 * holds it and gone by the theme's mark; where more layers lie over one another there is more light, so the rim is
 * dim and the heart is bright, and nothing but the count of layers makes the shades. The layers rise in tiers with a
 * ledge between them, as a moulded lid does. The card always holds two sections, one thin and one twice it; it lies
 * or stands (`way`), and its size is a bank card's. Any line from its edge to a section's heart crosses `layers`
 * layers: the first tier the card's own, the rest the section's. Under the pointer it leans, so the layers part and
 * the depth shows. Colour, corners, light and motion are theme tokens; nothing is a picture.
 */
export const LayerCard = ({ layers = 64, tiers = 4, way = 'horizontal', lead = 'thin', thin, wide, color, scale, still, className, ...rest }: LayerCardProps) => {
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
      <Box className={styles.heart} style={{ '--i': n, '--j': Math.floor((n - 1) / per), '--k': n - own, '--g': Math.floor((n - own - 1) / per) } as Var}>{held}</Box>
    </Box>
  );
  const order = lead === 'thin' ? [section('thin', thin), section('wide', wide)] : [section('wide', wide), section('thin', thin)];
  return (
    <Box ref={el} role="group" aria-label={rest['aria-label']} className={cn('pui-layer-card', styles.card, className)} data-way={way} data-sized={scale ? '' : undefined} data-still={still || undefined}
      style={{ '--pui-layer-n': n, '--pui-layer-own': own, ...(color ? { '--pui-layer-color': color } : {}), ...(scale ? { '--pui-layer-scale': scale } : {}) } as Var}
      {...(still ? {} : { onPointerMove: lean, onPointerLeave: settle })}>
      <Box className={styles.deck}>
        <LayerStack from={0} count={own} per={per} />
        <Box className={styles.pair}>{order}</Box>
      </Box>
    </Box>
  );
};

LayerCard.displayName = 'LayerCard';
