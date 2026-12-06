import React from 'react';
import ReactDOM from 'react-dom/client';
import '@pui/tokens/phi-fonts.css';
import '@pui/tokens/world-fonts.css';
import '@pui/styles/core.scss';
import { PuiProvider } from '@pui/providers';
import { PhiSvg } from '@pui/components';
import { appMeta } from './data';
import { PhiApp } from './PhiApp';
import { AccountLinks } from './AccountDialog';
import { SignInHost } from './signin';
import { applySavedFont } from './fonts';
// The themes (theme.json) join the kit's palettes before the first paint, so a saved theme is there when it is read.
import './appearance';
import { DEFAULT_GRADIENT, DEFAULT_LOOK, LOOKS, migrateLook } from './looks';
import { forgetLooks } from './plain';

/** Boot a Phi app: the one look every app opens in (looks.json `default`, Muse), in the system's light or dark, and
 *  the look's own face unless the app names a font (an id from fonts.ts). No app names a look or a mode of its own;
 *  people switch look and mode in Settings / Appearance and the font in the header menu.
 *  PhiSvg dresses the page in the kit's SVG grounds in the looks that wear them.
 *  AccountLinks finishes emailed account links (?phi_verify / ?phi_reset) in whichever app they land on. */
export const mountWith = (node: React.ReactNode, lookId?: string, mode: 'light' | 'dark' | 'system' = 'system', fontId?: string, heading?: string, logo?: string) => {
  migrateLook();
  // A locked app (plain.ts) starts from its own look, whatever was kept.
  forgetLooks();
  applySavedFont(fontId, heading, logo);
  const look = LOOKS.find((l) => l.id === lookId);
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <PuiProvider defaultTheme={mode} defaultThemeStyle={(look ?? DEFAULT_LOOK).style} defaultBrand={(look ?? DEFAULT_LOOK).brand} defaultPalette={(look ?? DEFAULT_LOOK).palette} defaultGradientLevel={look?.gradient ?? DEFAULT_GRADIENT}>{node}<AccountLinks /><SignInHost /><PhiSvg /></PuiProvider>
    </React.StrictMode>
  );
};

/** Data-driven app (nav + views + blocks from public/data/<key>.json). */
export const mountPhiApp = (appKey: string) => {
  const app = appMeta(appKey);
  mountWith(<PhiApp appKey={appKey} />, app?.look, app?.mode, app?.font, app?.heading, app?.logo);
};
