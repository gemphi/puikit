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
 *  its sidebar. The open bar is then narrower, so the two stand side by side with room between them. */
const PIN = { from: 6.5, high: 11, thin: 1.75, wide: 6, beside: 4 };
export const ShellPin: React.FC<{ open: boolean; pair?: boolean }> = ({ open, pair }) => {
  const wide = open ? (pair ? PIN.beside : PIN.wide) : PIN.thin;
  const side = PIN.high / 2;
  return (
    <svg viewBox="0 0 24 24" width="1.25rem" height="1.25rem" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <rect x={PIN.from} y={PIN.from} height={PIN.high} width={wide} rx={wide / 2} fill="currentColor" stroke="none" className={styles.pinPill} />
      {pair ? <rect x={24 - PIN.from - side} y={PIN.from} height={side} width={side} rx={side * 0.3} fill="currentColor" stroke="none" data-pin-pair="" /> : null}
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
