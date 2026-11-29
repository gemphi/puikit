import React, { createContext, useContext, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Maximize2, Minimize2, PanelBottomOpen, RotateCcw, X } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { Box } from '../Box';
import { Button } from '../../primitives/Button';
import { Text } from '../../primitives/Text';
import { Title } from '../../primitives/Title';
import styles from './styles.module.scss';
import { useTitleShown } from '../ShownTitle';
import { WithHeadTools } from '../HeadTools';

/** A section's title, left out when it would only repeat a title already shown above (the page's, its column's). */
/** Its icon goes with it: a section whose title is already shown keeps no bare icon either. */
const SectionTitle: React.FC<{ title: React.ReactNode; size?: string; icon?: React.ReactNode }> = ({ title, size, icon }) =>
  useTitleShown(title) ? null : <>
    {icon && <Box as="span" className={cn(styles.icon, 'pui-label-icon')} aria-hidden="true">{icon}</Box>}
    {typeof title === 'string' ? (size === 'lg' ? <Title level={3} size="lg">{title}</Title> : <Text size="sm" weight="semibold">{title}</Text>) : title}
  </>;

/** A hint that is only a number: a count. Where a list puts its own total beside the title, the count is left out (said once). */
const COUNT = /^[\d.,\s]+[kKmM]?$/;

export type SectionDef = {
  id: string;
  title: React.ReactNode;
  content: React.ReactNode;
  /** One plain line under the title. */
  hint?: React.ReactNode;
  /** Expand: this section takes the whole column (the others fold away) and back. */
  expandable?: boolean;
  /** Fold to its header and open again. */
  collapsible?: boolean;
  /** Close: the section waits in the reopen strip at the foot. */
  closable?: boolean;
  /** Start folded. */
  defaultCollapsed?: boolean;
  actions?: React.ReactNode;
  /** The layouts its content can take (tile, grid, list): one icon in the header, the choices shown under it on hover. */
  layouts?: { id: string; label: string; icon: React.ReactNode }[];
  layout?: string;
  onLayout?: (id: string) => void;
  hidden?: boolean;
  label?: string;
  /** A glyph before the title (info, chat, stats, zones…), so a reader finds a section by its look. */
  icon?: React.ReactNode;
};

export type SectionsProps = {
  sections: SectionDef[];
  className?: string;
  /** Up and down arrows on the right of every header move the section, so the reader sets the order. */
  reorderable?: boolean;
  /** Remember the order, the folded and the closed sections on this device under this key. */
  storageKey?: string;
  /** Header size: `sm` inside sheets and cards, `lg` for the sections of a page. */
  size?: 'sm' | 'lg';
  /** `card` (default) frames every section; `plain` leaves the page background. */
  /** card: a surface; plain: no surface, a rule under the head; band: no surface, a band of light that hugs its content;
   *  bare: nothing of its own at all, the section straight on the page (a page's right-hand column). */
  variant?: 'card' | 'plain' | 'band' | 'bare';
  expandLabel?: string; collapseLabel?: string; foldLabel?: string; closeLabel?: string; upLabel?: string; downLabel?: string; resetLabel?: string;
};

/** True inside a section that is expanded: its content can take the whole stage (Fit) instead of its usual size. */
const Expanded = createContext(false);
export const useSectionExpanded = () => useContext(Expanded);

type Saved = { order?: string[]; closed?: Record<string, boolean>; folded?: Record<string, boolean> };
const load = (key?: string): Saved => { if (!key || typeof localStorage === 'undefined') return {}; try { return JSON.parse(localStorage.getItem('pui:sections:' + key) ?? '{}') as Saved; } catch { return {}; } };
const save = (key: string | undefined, v: Saved) => { if (!key || typeof localStorage === 'undefined') return; try { localStorage.setItem('pui:sections:' + key, JSON.stringify(v)); } catch { /* storage off */ } };

/**
 * Sections, the vertical twin of Columns: rows that each expand to the whole column, fold to their header, close into
 * a reopen strip and (with `reorderable`) move up and down, with every control on the right of the header. With
 * `storageKey` the reader's layout is kept; a reset in the strip puts it back. Together with Columns every area of a
 * sheet or a page opens, folds, closes and moves the same way.
 */
export const Sections = ({ sections, className, reorderable = false, storageKey, size = 'sm', variant = 'card', expandLabel = 'Expand', collapseLabel = 'Restore', foldLabel = 'Fold', closeLabel = 'Close', upLabel = 'Move up', downLabel = 'Move down', resetLabel = 'Reset layout' }: SectionsProps) => {
  const [saved] = useState(() => load(storageKey));
  const [closed, setClosed] = useState<Record<string, boolean>>(saved.closed ?? {});
  const [folded, setFolded] = useState<Record<string, boolean>>(() => saved.folded ?? Object.fromEntries(sections.filter((x) => x.defaultCollapsed).map((x) => [x.id, true])));
  const [order, setOrder] = useState<string[]>(saved.order ?? []);
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => { save(storageKey, { order, closed, folded }); }, [storageKey, order, closed, folded]);
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length + sections.findIndex((x) => x.id === id) : i; };
  const live = sections.filter((x) => !x.hidden).sort((a, b) => rank(a.id) - rank(b.id));
  // A section that cannot close is never shut, even by a close saved before it could not.
  const isShut = (x: SectionDef) => !!closed[x.id] && x.closable !== false;
  const shut = live.filter(isShut);
  const open = live.filter((x) => !isShut(x));
  const shown = open.filter((x) => !expanded || x.id === expanded);
  const name = (x: SectionDef) => x.label ?? (typeof x.title === 'string' ? x.title : x.id);
  const move = (id: string, by: number) => {
    const ids = live.map((x) => x.id); const visible = open.map((x) => x.id); const at = visible.indexOf(id); const other = visible[at + by]; if (!other) return;
    const a = ids.indexOf(id), b = ids.indexOf(other); [ids[a], ids[b]] = [ids[b], ids[a]]; setOrder(ids);
  };
  const changed = order.length > 0 || Object.keys(closed).some((k) => closed[k]);
  const reset = () => { setOrder([]); setClosed({}); setFolded(Object.fromEntries(sections.filter((x) => x.defaultCollapsed).map((x) => [x.id, true]))); setExpanded(null); };
  const icon = size === 'lg' ? 17 : 15;
  return (
    <Box className={cn('pui-sections', styles.stack, styles[variant], styles[size], className)} data-expanded={expanded ?? undefined}>
      {shown.map((x) => {
        const isExp = expanded === x.id; const isFold = !!folded[x.id] && !isExp; const at = open.indexOf(x);
        return (
          <WithHeadTools key={x.id}>{(slot) => (
          <Box as="section" className={cn(styles.section, { card: 'phi-layers', plain: 'phi-region', band: 'phi-region', bare: undefined }[variant], isExp && styles.exp, isFold && styles.folded)} aria-label={name(x)} data-section={x.id}>
            <Box className={styles.head}>
              <Box className={styles.title}>
                <SectionTitle title={x.title} size={size} icon={x.icon} />
                {x.hint && !isFold && <Text size="sm" intent="muted" data-count={typeof x.hint === 'string' && COUNT.test(x.hint) ? '' : undefined}>{x.hint}</Text>}
              </Box>
              {/* The tools of what this section heads (HeadTools puts them here): a list's total and layout right after
                  the title, its search and tabs in the room between, its filter and sort at the far end. */}
              {slot.start}{slot.center}
              {x.actions && <Box as="span" className={styles.actions}>{x.actions}</Box>}
              {slot.end}
              {x.layouts?.length ? (() => { const on = x.layouts.find((l) => l.id === x.layout) ?? x.layouts[0]; return (
                <Box as="span" className={styles.layout}>
                  <Button variant="icon" aria-label={on.label} title={on.label} aria-haspopup="true">{on.icon}</Button>
                  <Box as="span" className={styles.layoutMenu} role="menu">{x.layouts.map((l) => (
                    <Button key={l.id} variant="glass" role="menuitemradio" aria-checked={l.id === on.id} aria-pressed={l.id === on.id} onClick={() => x.onLayout?.(l.id)}>{l.icon}<span>{l.label}</span></Button>))}
                  </Box>
                </Box>); })() : null}
              <Box as="span" className={styles.tools}>
              {reorderable && !expanded && <>
                {/* Only the moves that can be made show: none up for the first section, none down for the last. */}
                {at > 0 && <Button variant="icon" onClick={() => move(x.id, -1)} aria-label={upLabel}><ArrowUp size={icon} /></Button>}
                {at < open.length - 1 && <Button variant="icon" onClick={() => move(x.id, 1)} aria-label={downLabel}><ArrowDown size={icon} /></Button>}
              </>}
              {x.collapsible && !isExp && (
                <Button variant="icon" onClick={() => setFolded({ ...folded, [x.id]: !isFold })} aria-label={isFold ? expandLabel : foldLabel} aria-expanded={!isFold}>
                  {isFold ? <ChevronDown size={icon} /> : <ChevronUp size={icon} />}
                </Button>
              )}
              {x.expandable && (
                <Button variant="icon" onClick={() => setExpanded(isExp ? null : x.id)} aria-label={isExp ? collapseLabel : expandLabel} aria-pressed={isExp}>
                  {isExp ? <Minimize2 size={icon} /> : <Maximize2 size={icon} />}
                </Button>
              )}
              {x.closable && (
                <Button variant="icon" onClick={() => { if (isExp) setExpanded(null); setClosed({ ...closed, [x.id]: true }); }} aria-label={closeLabel}><X size={icon} /></Button>
              )}
              </Box>
            </Box>
            {!isFold && <Box className={styles.body}><Expanded.Provider value={isExp}>{x.content}</Expanded.Provider></Box>}
          </Box>)}
          </WithHeadTools>
        );
      })}
      {(shut.length > 0 || (reorderable && changed)) && (
        <Box className={styles.strip} aria-label="Closed sections">
          {shut.map((x) => <Button key={x.id} variant="glass" icon={<PanelBottomOpen size={14} />} onClick={() => setClosed({ ...closed, [x.id]: false })}>{name(x)}</Button>)}
          {reorderable && changed && <Button variant="glass" icon={<RotateCcw size={14} />} onClick={reset}>{resetLabel}</Button>}
        </Box>
      )}
    </Box>
  );
};
