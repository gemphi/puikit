import React from 'react';
import type { IconPath } from './data';
import SPEAK from './icon.json';
import styles from './icons.module.css';

/** THE HOUSE'S OWN MARKS, on the web as in the apps: the set `script/icon.py` draws from the
 *  measures (phikit, `crates/appkit/asset/icon*.tsv`), copied here as it was generated. Every
 *  icon the kit shows is one of them; `icon.json` says which house mark a web name stands for
 *  where the two differ. A name the house does not draw shows the house's plain round and says
 *  so on the console, so the missing mark is drawn into the table rather than borrowed. */
const HOUSE = import.meta.glob('./icon/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const said = new Set<string>();
const drawnOf = (name: string): string => {
  const svg = HOUSE['./icon/' + ((SPEAK as Record<string, string>)[name] ?? name) + '.svg'];
  if (svg) return svg;
  if (!said.has(name)) { said.add(name); console.warn(`phi-kit: the house draws no mark called "${name}"`); }
  return HOUSE['./icon/circle.svg'];
};

/** A house mark by its name, in the colour of the words around it: at a size, or filling its seat without one. */
export const Mark: React.FC<{ name: string; size?: number; className?: string }> = ({ name, size, className }) => (
  <span className={className ? `${styles.phiHouseIcon} ${className}` : styles.phiHouseIcon} style={size ? { width: size, height: size } : undefined} aria-hidden dangerouslySetInnerHTML={{ __html: drawnOf(name) }} />
);

/** The mark of a name with no picture of its own: its first letter or figure, drawn on the construction (the house's
 *  `icon-letter.tsv`), never set in type and never two initials; anything else is the house's open letter. */
export const letterOf = (name?: string): string => {
  const c = (name ?? '').trim().charAt(0).toLowerCase();
  return /^[a-z0-9]$/.test(c) ? 'letter-' + c : 'letter-any';
};

/** A face with no picture: its name's letter mark, for an avatar's `icon` (it fills the avatar's seat). */
export const FaceMark: React.FC<{ name?: string }> = ({ name }) => <Mark name={letterOf(name)} />;

/** The mark a name stands for, as a component that takes a size (a button's `iconLeft`): one per name. */
export type Glyph = React.FC<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
const GLYPH = new Map<string, Glyph>();
export const iconOf = (name: string): Glyph => {
  let g = GLYPH.get(name);
  if (!g) { const one: Glyph = ({ size = 16, className }) => <Mark name={name} size={size} className={className} />; one.displayName = `Mark(${name})`; GLYPH.set(name, (g = one)); }
  return g;
};

/** Nav icon by the name used in app data: the house mark. */
export const NavIcon: React.FC<{ name: string; size?: number }> = ({ name, size = 18 }) => <Mark name={name} size={size} />;

/** App mark from registry path data (100×100 box). */
export const AppGlyph: React.FC<{ paths: IconPath[]; size?: number }> = ({ paths, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden overflow="visible">
    {paths.map((p, i) => (
      <path key={i} d={p.d} transform={p.tf} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} strokeLinecap="round" strokeLinejoin="round" />
    ))}
  </svg>
);
