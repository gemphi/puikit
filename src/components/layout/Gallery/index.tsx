import React, { useLayoutEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { Box } from '../Box';
import { Button } from '../../primitives/Button';
import styles from './styles.module.scss';

export type GalleryProps = {
  children: React.ReactNode;
  /** The columns in turn: each its share of the page's width (0.5: half the page) and how many cards it stacks (1 or
   *  2). By default a half, a quarter of two, a double of two thirds, two fifths of two: never one size, as Phiegg's
   *  mosaic, while one card shows a third at the edge and the next takes half the page, as Apple's product pages slide.
   *  `square` makes a column as wide as the row is tall, whatever its share. */
  pattern?: { share: number; stack?: number; square?: boolean }[];
  /** The cards' height (any CSS length). */
  height?: string;
  prevLabel?: string; nextLabel?: string;
  className?: string;
  'aria-label'?: string;
};

const PATTERN = [{ share: 0.5 }, { share: 0.25, stack: 2 }, { share: 2 / 3 }, { share: 0.4, stack: 2 }];

/**
 * Gallery: one sideways row of large cards that runs to the window's edges, over the shell's side panel where it is
 * open, while its first card starts where the page's words start. Its columns take the `pattern` in turn (a share of
 * the page's width, one card or two stacked), so the cards are never one size; the row snaps a column at a time, and
 * the arrows move it by one. Any list can be shown this way (the `slide` view mode).
 */
export const Gallery = ({ children, pattern = PATTERN, height = 'min(64vh, 34rem)', prevLabel = 'Before', nextLabel = 'Next', className, ...rest }: GalleryProps) => {
  const outer = useRef<HTMLElement | null>(null);
  const track = useRef<HTMLElement | null>(null);
  // How far the page's column stands in from the window's edges: the row reaches out by that much on each side.
  useLayoutEffect(() => {
    const fit = () => {
      const el = outer.current; if (!el) return;
      el.style.setProperty('--pui-gallery-l', '0px'); el.style.setProperty('--pui-gallery-r', '0px');
      const box = el.getBoundingClientRect(); const page = document.documentElement.clientWidth;
      el.style.setProperty('--pui-gallery-l', `${Math.max(0, box.left)}px`);
      el.style.setProperty('--pui-gallery-r', `${Math.max(0, page - box.right)}px`);
    };
    fit();
    const seen = new ResizeObserver(fit);
    if (outer.current?.parentElement) seen.observe(outer.current.parentElement);
    window.addEventListener('resize', fit);
    return () => { seen.disconnect(); window.removeEventListener('resize', fit); };
  }, []);
  // An arrow lands on the next column's start (or the one before), never between two: the column nearest where the
  // row stands, then one along, where the row's snap would put it.
  const step = (way: number) => {
    const el = track.current; if (!el) return;
    const columns = Array.from(el.querySelectorAll<HTMLElement>('[data-gallery-card]'));
    if (!columns.length) return;
    // Where the row stands for each column (the last ones stop at the row's end), so one press is always one move.
    const end = el.scrollWidth - el.clientWidth;
    const stops = [...new Set(columns.map((c) => Math.min(end, c.offsetLeft - columns[0].offsetLeft)))];
    const at = stops.reduce((best, x, i) => (Math.abs(x - el.scrollLeft) < Math.abs(stops[best] - el.scrollLeft) ? i : best), 0);
    el.scrollTo({ left: stops[Math.max(0, Math.min(stops.length - 1, at + way))], behavior: 'smooth' });
  };
  // The cards gathered into the pattern's columns, in turn.
  const cards = React.Children.toArray(children);
  const columns: { share: number; square?: boolean; cards: React.ReactNode[] }[] = [];
  for (let at = 0, k = 0; at < cards.length; k++) {
    const p = pattern[k % pattern.length]; const n = Math.max(1, p.stack ?? 1);
    columns.push({ share: p.share, square: p.square, cards: cards.slice(at, at + n) }); at += n;
  }
  return (
    <Box ref={outer} as="section" className={cn(styles.gallery, className)} aria-roledescription="carousel" aria-label={rest['aria-label']} style={{ '--pui-gallery-h': height } as React.CSSProperties}>
      <Box ref={track} className={styles.track} role="list">
        {columns.map((col, i) => (
          <Box key={i} data-gallery-card className={col.square ? cn(styles.column, styles.square) : styles.column} style={{ '--pui-gallery-share': col.share } as React.CSSProperties}>
            {col.cards.map((c, j) => <Box key={j} role="listitem" className={styles.card}>{c}</Box>)}
          </Box>
        ))}
      </Box>
      <Box className={styles.steps}>
        <Button variant="glass" iconLeft={ChevronLeft} aria-label={prevLabel} onClick={() => step(-1)} />
        <Button variant="glass" iconLeft={ChevronRight} aria-label={nextLabel} onClick={() => step(1)} />
      </Box>
    </Box>
  );
};
