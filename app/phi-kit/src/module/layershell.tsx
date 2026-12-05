import { Accordion, AccordionItem, Box, Label, LayerCard, Pressable, Select, ShellPin, Stack, TabList, Text, Title, type LayerCardLook, type LayerCardShape } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import React from 'react';
import { createPortal } from 'react-dom';
import { go, queryOf } from '../address';
import { THEMES } from '../appearance';
import { Ways } from '../blocks/Site';
import type { Block } from '../data';
import { NavIcon } from '../icons';
import { colourOf, first, GLASS, Held, Logo, turn, type Turn } from './layercard';
import s from './layershell.module.scss';

type Entry = { id: string; label: string; icon: string; place?: 'top' | 'center' | 'bottom'; view?: string };
type Cell = { title?: string; text?: string; icon?: string };
type Var = React.CSSProperties & Record<`--${string}`, string | number | undefined>;

/**
 * `{ "kind": "layershell", "label", "room", "brand": {lead, rest, name, open, shut}, "nav": [{id, label, icon, place,
 *  view}], "heading", "subtitle", "actions", "theme": [ids], "glass": {label}, "wear", "look", "contrast", "shape",
 *  "layers", "per", "row", "tab", "part", "cell": [{title, text, icon}], "depth" }`: the kit's card of layers of light as a layout.
 *
 * The page is the card: its thin section is the nav, a third at most and drawn in to its icons until it is opened;
 * its wide section is the content. The nav stands in three places, as the house's rail does: `top` (the brand, then
 * its entries), `center`, `bottom`. The brand is a logo (small letters, standing in depth): its `lead` letter alone while the nav is
 * drawn in (a press opens it), `lead` + `rest` with the kit's pin when it is open, and again at the content's head. The content is the words and ways in, then `cell`, a
 * grid of the same card, each again a thin and a wide section, turned toward its neighbours so corners of one size face: `per` in a row (a choice, or one number), lying while
 * there is room and standing from three in a row; `row` says whether each row of them stands as cards or is an
 * accordion, named by its cards, that opens to them. With no room for both its sections, the layout shows one under
 * the two tabs `tab` names, and a card one under the two `part` names. `layers` is how deep the layout is (a choice, shown when the
 * pointer is over it). It wears `wear`: a theme, or glass; `theme` and `glass` are what it may be changed to.
 * The address may say how it opens (`?wear=`, `?open=1`, `?row=`, `?layers=`, `?per=`, `?show=thin`), so a state of
 * it can be linked to and pictured.
 * `room: "window"` lays it over the whole window, with nothing at its sides; left out, it fills its block.
 */
export const LayerShell: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  const themes = ((b.theme ?? []) as string[]).map((id) => THEMES.find((t) => t.id === id)).filter((t): t is (typeof THEMES)[number] => !!t);
  const glass = b.glass as { label?: string } | undefined;
  const brand = (b.brand ?? {}) as { lead?: string; rest?: string; name?: string; open?: string; shut?: string };
  const count = turn(b.layers); const per = turn(b.per); const row = turn(b.row);
  const [rows, setRows] = React.useState(queryOf().row ?? first(row) ?? 'card');
  // In accordions the first row is open; a press on a row's name opens and shuts it.
  const [shut, setShut] = React.useState<Record<number, boolean>>({});
  const said = React.useMemo(() => queryOf(), []);
  const [on, setOn] = React.useState<string>(said.wear ?? b.wear ?? (glass ? GLASS : themes[0]?.id ?? ''));
  const [open, setOpen] = React.useState(said.open === '1');
  const [many, setMany] = React.useState(said.layers ?? first(count) ?? '');
  const [each, setEach] = React.useState(said.per ?? first(per) ?? '2');
  const dress = { look: b.look as LayerCardLook | undefined, contrast: b.contrast as number | undefined, glass: on === GLASS, color: colourOf(on, isDark), ground: 'gradient' as const };
  const pick = (t: Turn, at: string, set: (id: string) => void, cls?: string) => (t.option?.length
    ? <Box className={cls}><TabList size="sm" variant="pills" place="start" aria-label={t.label} items={t.option} activeId={at} onChange={set} /></Box> : null);
  const wears: Turn = { label: b.label, option: [...(glass ? [{ id: GLASS, label: glass.label ?? '' }] : []), ...themes.map((t) => ({ id: t.id, label: t.label }))] };
  const entry = (n: Entry) => (
    <Pressable key={n.id} row gap={2} hover className={s.entry} onClick={() => { if (n.view) go(n.view); }} aria-label={n.label} title={n.label}>
      <NavIcon name={n.icon} size={20} />{open ? <Text as="span" size="inherit" intent="inherit" truncate>{n.label}</Text> : null}
    </Pressable>);
  const placed = (p: Entry['place']) => ((b.nav ?? []) as Entry[]).filter((n) => (n.place ?? 'top') === p).map(entry);
  const nav = (
    <Box as="nav" className={s.nav} data-open={open ? '' : undefined} aria-label={brand.name}>
      <Stack direction="column" gap={1} className={s.start}>
        <Stack direction="row" gap={1} align="center" justify="between" className={s.brandRow}>
          <Pressable className={s.brand} onClick={() => setOpen(true)} aria-label={open ? brand.name : brand.open} aria-expanded={open}>
            <Logo>{open ? (brand.lead ?? '') + (brand.rest ?? '') : brand.lead}</Logo>
          </Pressable>
          {open ? <Pressable hover className={s.pin} onClick={() => setOpen(false)} aria-label={brand.shut} title={brand.shut}><ShellPin open /></Pressable> : null}
        </Stack>
        {placed('top')}
      </Stack>
      <Stack direction="column" gap={1} className={s.middle}>{placed('center')}</Stack>
      <Stack direction="column" gap={1} className={s.end}>{placed('bottom')}</Stack>
    </Box>);
  const cells = ((b.cell ?? []) as Cell[]).map((c, i) => ({ ...c, at: i }));
  // A card turns its shape toward its neighbours: every other one across a row, every other row up and down, so
  // corners of one size always face each other and none looks cut.
  const turned = (at: number) => { const n = Number(each) || 1; const x = at % n % 2 === 1; const y = Math.floor(at / n) % 2 === 1; return x && y ? 'xy' : x ? 'x' : y ? 'y' : undefined; };
  const cellOf = (c: Cell & { at: number }) => (
    <LayerCard key={c.at} still layers={b.depth ?? 16} tiers={2} way={Number(each) > 2 ? 'vertical' : 'horizontal'} shape={(b.cellShape ?? b.shape ?? 'p') as LayerCardShape} flip={turned(c.at)} {...dress} aria-label={c.title}
      tabs={b.part} thin={c.icon ? <NavIcon name={c.icon} size={22} /> : null} wide={<Held w={c} />} />);
  // The cards in their rows, so many to a row.
  const lines = cells.reduce<(Cell & { at: number })[][]>((all, c, i) => { (all[Math.floor(i / (Number(each) || 1))] ??= []).push(c); return all; }, []);
  const content = (
    <Stack direction="column" gap={5} className={s.content}>
      <Stack direction="row" gap={4} justify="between" align="start" wrap>
        <Stack direction="column" gap={3} className={s.words}>
          <Title level={1} className={s.ink} aria-label={b.heading}><Logo className={s.head}>{(brand.lead ?? '') + (brand.rest ?? '')}</Logo></Title>
          {b.subtitle ? <Text size="xl" intent="inherit">{b.subtitle}</Text> : null}
          <Ways items={b.actions} />
        </Stack>
        <Stack direction="row" gap={2} align="center" wrap className={s.tools}>
          {pick(count, many, setMany, s.onHover)}
          {pick(row, rows, setRows)}
          {wears.option && wears.option.length > 1 ? pick(wears, on, setOn) : null}
          {per.option?.length ? (
            <Stack direction="row" gap={2} align="center">
              <Text as="span" size="sm" intent="inherit">{per.label}</Text>
              <Select size="sm" aria-label={per.label} value={each} options={per.option.map((o) => ({ value: o.id, label: o.label }))} onChange={(e) => setEach(e.target.value)} />
            </Stack>) : null}
        </Stack>
      </Stack>
      {rows === 'accordion' ? (
        <Accordion>
          {lines.map((line, r) => (
            <AccordionItem key={r} open={!(shut[r] ?? r > 0)} onToggle={() => setShut((o) => ({ ...o, [r]: !(o[r] ?? r > 0) }))}
              title={<Label icon={line[0].icon ? <NavIcon name={line[0].icon} size={18} /> : undefined}>{line.map((c) => c.title).join(b.join ?? ', ')}</Label>}>
              <Box className={s.grid} style={{ '--per': each } as Var}>{line.map(cellOf)}</Box>
            </AccordionItem>
          ))}
        </Accordion>
      ) : <Box className={s.grid} style={{ '--per': each } as Var}>{cells.map(cellOf)}</Box>}
    </Stack>);
  const room = (
    <Box className={s.room} data-window={b.room === 'window' ? '' : undefined} data-glass={dress.glass ? '' : undefined} style={{ '--room-colour': dress.color } as Var}>
      <LayerCard fit="room" narrow={!open} shape={(b.shape ?? 'p') as LayerCardShape} layers={Number(many) || undefined} {...dress} className={s.shell} aria-label={b.label} tabs={b.tab} show={said.show === 'thin' ? 'thin' : 'wide'} thin={nav} wide={content} />
    </Box>);
  return b.room === 'window' && typeof document !== 'undefined' ? createPortal(room, document.body) : room;
};
