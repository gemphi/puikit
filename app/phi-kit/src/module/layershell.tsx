import { Accordion, AccordionItem, Box, drawGrounds, Label, LayerCard, type LayerCardPart, Pressable, Select, ShellPin, Stack, TabList, Text, Title, type LayerCardLook, type LayerCardShape } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { hsl, paletteColors, paletteOf, type HSL } from '@pui/providers/palette';
import React from 'react';
import { createPortal } from 'react-dom';
import { go, queryOf } from '../address';
import { THEMES } from '../appearance';
import { Ways } from '../blocks/Site';
import type { Block } from '../data';
import { NavIcon } from '../icons';
import { colourOf, first, GLASS, Held, Logo, Mark, turn, type Short, type Turn } from './layercard';
import s from './layershell.module.scss';

type Entry = { id: string; label: string; icon: string; place?: 'top' | 'center' | 'bottom'; view?: string; /** It brings the sheet up (a profile). */ sheet?: boolean };
type Worn = { id: string; label: string; colour?: HSL };
/** A colour too light for white light to show on is `pale`, one nearly black `deep`; the lightness marks are the kit's. */
const toneOf = (c?: HSL): 'pale' | 'deep' | undefined => (!c ? undefined : c[2] >= PALE ? 'pale' : c[2] <= DEEP ? 'deep' : undefined);
const PALE = 66; const DEEP = 20;
// The kit's pin, by the names an address or the data may say: the bar alone, with its square, the square sharp at
// two corners, both parts leaves, the frame cut to a p.
type Pin = React.ComponentProps<typeof ShellPin>['pair'];
const CORNERS = /^\d+(\.\d+)?(,\d+(\.\d+)?){3,6}$/;
/** A pin said in numbers: the right shape's four corners, then the bar's width and the shape's width and height. */
const shaped = (said: string, edge?: string): Pin => { const [a, b, c, d, bar, wide, high] = said.split(',').map(Number); return { corner: [a, b, c, d], bar, wide, high, edge: edge && CORNERS.test(edge) ? edge.split(',').map(Number) : undefined }; };
const PINS: Record<string, Pin> = { bar: false, pair: true, sharp: 'sharp', leaf: 'leaf', soft: 'soft', step: 'step', cross: 'cross', cut: 'cut' };
type Cell = { title?: string; text?: string; icon?: string };
type Var = React.CSSProperties & Record<`--${string}`, string | number | undefined>;

/**
 * `{ "kind": "layershell", "label", "room", "brand": {lead, rest, name, open, shut, short: true | "letter", pair: true | "sharp" | "leaf" | "soft" | "step" | "cross" | "cut" | [four corners]}, "nav": [{id, label, icon, place,
 *  view}], "heading", "subtitle", "actions", "theme": [ids], "glass": {label}, "wear", "look", "contrast", "shape",
 *  "layers", "per", "row", "tab", "part", "cell": [{title, text, icon}], "depth" }`: the kit's card of layers of light as a layout.
 *
 * The page is the card: its thin section is the nav, a third at most and drawn in to its icons until it is opened;
 * its wide section is the content. The nav stands in three places, as the house's rail does: `top` (the brand, then
 * its entries), `center`, `bottom`. The brand is a logo (Phi-Pill, small letters): its mark (the app's icon) while the nav is
 * drawn in (a press opens it), `lead` + `rest` with the kit's pin when it is open, and again at the content's head. The content is the words and ways in, then `cell`, a
 * grid of the same card, each again a thin and a wide section, turned toward its neighbours so corners of one size face: `per` in a row (a choice, or one number), lying while
 * there is room and standing from three in a row; `row` says whether each row of them stands as cards or is an
 * accordion, named by its cards, that opens to them. With no room for both its sections, the layout shows one under
 * the two tabs `tab` names, and a card one under the two `part` names. `layers` is how deep the layout is (a choice, shown when the
 * pointer is over it). It wears `wear`: a theme, or glass; `theme` and `glass` are what it may be changed to (a
 * theme is a row of the kit's by its id, or a colour of this block's own: `{id, label, colour: [h, s, l]}`).
 * A press on a card opens it in a third section, the side: a third column while there is room, a third pane to
 * slide to on a phone, with the way back beside the tabs (`tab` names the three and the way back; `side.close` the
 * way to shut it). A nav entry marked `sheet` brings `profile` (its title, its line and `close`) up from the foot
 * as a sheet, and down again.
 * `bar`: on a phone, the primary nav as a bar at the foot, `[{id, label, icon, view | menu | sheet}]`: an entry goes to
 * a page, brings the menu in from the left and sends it back (`menu`), or brings up from the foot the secondary its
 * `sheet` names, a block field `{title, close, area: [{place, label, of: "cell" | "wear", item}]}` laid in three
 * areas. Over the layout stands a bar with the app's icon at the left and, at the right, what it wears, you and the pin.
 * The address may say how it opens (`?wear=`, `?open=1`, `?row=`, `?layers=`, `?per=`, `?show=thin`), so a state of
 * it can be linked to and pictured.
 * `room: "window"` lays it over the whole window, with nothing at its sides; left out, it fills its block.
 */
export const LayerShell: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  // What it may wear: a theme of the kit by its id, or a colour of the block's own, `{id, label, colour: [h, s, l]}`.
  const themes = ((b.theme ?? []) as (string | Worn)[]).map((t) => (typeof t === 'string' ? THEMES.find((x) => x.id === t) : t)).filter((t): t is Worn => !!t);
  const glass = b.glass as { label?: string } | undefined;
  const brand = (b.brand ?? {}) as { lead?: string; rest?: string; name?: string; open?: string; shut?: string; short?: Short; pair?: Pin };
  const count = turn(b.layers); const per = turn(b.per); const row = turn(b.row);
  const [rows, setRows] = React.useState(queryOf().row ?? first(row) ?? 'card');
  // In accordions the first row is open; a press on a row's name opens and shuts it.
  const [shut, setShut] = React.useState<Record<number, boolean>>({});
  const said = React.useMemo(() => queryOf(), []);
  // The address may try another pin (`?pin=bar|pair|sharp|leaf|soft|step|cross|cut`, or the right shape's four corners, then the bar's width and the shape's width and height, `?pin=3,2.5,2,1.5,4,5.5,11`, and with them the frame's thickness at its top, right, foot and left, `&edge=1,2,1.5,2.5`) and the word's own p (`?letter=1`).
  const pin = said.pin ? (CORNERS.test(said.pin) ? shaped(said.pin, said.edge) : PINS[said.pin]) : brand.pair; const short = said.letter === '1' ? 'letter' : brand.short;
  const [on, setOn] = React.useState<string>(said.wear ?? b.wear ?? (glass ? GLASS : themes[0]?.id ?? ''));
  const [open, setOpen] = React.useState(said.open === '1');
  // The path: which section a phone shows, the card that is open in the side (none: no side), and the sheet.
  const [at, setAt] = React.useState<LayerCardPart>((said.show as LayerCardPart) ?? 'wide');
  const [picked, setPicked] = React.useState<number | null>(said.pick != null ? Number(said.pick) : null);
  // What is up from the foot: nothing, the profile, or a bar entry's secondary (by its name).
  const [up, setUp] = React.useState<string | null>(said.sheet === '1' ? 'profile' : said.sheet ?? null);
  const [many, setMany] = React.useState(said.layers ?? first(count) ?? '');
  const [each, setEach] = React.useState(said.per ?? first(per) ?? '2');
  const wornColour = themes.find((t) => t.id === on)?.colour;
  const dress = { look: b.look as LayerCardLook | undefined, contrast: b.contrast as number | undefined, glass: on === GLASS, color: wornColour ? hsl(wornColour) : colourOf(on, isDark), tone: toneOf(wornColour ?? (paletteOf(on) ? paletteColors(paletteOf(on)!, isDark).accent : undefined)), ground: 'gradient' as const };
  const pick = (t: Turn, at: string, set: (id: string) => void, cls?: string) => (t.option?.length
    ? <Box className={cls}><TabList size="sm" variant="pills" place="start" aria-label={t.label} items={t.option} activeId={at} onChange={set} /></Box> : null);
  const wears: Turn = { label: b.label, option: [...(glass ? [{ id: GLASS, label: glass.label ?? '' }] : []), ...themes.map((t) => ({ id: t.id, label: t.label }))] };
  const entry = (n: Entry) => (
    <Pressable key={n.id} row gap={2} hover className={s.entry} onClick={() => { if (n.sheet) setUp('profile'); else { if (n.view) go(n.view); setAt('wide'); } }} aria-label={n.label} title={n.label}>
      <NavIcon name={n.icon} size={20} />{open ? <Text as="span" size="inherit" intent="inherit" truncate>{n.label}</Text> : null}
    </Pressable>);
  const placed = (p: Entry['place']) => ((b.nav ?? []) as Entry[]).filter((n) => (n.place ?? 'top') === p).map(entry);
  const nav = (
    <Box as="nav" className={s.nav} data-open={open ? '' : undefined} aria-label={brand.name}>
      <Stack direction="column" gap={1} className={s.start}>
        <Stack direction="row" gap={1} align="center" justify="between" className={s.brandRow}>
          <Pressable className={s.brand} onClick={() => setOpen(true)} aria-label={open ? brand.name : brand.open} aria-expanded={open}>
            {open ? <Logo short={short}>{(brand.lead ?? '') + (brand.rest ?? '')}</Logo> : <Mark />}
          </Pressable>
          {open ? <Pressable hover className={s.pin} onClick={() => setOpen(false)} aria-label={brand.shut} title={brand.shut}><ShellPin open pair={pin} /></Pressable> : null}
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
      tabs={b.part} onPress={() => { setPicked(c.at); setAt('side'); }} thin={c.icon ? <NavIcon name={c.icon} size={22} /> : null} wide={<Held w={c} />} />);
  // The cards in their rows, so many to a row.
  const lines = cells.reduce<(Cell & { at: number })[][]>((all, c, i) => { (all[Math.floor(i / (Number(each) || 1))] ??= []).push(c); return all; }, []);
  const content = (
    <Stack direction="column" gap={5} className={s.content}>
      <Stack direction="row" gap={4} justify="between" align="start" wrap>
        <Stack direction="column" gap={3} className={s.words}>
          <Title level={1} className={s.ink} aria-label={b.heading}><Logo className={s.head} short={short}>{(brand.lead ?? '') + (brand.rest ?? '')}</Logo></Title>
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
  // The side: the card that was pressed, larger, and the way to shut it.
  const one = picked != null ? cells[picked] : undefined;
  const sideWords = (b.side ?? {}) as { close?: string };
  const side = one ? (
    <Stack direction="column" gap={4} className={s.content}>
      <Stack direction="row" gap={2} justify="between" align="center">
        <Label icon={one.icon ? <NavIcon name={one.icon} size={18} /> : undefined}>{one.title}</Label>
        <Pressable hover className={s.pin} onClick={() => { setPicked(null); setAt('wide'); }} aria-label={sideWords.close} title={sideWords.close}><NavIcon name="x" size={18} /></Pressable>
      </Stack>
      <LayerCard still way="vertical" layers={b.depth ?? 16} tiers={2} shape={(b.cellShape ?? b.shape ?? 'p') as LayerCardShape} {...dress} aria-label={one.title}
        thin={one.icon ? <NavIcon name={one.icon} size={28} /> : null} wide={<Held w={one} />} />
    </Stack>) : null;
  // The sheet: the person's own place, up from the foot.
  const profile = b.profile as { title?: string; text?: string; close?: string } | undefined;
  const sheetOf = profile ? (<>
    <Stack direction="row" gap={2} justify="between" align="center">
      <Label icon={<NavIcon name="user" size={18} />}>{profile.title}</Label>
      <Pressable hover className={s.pin} onClick={() => setUp(null)} aria-label={profile.close} title={profile.close}><NavIcon name="chevron-down" size={18} /></Pressable>
    </Stack>
    {profile.text ? <Text intent="inherit">{profile.text}</Text> : null}
    <Ways items={b.actions?.slice(0, 1)} />
  </>) : null;
  // The room's ground is drawn as SVG (phisvg), like the card's, from the colour it wears now.
  const walls = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => { if (walls.current) drawGrounds(walls.current, 'room', 'var(--room-colour, transparent)', 'var(--room-far)'); }, [dress.color, dress.glass, isDark]);
  // On a phone: a bar at the foot, the primary nav, as the house's webs have it. An entry goes to a page, brings the
  // menu in from the left (and sends it back), or brings its secondary up from the foot (and sends it back down).
  type Bar = { id: string; label: string; icon: string; view?: string; menu?: boolean; sheet?: string };
  const bar = (b.bar ?? []) as Bar[];
  const menu = () => { setUp(null); setOpen(true); setAt(at === 'thin' ? 'wide' : 'thin'); };
  const nextWear = () => { const all = wears.option ?? []; setOn(all[(all.findIndex((o) => o.id === on) + 1) % all.length]?.id ?? on); };
  const barOn = (e: Bar) => (e.sheet ? up === e.sheet : e.menu ? at === 'thin' && !up : !up && at !== 'thin');
  const barOf = (e: Bar) => (
    <Pressable key={e.id} className={s.barIcon} data-on={barOn(e) ? '' : undefined} aria-label={e.label} title={e.label} aria-pressed={barOn(e)}
      onClick={() => { if (e.menu) menu(); else if (e.sheet) setUp(up === e.sheet ? null : e.sheet); else { if (e.view) go(e.view); setUp(null); setAt('wide'); } }}>
      <NavIcon name={e.icon} size={22} />
    </Pressable>);
  // A secondary: what a bar entry brings up, in three areas (top, centre, foot). An area lists the cards, the themes,
  // or entries of its own.
  type Area = { place?: 'top' | 'center' | 'bottom'; label?: string; of?: 'cell' | 'wear'; item?: Entry[] };
  const second = up && up !== 'profile' ? (b[up] as { title?: string; close?: string; area?: Area[] } | undefined) : undefined;
  const rowOf = (key: string | number, icon: string | undefined, label: string | undefined, act: () => void, lit?: boolean) => (
    <Pressable key={key} row gap={2} hover className={s.entry} data-on={lit ? '' : undefined} onClick={act}>{icon ? <NavIcon name={icon} size={20} /> : null}<Text as="span" size="inherit" intent="inherit" truncate>{label}</Text></Pressable>);
  const areaOf = (a: Area, i: number) => (
    <Stack key={i} direction="column" gap={1} className={s.area} data-place={a.place ?? 'top'}>
      {a.label ? <Text as="span" size="sm" intent="inherit" className={s.areaName}>{a.label}</Text> : null}
      {a.of === 'cell' ? cells.map((c) => rowOf(c.at, c.icon, c.title, () => { setPicked(c.at); setAt('side'); setUp(null); }, picked === c.at)) : null}
      {a.of === 'wear' ? (wears.option ?? []).map((o) => rowOf(o.id, undefined, o.label, () => setOn(o.id), on === o.id)) : null}
      {(a.item ?? []).map((n) => rowOf(n.id, n.icon, n.label, () => { if (n.view) go(n.view); setUp(null); }))}
    </Stack>);
  const secondOf = second ? (<>
    <Stack direction="row" gap={2} justify="between" align="center">
      <Label>{second.title}</Label>
      <Pressable hover className={s.pin} onClick={() => setUp(null)} aria-label={second.close} title={second.close}><NavIcon name="chevron-down" size={18} /></Pressable>
    </Stack>
    <Box className={s.areas}>{(second.area ?? []).map(areaOf)}</Box>
  </>) : null;
  const room = (
    <Box ref={walls} className={s.room} data-window={b.room === 'window' ? '' : undefined} data-glass={dress.glass ? '' : undefined} data-tone={dress.glass ? undefined : dress.tone} data-bar={bar.length ? '' : undefined} style={{ '--room-colour': dress.color } as Var}>
      {bar.length ? (
        <Box className={s.top}>
          <Pressable className={s.barMark} onClick={() => { setUp(null); setAt('wide'); }} aria-label={brand.name}><Mark size={30} /></Pressable>
          <Stack direction="row" gap={2} align="center">
            {wears.option && wears.option.length > 1 ? <Pressable className={s.topIcon} onClick={nextWear} aria-label={wears.label} title={wears.option.find((o) => o.id === on)?.label}><LayerCard still layers={16} tiers={2} scale={0.09} {...dress} /></Pressable> : null}
            {profile ? <Pressable className={s.topIcon} onClick={() => setUp(up === 'profile' ? null : 'profile')} aria-label={profile.title}><NavIcon name="user" size={20} /></Pressable> : null}
            <Pressable className={s.topIcon} onClick={menu} aria-expanded={at === 'thin'} aria-label={at === 'thin' ? brand.shut : brand.open}><ShellPin open={at === 'thin'} pair={pin} /></Pressable>
          </Stack>
        </Box>) : null}
      <LayerCard fit="room" narrow={!open} shape={(b.shape ?? 'p') as LayerCardShape} layers={Number(many) || undefined} {...dress} className={s.shell} aria-label={b.label} tabs={b.tab} show={at} onShow={setAt} thin={nav} wide={content}
        side={one ? side : undefined} sheet={profile || second ? (up && up !== 'profile' ? secondOf : sheetOf) : undefined} sheetOpen={!!up} />
      {bar.length ? <Box as="nav" className={s.bottom} aria-label={b.label}>{bar.map(barOf)}</Box> : null}
    </Box>);
  return b.room === 'window' && typeof document !== 'undefined' ? createPortal(room, document.body) : room;
};
