import React from 'react';
import { Box, Button, Stack } from '@pui/components';
import { appMeta, appUrl, assetUrl, currentAppKey, type Block } from '../data';
import { AppGlyph } from '../icons';
import s from '../kit.module.scss';
import { hrefOf, pathOf } from '../address';
import { openSignIn } from '../signin';

/** The parts of a product page (a bare app, the way Discord's home is laid): its top bar, a band of words that runs
 *  across, and its footer of link columns. All by data; the styles are kit.module.scss's, every colour the theme's. */

/** A link in a site's data: another app (`app`), a page of this one (`view`) or an address (`href`); `off` shows it
 *  but leads nowhere yet (a download not ready). */
/** `signin`: the way into the app itself, for a visitor on its welcome: it opens the one sign-in (signin.tsx). */
export type SiteLink = { label: string; href?: string; app?: string; view?: string; off?: boolean; signin?: boolean };
export const linkOf = (l: SiteLink) => (l.app ? appUrl(l.app) : l.view ? pathOf(l.view) : l.href ? hrefOf(l.href) : pathOf(''));

/** A link as words: followed, or, while it is `off`, its words alone and dimmed. */
const Link: React.FC<{ l: SiteLink }> = ({ l }) => (l.off ? <span className={s.siteLinkOff} aria-disabled="true">{l.label}</span> : l.signin ? <a href={pathOf('')} onClick={(e) => { e.preventDefault(); openSignIn(); }}>{l.label}</a> : <a href={linkOf(l)}>{l.label}</a>);
/** A link as a button: the first way in is the filled one, any after it plainer beside it (never glass: glass is for
 *  windows); while it is `off`, a button that cannot be pressed. */
const Way: React.FC<{ l: SiteLink; first?: boolean }> = ({ l, first = true }) => {
  const variant = first ? 'primary' : 'secondary';
  return l.off ? <Button variant={variant} disabled>{l.label}</Button> : l.signin ? <Button variant={variant} onClick={openSignIn}>{l.label}</Button> : <Button variant={variant} href={linkOf(l)}>{l.label}</Button>;
};
/** The ways in a hero or a bar offers, a row of buttons. */
export const Ways: React.FC<{ items?: SiteLink[]; justify?: 'center' }> = ({ items, justify }) => (items?.length ? (
  <Stack direction="row" gap={2} wrap align="center" justify={justify}>{items.map((l, i) => <Way key={i} l={l} first={i === 0} />)}</Stack>
) : null);

/** The app's own mark and name, as its logo. */
const Brand: React.FC = () => {
  const app = appMeta(currentAppKey());
  return app ? <a className={s.siteBrand} href={pathOf('')}><AppGlyph paths={app.icon} size={26} /><span>{app.name}</span></a> : null;
};

/** `kind: "bar"`: the logo at the start, the links in the middle, one action at the end. */
export const SiteBar: React.FC<{ b: Block }> = ({ b }) => (
  <nav className={s.siteBar}>
    <Brand />
    <div className={s.siteBarLinks}>{(b.items as SiteLink[] | undefined ?? []).map((l, i) => <Link key={i} l={l} />)}</div>
    {b.action ? <Way l={b.action} /> : <span />}
  </nav>
);

/** `kind: "marquee"`: its words run across the page without end, the band in the theme's sweep. */
export const Marquee: React.FC<{ b: Block }> = ({ b }) => {
  const words: string[] = b.items ?? [];
  const run = [...words, ...words, ...words, ...words];
  return (
    <div className={s.marquee} aria-label={words.join(', ')}>
      <div className={s.marqueeRun} aria-hidden>{[...run, ...run].map((w, i) => <span key={i}>{w}</span>)}</div>
    </div>
  );
};

/** `kind: "footer"`: the logo, then columns of links, each with its heading. */
export const SiteFooter: React.FC<{ b: Block }> = ({ b }) => (
  <footer className={s.siteFooter}>
    <div className={s.siteFooterBrand}><Brand />{b.body ? <p>{b.body}</p> : null}</div>
    {(b.columns as { title: string; items: SiteLink[] }[] | undefined ?? []).map((c) => (
      <div key={c.title} className={s.siteFooterCol}><h3>{c.title}</h3>{c.items.map((l, i) => <Link key={i} l={l} />)}</div>
    ))}
  </footer>
);

/** A hero's `variant: "split"`: on the kit's one surface (nothing sits on the bare page), the words at the start, its
 *  `picture` (Content.tsx's HeroPlayer) at the end with `figures` (full standing figures) at its feet either side. */
export const HeroSplit: React.FC<{ b: Block; actions: React.ReactNode; picture: React.ReactNode }> = ({ b, actions, picture }) => (
  <Box as="section" surface="card" className={s.heroSplit}>
    <div className={s.heroSplitWords}>
      {/* `glow`: the heading in lit lines of the theme's colours (kit.module.scss .glow), its copies drawn from data-text. */}
      <h1 className={b.glow ? s.heroSplitTitle + ' ' + s.glow : s.heroSplitTitle} data-text={b.glow ? b.heading : undefined}>{b.heading}</h1>
      {b.body ? <p className={s.siteCardBody}>{b.body}</p> : null}
      {actions}
    </div>
    <div className={s.heroSplitStage}>
      {picture}
      {(b.figures as string[] | undefined ?? []).slice(0, 2).map((f, i) => <img key={f} className={i ? s.heroFigureEnd : s.heroFigureStart} src={assetUrl(f)} alt="" />)}
    </div>
  </Box>
);
