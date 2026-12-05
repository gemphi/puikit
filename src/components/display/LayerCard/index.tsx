import React, { useRef, useState } from 'react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import { TabList } from '../../navigation/TabList';
import styles from './styles.module.scss';

export type LayerCardWay = 'horizontal' | 'vertical';
export type LayerCardLook = 'smooth' | 'faint' | 'soft' | 'ridge';
export type LayerCardShape = 'even' | 'p' | 'b';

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
  /** Its room. `card` (the default): a bank card's shape. `room`: it fills what holds it, whatever that shape is, as
   *  a layout does: its thin section is then a nav's (a third at most) and its hearts hold content that scrolls. */
  fit?: 'card' | 'room';
  /** The thin section drawn in to its icons alone. */
  narrow?: boolean;
  /** Its corners. `even` (the default): all alike. `p` and `b`: unlike, as the letters stand: the least round where
   *  the stem ends, the fullest where the bowl is; none is sharp. Its two sections meet with corners of one size. */
  shape?: LayerCardShape;
  /** The shape turned over, across (`x`), up and down (`y`) or both, so that a card beside another, or over it, can
   *  turn the corners of one size toward it. */
  flip?: 'x' | 'y' | 'xy';
  /** Its ground. `gradient` (the default): the colour running to a lighter shade from side to side, and a card
   *  inside a card runs against the one that holds it, so they enter one another. `flat`: the colour, whole. */
  ground?: 'flat' | 'gradient';
  /** With no room for both sections (a card too small, a layout on a phone), the card shows one at a time under two
   *  tabs; these are their names, and the row's. Left out, the sections only grow smaller. */
  tabs?: { thin: string; wide: string; label?: string };
  /** Which of the two shows first under the tabs: the wide one unless said. */
  show?: 'thin' | 'wide';
  /** A box: said (shut or open), the card is the base of a box with a lid on it, hinged on its long side. Shut, the
   *  lid lies on the base and shows its `cover`; open, it has turned half a turn on the hinge and lies beyond the
   *  base, showing what it holds inside, `lid`. A box always lies. Left out, the card is a card. */
  open?: boolean;
  /** What stands on the lid's outside, and in its inside (the one wide tray). */
  cover?: React.ReactNode;
  lid?: React.ReactNode;
  /** Pressed (or Enter, Space): the card is then a button, and says whether it is open. */
  onPress?: () => void;
  /** Held flat: the card does not lean under the pointer (a small one in a tab, a list of many). */
  still?: boolean;
  'aria-label'?: string;
  className?: string;
};

type Var = React.CSSProperties & Record<`--${string}`, string | number>;

/** `count` layers, the first of them the `from`-th of the whole card, `per` to a tier, each tier in its own stack. A
 *  layer is told where it stands: `--i` in the whole card (its shade, its corner), `--k` in its own section (how far
 *  it steps in) and `--p` how far through its tier it is, from 0 at the crest. A stack stands as near the eye as its
 *  first layer, and fades as one from its lit side to nothing: no layer ends in a line of its own. */
const LayerStack = ({ from, count, per }: { from: number; count: number; per: number }) => {
  const tiers: number[][] = [];
  for (let k = 0; k < count; k += 1) (tiers[Math.floor((from + k) / per) - Math.floor(from / per)] ??= []).push(k);
  return (<>
    {tiers.map((ks, t) => (
      <Box key={t} className={styles.stack} data-stack="" aria-hidden="true" style={{ '--i': from + ks[0] } as Var}>
        {ks.map((k) => <Box as="span" key={k} className={styles.layer} style={{ '--i': from + k, '--k': k, '--p': ((from + k) % per) / per } as Var} />)}
      </Box>
    ))}
  </>);
};

type Part = 'thin' | 'wide' | 'whole';
/** A base's two sections in their order. */
const base0 = (lead: 'thin' | 'wide'): ('thin' | 'wide')[] => (lead === 'thin' ? ['thin', 'wide'] : ['wide', 'thin']);
/** One leaf: the card's own tier, then its sections side by side (a base's two, a lid's one), each `n - own` layers
 *  more to its heart. */
const Leaf = ({ n, per, own, parts, head, className }: { n: number; per: number; own: number; parts: [Part, React.ReactNode][]; head?: React.ReactNode; className?: string }) => (
  <Box className={cn(styles.deck, className)}>
    <LayerStack from={0} count={own} per={per} />
    <Box className={styles.pair}>
      {head}
      {parts.map(([part, held]) => (
        <Box key={part} className={cn(styles.section, styles[part])} data-part={part}>
          <LayerStack from={own} count={n - own} per={per} />
          <Box className={styles.heart} style={{ '--i': n, '--k': n - own } as Var}>{held}</Box>
        </Box>
      ))}
    </Box>
  </Box>
);

/**
 * LayerCard: a card made of layers of light, as a lamp shows through its lens. The card is the one colour, whole,
 * running to a lighter shade of itself from side to side; every layer over it is a thin wash of a shade of light,
 * stepped in evenly from the one under it, and each tier of layers is lit from one side and gone before the other,
 * against the ground that holds it. Nothing in it is one flat colour and nothing ends in a line: the steps are fine and each lays
 * down only a little, so the shades run into one another, and more layers (`layers`) only make that smoother. `look`
 * says how the light falls: evenly brighter toward the hearts (`smooth`), a lit crest at the head of each tier
 * (`ridge`), or some of each (`faint`, `soft`); `contrast` how strongly; `glass` leaves the colour out. The card
 * always holds two sections, one thin and one twice it; it lies or stands (`way`), and its size is a bank card's. Any
 * line from its edge to a section's heart crosses `layers` layers: the first tier the card's own, the rest the
 * section's. Under the pointer it leans, so the layers part and the depth shows. With `open` it is a box: a lid of
 * the same layers lies on it and turns on the long hinge to lie beyond it. Colour, corners, light and motion are
 * theme tokens; nothing is a picture.
 */
export const LayerCard = ({ layers = 64, tiers = 4, look = 'smooth', contrast, way = 'horizontal', lead = 'thin', thin, wide, color, glass, scale, fit = 'card', narrow, shape = 'even', flip, ground = 'gradient', tabs, show = 'wide', open, cover, lid, onPress, still, className, ...rest }: LayerCardProps) => {
  const n = Math.max(2, Math.round(layers));
  const per = Math.max(1, Math.round(n / Math.max(1, Math.min(tiers, n))));
  const own = Math.min(n - 1, per);
  const boxed = open !== undefined;
  // Which section shows while there is room for one only: the wide one until the other's tab is pressed.
  const [shown, setShown] = useState<'thin' | 'wide'>(show);
  const head = tabs ? (
    <Box className={styles.tabs}>
      <TabList size="sm" variant="pills" place="start" aria-label={tabs.label} activeId={shown} onChange={(id) => setShown(id as 'thin' | 'wide')}
        items={base0(lead).map((part) => ({ id: part, label: tabs[part] }))} />
    </Box>) : null;
  const el = useRef<HTMLElement | null>(null);
  const lean = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    el.current?.style.setProperty('--pui-layer-x', String(((e.clientX - box.left) / box.width) * 2 - 1));
    el.current?.style.setProperty('--pui-layer-y', String(((e.clientY - box.top) / box.height) * 2 - 1));
  };
  const settle = () => { el.current?.style.removeProperty('--pui-layer-x'); el.current?.style.removeProperty('--pui-layer-y'); };
  const base: [Part, React.ReactNode][] = lead === 'thin' ? [['thin', thin], ['wide', wide]] : [['wide', wide], ['thin', thin]];
  const leaf = { n, per, own };
  const press = onPress ? {
    role: 'button', tabIndex: 0, 'aria-expanded': boxed ? !!open : undefined, onClick: onPress,
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPress(); } },
  } : { role: 'group' };
  return (
    <Box ref={el} {...press} aria-label={rest['aria-label']} className={cn('pui-layer-card', styles.card, className)} data-way={boxed ? 'horizontal' : way} data-look={look}
      data-glass={glass ? '' : undefined} data-sized={scale ? '' : undefined} data-still={still || undefined} data-fit={fit} data-narrow={narrow ? '' : undefined} data-shape={shape} data-flip={flip} data-ground={ground} data-tabs={tabs ? '' : undefined} data-shown={tabs ? shown : undefined} data-box={boxed ? '' : undefined} data-open={boxed ? String(!!open) : undefined}
      style={{ '--pui-layer-n': n, '--pui-layer-own': own, ...(color && !glass ? { '--pui-layer-color': color } : {}), ...(scale ? { '--pui-layer-scale': scale } : {}), ...(contrast != null ? { '--pui-layer-contrast': contrast } : {}) } as Var}
      {...(still ? {} : { onPointerMove: lean, onPointerLeave: settle })}>
      <Box className={styles.tilt}>
        <Leaf {...leaf} parts={base} head={head} />
        {boxed ? (
          <Box className={styles.lid}>
            <Leaf {...leaf} parts={[['whole', cover]]} className={styles.out} />
            <Leaf {...leaf} parts={[['whole', lid]]} className={styles.in} />
          </Box>
        ) : null}
      </Box>
    </Box>
  );
};

LayerCard.displayName = 'LayerCard';
