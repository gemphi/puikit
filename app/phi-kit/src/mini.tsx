import React from 'react';
import { Box } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { useThemeChoice } from './appearance';
import { appMeta, assetUrl } from './data';
import { AppGlyph, iconOf } from './icons';
import type { Mini as MiniSpec, MiniRow } from './prefs';
import css from './mini.module.scss';
import { HUE, hueGround, mix } from '@pui/phisvg';

/** The house marks this part draws (icons.tsx). */
const Search = iconOf('search');

const span = (className: string, children?: React.ReactNode, style?: React.CSSProperties, key?: React.Key) => <Box as="span" key={key} className={className} style={style}>{children}</Box>;

/** Whether a ground's colours are dark on the whole (their mean luminance under a half), so the words on it are drawn
 *  light whatever the mode; undefined when one is not a hex colour, and the mode decides. */
const darkGround = (colors: string[]) => {
  const lum = colors.map((c) => {
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim())?.[1];
    if (!hex) return NaN;
    const full = hex.length === 3 ? hex.replace(/./g, (x) => x + x) : hex;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  });
  return lum.some(Number.isNaN) ? undefined : lum.reduce((a, x) => a + x, 0) / lum.length < 0.5;
};

/** A face: its cell of the portrait sheet (`sheet`, `cols` a side, the sheet square), else a round of the ink. */
const pic = (mini: MiniSpec, face: number | undefined, className: string, key?: React.Key) => {
  const cols = mini.cols ?? 8;
  const at = (n: number) => `${(n / (cols - 1)) * 100}%`;
  const style = mini.sheet && face != null ? { backgroundImage: `url(${assetUrl(mini.sheet)})`, backgroundSize: `${cols * 100}% ${cols * 100}%`, backgroundPosition: `${at(face % cols)} ${at(Math.floor(face / cols))}` } : undefined;
  return span(className, null, style, key);
};

/** A row of a list with its words: the face, the name (and its time), the line under it; on a ground of its own. */
const said = (mini: MiniSpec, r: MiniRow, i: number) => (
  <Box as="span" key={i} className={css.said}>
    {r.face != null || mini.sheet ? pic(mini, r.face, css.pic) : null}
    <Box as="span" className={css.say}>
      <Box as="span" className={css.who}>{r.name}{r.at ? <Box as="span" className={css.at}>{r.at}</Box> : null}</Box>
      {r.text ? span(css.text, r.text) : null}
    </Box>
  </Box>
);

/** A screen with its real words (`rows` given): a room's talk, people, a form, a voice room, a profile. */
const filled = (mini: MiniSpec, rows: MiniRow[]) => {
  const field = mini.field ? span(css.fieldText, mini.field) : null;
  // Each part of the feed is a group on a ground of its own, running against the panel that holds it.
  switch (mini.feed) {
    case 'chat': return <>{rows.map((r, i) => said(mini, r, i))}{field}</>;
    case 'voice': return <>{field}<Box as="span" className={css.crowd}>{rows.map((r, i) => <Box as="span" key={i} className={css.member}>{pic(mini, r.face, css.picBig)}{span(css.who, r.name)}</Box>)}</Box></>;
    case 'profile': {
      const [who, ...rest] = rows;
      return (
        <Box as="span" className={css.profile}>
          {mini.banner ? span(css.banner, null, { backgroundImage: `url(${assetUrl(mini.banner)})` }) : null}
          {pic(mini, who?.face, css.portraitPic)}
          {span(css.name, who?.name)}{who?.text ? span(css.text, who.text) : null}
          {rest.map((r, i) => span(css.about, r.text ?? r.name, undefined, i))}
          {mini.tags?.length ? <Box as="span" className={css.tags}>{mini.tags.map((t) => span(css.tag, t, undefined, t))}</Box> : null}
          {mini.actions?.length ? <Box as="span" className={css.actions}>{mini.actions.map((t) => span(css.action, t, undefined, t))}</Box> : null}
        </Box>);
    }
    default: return <>{field}{rows.map((r, i) => said(mini, r, i))}</>;
  }
};

/**
 * A screen of an app (`app` names it in the registry), drawn whole and small: its header (the app's mark and name, the
 * search with its icon, the person's face), the rail of icons, the second column (its `group` and `side` entries) and
 * the main part (its `title` over the feed). Every part is a group on its own gradient ground, running against the
 * drawing's, and what is in it against it in turn; a narrow window lets the second column, then the rail, give way.
 */
const appFrame = (mini: MiniSpec, rows: MiniRow[]) => {
  const app = mini.app ? appMeta(mini.app) : undefined;
  return (
    <Box as="span" className={css.app}>
      <Box as="span" className={css.head}>
        {app ? <Box as="span" className={css.mark}><AppGlyph paths={app.icon} size={14} />{span(css.appName, app.name)}</Box> : null}
        <Box as="span" className={css.search}><Search size={10} />{span(css.searchWord, mini.search ?? 'Search')}</Box>
        {pic(mini, mini.me, css.me)}
      </Box>
      <Box as="span" className={css.frame}>
        {/* The rail in its three places, as the shell's: the first at the top, the one menu in the middle, the person at the foot. */}
        <Box as="span" className={css.rail}>
          {span(css.railPlace, [0, 1].map((i) => span(i ? css.railIcon : css.railIcon + ' ' + css.railOn, null, undefined, i)))}
          {span(css.railPlace, span(css.railIcon))}
          {span(css.railPlace, <>{span(css.railIcon)}{pic(mini, mini.me, css.railMe)}</>)}
        </Box>
        {mini.side?.length ? (
          <Box as="span" className={css.second}>
            {mini.group ? span(css.groupHead, mini.group) : null}
            {mini.side.map((t, i) => span(i ? css.tabText : css.tabText + ' ' + css.tabOn, t, undefined, i))}
          </Box>) : null}
        <Box as="span" className={css.main}>
          {mini.title ? span(css.barText, mini.title) : null}
          {span(css.feed, filled(mini, rows))}
        </Box>
      </Box>
    </Box>
  );
};

/** The plain drawing, no words: a choice's picture (Settings), its parts the theme's ink. */
const plain = (mini: MiniSpec) => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => span(css.line, null, undefined, i));
  const cards = (n: number) => span(css.cards, Array.from({ length: n }, (_, i) => span(css.card, null, undefined, i)));
  const rows = (n: number, two: boolean) => Array.from({ length: n }, (_, i) => (
    <Box as="span" key={i} className={css.row}>{span(css.dot)}{span(css.words, <>{span(css.stroke)}{two ? span(css.strokeSoft) : null}</>)}</Box>));
  switch (mini.feed) {
    case 'headings': return lines(5);
    case 'partial': return <>{span(css.hero)}{cards(3)}</>;
    case 'chat': return <>{rows(4, true)}{span(css.field)}</>;
    case 'people': return <>{span(css.field)}{rows(6, false)}</>;
    case 'voice': return span(css.faces, Array.from({ length: 6 }, (_, i) => span(css.face, null, undefined, i)));
    case 'profile': return <>{span(css.portrait)}{lines(2)}{span(css.pills, [0, 1, 2].map((i) => span(css.tab, null, undefined, i)))}</>;
    case 'form': return <>{span(css.field)}{rows(4, true)}</>;
    default: return <>{cards(3)}{cards(3)}</>;
  }
};

/**
 * A small window drawn as a choice lays it (its tabs on top or at the side, its feed), or an app's screen with its
 * real words where the data gives them (`title`, `side`, `field`, `rows`, faces from `sheet`, `tags`). In its own
 * colours where the choice has them (a look, a mode), else in the theme that is on, drawn exactly as that theme's
 * card is (its one colour side to side), so it changes the moment the theme does.
 */
export const Mini: React.FC<{ mini?: MiniSpec }> = ({ mini = {} }) => {
  const [pick] = useThemeChoice();
  const { isDark } = usePuiTheme();
  const swatch = mini.swatch ?? pick?.swatch;
  // The swatch's one colour (its second) whole at the left and gone by the right over itself let half into the
  // swatch's ground (its first, the deep end), white light over it: phisvg's one-hue ground, as the window wears it; never a sweep of colours.
  const hue = swatch?.[1] ?? swatch?.[0];
  const ground = swatch && hue && (mini.split ? `linear-gradient(90deg, ${swatch[0]} 50%, ${swatch[1]} 50%)`
    : hueGround(hue, mix(hue, swatch[0], 0.5), { light: darkGround(swatch) ? HUE.light.dark : HUE.light.light }));
  // On the theme's swatch (which keeps its colours in either mode) the ground decides, not the mode: a dark ground
  // (Phiogy's navy-to-blue) takes light inks for its parts and light words, so its shapes show; a dark shade on it
  // made them vanish. A choice's own colours, or a ground that cannot be read, follow the mode.
  const lightWords = mini.swatch ? undefined : swatch && darkGround(swatch);
  const tone = (lightWords ?? (mini.swatch ? mini.dark || mini.split : isDark)) ? css.dark : css.light;
  const words = lightWords == null ? '' : lightWords ? css.wordsLight : css.wordsDark;
  const rich = !!mini.rows?.length;
  return (
    <Box as="span" className={[css.mini, mini.tabs === 'side' ? css.side : css.top, tone, words, rich ? css.rich : ''].join(' ')} style={ground ? ({ '--mini-ground': ground, '--mini-hue': hue } as React.CSSProperties) : undefined}>
      {rich ? appFrame(mini, mini.rows!) : <>
        {span(css.bar)}
        <Box as="span" className={css.body}>
          {span(css.tabs, [0, 1, 2, 3].map((i) => span(css.tab, null, undefined, i)))}
          {span(css.feed, plain(mini))}
        </Box></>}
    </Box>
  );
};
