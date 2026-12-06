import React from 'react';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import { Text } from '../../primitives/Text';
import { Pressable } from '../../primitives/Pressable';
import styles from './styles.module.scss';

/** The pin is NOT a pin: it is the square with the vertical bar - the window with its sidebar, which is the
 *  house's logic for it. The bar is the stroke's own weight while the panel is folded, and fills the sidebar's
 *  share of the square while it is open.
 *  `pair` gives it a second part: a square at the top right, half the bar's height, the window's content beside
 *  its sidebar. The bar is then narrower, so the two stand side by side with room between them, and it does not
 *  fold to a line: a pair has no thin bar.
 *  `pair="sharp"`: that square's top right and bottom left corners are sharp, the other two round, a leaf.
 *  Sharp is never a point: such a corner keeps a least radius.
 *  `pair="leaf"`: the two are leaves turned toward each other: the square as in `sharp` with its top left rounder,
 *  the bar sharp at its top left and bottom right, round at the other two.
 *  `pair="soft"`: the leaf with its square's top right and bottom left rounder, between sharp and round.
 *  In both the bar is exactly half the square's width, the square exactly half the bar's height, and the two stand
 *  with more room at the frame's sides than over and under them.
 *  `pair="step"`: the leaf with its square's corners stepping down round it from the top left: 3, 2.5, 2, 1.5 of
 *  the pin's 24, so no two are alike and the top's two fill its side.
 *  `pair="cross"`: the same four sizes with the larger two across from each other: 3, 2, 2.5, 1.5.
 *  `pair={[3, 1.4, 1.5, 1.3]}`: the leaf in halves with its square's corners as given, top left first, in the pin's
 *  24. Corners too large for the square are scaled down together, as a browser does with a border's.
 *  `pair={{ corner: [3, 2.5, 2, 1.5], bar: 4, wide: 5.5, high: 11 }}`: the same with the bar's width and the right
 *  shape's width and height given too, so the shape may stand twice as high as it is wide, as the face's own hole
 *  does. The two stand in the middle of the frame.
 *  `edge: [1, 2, 1.5, 2.5]` beside them: the frame's own thickness at its top, right, foot and left, in place of
 *  the one even line, as the face's letters are thicker at their sides than over and under; the two parts then
 *  stand in the middle of the room the frame leaves.
 *  `pair="cut"`: the frame is cut at its foot, from its right side as far as the square's near side and as high as
 *  leaves the square its room, so the frame is a p: the bar stands in its stem, the square in its bowl. */
export type ShellPinShape = { corner: number[]; bar?: number; wide?: number; high?: number; edge?: number[] };
export type ShellPinPair = boolean | 'sharp' | 'leaf' | 'soft' | 'step' | 'cross' | 'cut' | number[] | ShellPinShape;
const PIN = { box: 24, edge: 3, corner: 5, line: 1.75, from: 6.5, high: 11, thin: 1.75, wide: 6, beside: 4, gap: 1.5, stem: 3, round: 0.3, rounder: 0.6, least: 0.12, soft: 0.22, step: [3, 2.5, 2, 1.5], cross: [3, 2, 2.5, 1.5] };
/** A box from its top left corner, each corner by its own radius: top left, top right, bottom right, bottom left. */
const box = (x: number, y: number, w: number, h: number, corner: number[]) => {
  const n = (v: number) => Math.round(v * 1000) / 1000; const [a, b, c, d] = corner.map(n);
  return `M${n(x + a)} ${y}H${n(x + w - b)}A${b} ${b} 0 0 1 ${n(x + w)} ${n(y + b)}V${n(y + h - c)}A${c} ${c} 0 0 1 ${n(x + w - c)} ${n(y + h)}H${n(x + d)}A${d} ${d} 0 0 1 ${x} ${n(y + h - d)}V${n(y + a)}A${a} ${a} 0 0 1 ${n(x + a)} ${y}Z`;
};
/** Four corners that fit a box so wide and so high: where two on one side would meet, all are scaled down together. */
const fit = (corner: number[], w: number, h: number) => {
  const c = [0, 1, 2, 3].map((i) => Math.max(0, Number(corner[i]) || 0));
  const most = Math.max((c[0] + c[1]) / w, (c[2] + c[3]) / w, (c[1] + c[2]) / h, (c[3] + c[0]) / h);
  return most > 1 ? c.map((r) => r / most) : c;
};
/** The frame as a body of its own thickness at each side (top, right, foot, left): the frame's outer edge, and the
 *  room inside it cut out, each of the room's corners as round as the frame's less the two sides that meet there. */
const edged = ([t, r, b, l]: number[]) => {
  const n = (v: number) => Math.round(v * 1000) / 1000; const half = PIN.line / 2;
  const o = PIN.edge - half; const far = PIN.box - o; const R = PIN.corner + half;
  const x0 = o + l; const x1 = far - r; const y0 = o + t; const y1 = far - b; const in_ = (side: number) => Math.max(0, R - side);
  const arc = (rx: number, ry: number, x: number, y: number) => `A${n(rx)} ${n(ry)} 0 0 1 ${n(x)} ${n(y)}`;
  const outer = `M${n(o + R)} ${n(o)}H${n(far - R)}${arc(R, R, far, o + R)}V${n(far - R)}${arc(R, R, far - R, far)}H${n(o + R)}${arc(R, R, o, far - R)}V${n(o + R)}${arc(R, R, o + R, o)}Z`;
  const inner = `M${n(x0 + in_(l))} ${n(y0)}H${n(x1 - in_(r))}${arc(in_(r), in_(t), x1, y0 + in_(t))}V${n(y1 - in_(b))}${arc(in_(r), in_(b), x1 - in_(r), y1)}H${n(x0 + in_(l))}${arc(in_(l), in_(b), x0, y1 - in_(b))}V${n(y0 + in_(t))}${arc(in_(l), in_(t), x0 + in_(l), y0)}Z`;
  return outer + inner;
};
/** The frame as a p: whole to `foot` down its right side, then in to `stem` and down to its own foot. No corner is
 *  sharp: the bowl's and the stem's are a little less round than the frame's, the inner one least. */
const cutFrame = (stem: number, foot: number) => {
  const { edge: e, corner: c, box: size } = PIN; const far = size - e; const bowl = c * 0.8; const turn = c * 0.4; const end = c * 0.6;
  return `M${e + c} ${e}H${far - c}A${c} ${c} 0 0 1 ${far} ${e + c}V${foot - bowl}A${bowl} ${bowl} 0 0 1 ${far - bowl} ${foot}H${stem + turn}A${turn} ${turn} 0 0 0 ${stem} ${foot + turn}`
    + `V${far - end}A${end} ${end} 0 0 1 ${stem - end} ${far}H${e + bowl}A${bowl} ${bowl} 0 0 1 ${e} ${far - bowl}V${e + c}A${c} ${c} 0 0 1 ${e + c} ${e}Z`;
};
export const ShellPin: React.FC<{ open: boolean; pair?: ShellPinPair }> = ({ open, pair }) => {
  const cut = pair === 'cut'; const soft = pair === 'soft'; const given: ShellPinShape | null = Array.isArray(pair) ? { corner: pair } : pair && typeof pair === 'object' ? pair : null; const own = given?.corner ?? (pair === 'step' || pair === 'cross' ? PIN[pair] : null); const leaf = pair === 'leaf' || soft || !!own;
  const alone = open ? PIN.wide : PIN.thin;
  const side = PIN.high / 2; const room = PIN.from - PIN.edge;
  // A leaf's and a soft's bar, and that of a pin given its square's corners, is half as wide as the square, as the square is half as high as the bar; the two then
  // stand in the middle of the frame, with more room left at its sides than over and under them.
  const slim = pair === 'leaf' || soft || !!given;
  // The right shape: a square half the bar's height, unless its width and height are given (never higher than the bar).
  const across = given?.wide ?? side; const down = Math.min(given?.high ?? given?.wide ?? side, PIN.high);
  const wide = pair ? (cut ? PIN.stem : given?.bar ?? (slim ? side / 2 : PIN.beside)) : alone;
  // A frame of uneven thickness leaves its room off the middle: the parts move with the room.
  const edge = !cut && given?.edge?.length === 4 ? given.edge.map((v) => Math.max(0, Number(v) || 0)) : null;
  const over = edge ? (edge[3] - edge[1]) / 2 : 0; const under = edge ? (edge[0] - edge[2]) / 2 : 0; const top = PIN.from + under;
  const left = (slim ? (PIN.box - (wide + PIN.gap + across)) / 2 : PIN.from) + over;
  const at = slim ? left + wide + PIN.gap : PIN.box - PIN.from - side + over;
  // In the p the bar stands in the middle of the stem; otherwise it starts where the frame's room ends.
  const x = cut ? (PIN.edge + at - wide) / 2 : left;
  const half = wide / 2; const r = side * PIN.round;
  // Each part's corners, top left first. A sharp one is never a point: it keeps the least radius.
  const s = side * PIN.least;
  const bar = leaf ? [s, half, s, half] : [half, half, half, half];
  const t = side * (soft ? PIN.soft : PIN.least);
  const square = own ? fit(own, across, down) : leaf ? [side * PIN.rounder, t, r, t] : pair === 'sharp' ? [r, s, r, s] : [r, r, r, r];
  return (
    <svg viewBox="0 0 24 24" width="1.25rem" height="1.25rem" fill="none" stroke="currentColor" strokeWidth={PIN.line} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-pin={pair === true ? 'pair' : given ? 'given' : pair || undefined}>
      {edge ? <path d={edged(edge)} fill="currentColor" stroke="none" fillRule="evenodd" data-pin-edge="" /> : cut ? <path d={cutFrame(at, PIN.from + side + room)} /> : <rect x={PIN.edge} y={PIN.edge} width={PIN.box - 2 * PIN.edge} height={PIN.box - 2 * PIN.edge} rx={PIN.corner} />}
      {leaf
        ? <path d={box(x, top, wide, PIN.high, bar)} fill="currentColor" stroke="none" data-pin-bar="" />
        : <rect x={x} y={top} height={PIN.high} width={wide} rx={half} fill="currentColor" stroke="none" className={styles.pinPill} data-pin-bar="" />}
      {pair ? <path d={box(at, top, across, down, square)} fill="currentColor" stroke="none" data-pin-pair="" /> : null}
    </svg>
  );
};

/** The back arrow, drawn like the pin: the same box, the same rounded line, the same weight. */
export const ShellBack: React.FC = () => (
  <svg viewBox="0 0 24 24" width="1.25rem" height="1.25rem" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.5 6.5 9 12l5.5 5.5" />
  </svg>
);

/** The header's back control: the arrow alone, styled exactly like the pin (no button box of its own). */
export const ShellBackButton: React.FC<{ label: string; onClick: () => void; disabled?: boolean }> = ({ label, onClick, disabled }) => (
  <Pressable className={styles.pin} onClick={disabled ? undefined : onClick} disabled={disabled} aria-disabled={disabled || undefined} aria-label={label} title={label}>
    <ShellBack />
  </Pressable>
);

export type ShellBrandProps = {
  /** `wordmark` is the drawn name shown in place of the plain one. With a wordmark the glyph is its first letter: open
   *  shows the wordmark alone, closed the glyph alone, so the letter stays put and the rest of the word comes and goes. */
  brand: { name: string; glyph?: React.ReactNode; wordmark?: React.ReactNode };
  open: boolean;
  onHome: () => void;
  onToggle: () => void;
  openLabel: string;
  closeLabel: string;
};

/**
 * The header's first cell, exactly as wide as the sidebar under it. Open: the logo (glyph and name) and the pin at the
 * cell's end. Closed: the glyph alone over the rail; under the pointer it gives way to the pin that opens the panel.
 */
export const ShellBrand: React.FC<ShellBrandProps> = ({ brand, open, onHome, onToggle, openLabel, closeLabel }) => (
  <Box className={cn(styles.brandCell, open ? styles.brandOpen : styles.brandClosed, brand.glyph && brand.wordmark && styles.brandLead)}>
    <Pressable className={styles.brand} onClick={onHome} aria-label={brand.name}>
      {brand.glyph && !(open && brand.wordmark) && <Box className={styles.brandGlyph}>{brand.glyph}</Box>}
      {open && (brand.wordmark ?? <Text as="span" className={styles.brandName}>{brand.name}</Text>)}
    </Pressable>
    <Pressable className={styles.pin} onClick={onToggle} aria-expanded={open} aria-label={open ? closeLabel : openLabel} title={open ? closeLabel : openLabel}>
      <ShellPin open={open} />
    </Pressable>
  </Box>
);
