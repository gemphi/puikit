import React from 'react';
import { MessageCircle, Users, Database, Layers, Boxes, Vote, Wallet, Package, Terminal, LayoutGrid, House, ChartLine, Map, Circle, ShoppingBag, Rocket, Compass, Cpu, Link2, Network, FileText, CheckCircle2, Coins, UserRound, MapPin, CreditCard, ClipboardCheck, Hash, Heart, Sparkles, ThumbsUp, Flame, Bell, Bookmark, LifeBuoy, Volume2, Plus, type LucideIcon } from 'lucide-react';
import type { IconPath } from './data';
import SPEAK from './icon.json';
import styles from './icons.module.css';

/** THE HOUSE'S OWN MARKS, on the web as in the apps: the set `script/icon.py` draws from the
 *  measures (phikit, `asset/icon*.tsv`), copied here as it was generated. A name the house draws
 *  is drawn by the house; `icon.json` says which house mark a web name stands for where the two
 *  differ; only a name nothing draws falls back on the borrowed set below, until the house draws
 *  it too. */
const HOUSE = import.meta.glob('./icon/*.svg', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const house = (name: string): string | undefined => HOUSE['./icon/' + ((SPEAK as Record<string, string>)[name] ?? name) + '.svg'];

const MAP: Record<string, LucideIcon> = { chat: MessageCircle, users: Users, db: Database, layers: Layers, cube: Boxes, vote: Vote, wallet: Wallet, box: Package, terminal: Terminal, grid: LayoutGrid, home: House, chart: ChartLine, map: Map, bag: ShoppingBag, rocket: Rocket, compass: Compass, cpu: Cpu, link: Link2, network: Network, file: FileText, check: CheckCircle2, coin: Coins, user: UserRound, pin: MapPin, card: CreditCard, clipboard: ClipboardCheck, hash: Hash, heart: Heart, spark: Sparkles, thumb: ThumbsUp, flame: Flame, bell: Bell, bookmark: Bookmark, help: LifeBuoy, volume: Volume2, plus: Plus };
/** The icon a name in app data stands for, as a component (a button's icon). */
export const iconOf = (name: string): LucideIcon => MAP[name] || Circle;

/** Nav icon by the name used in app data. Lucide at stroke 2.75 (Organic). */
export const NavIcon: React.FC<{ name: string; size?: number }> = ({ name, size = 18 }) => {
  const drawn = house(name);
  if (drawn) return <span className={styles.phiHouseIcon} style={{ width: size, height: size }} aria-hidden dangerouslySetInnerHTML={{ __html: drawn }} />;
  const I = MAP[name] || Circle;
  return <I size={size} strokeWidth={2.75} aria-hidden />;
};

/** App mark from registry path data (100×100 box). */
export const AppGlyph: React.FC<{ paths: IconPath[]; size?: number }> = ({ paths, size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden overflow="visible">
    {paths.map((p, i) => (
      <path key={i} d={p.d} transform={p.tf} fill={p.fill} stroke={p.stroke} strokeWidth={p.sw} strokeLinecap="round" strokeLinejoin="round" />
    ))}
  </svg>
);
