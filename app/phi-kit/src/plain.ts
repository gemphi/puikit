import { appMeta, currentAppKey } from './data';

/**
 * THE LOCK. An app that wears one look and nothing else (registry `lock`: Phiogy, in the plain-blue look) is opened in
 * that look whatever was kept before: a theme, a mode, a surface, corners or a ground a person picked or a thing they
 * wore are forgotten when it starts, the pickers that would change them are not offered (Settings, the header's light
 * switch), and every setter that would change them does nothing. Light or dark follows the system. What the person
 * still chooses is the app's own (You, Layout and Surface: screen-box.tsx).
 */
export const locked = () => !!appMeta(currentAppKey())?.lock;

/** The kept choices a lock forgets: the kit's look keys (preferences.ts) and the ground a worn thing lays. */
const KEPT = /^phi-(theme|style|brand|palette|gradient|radius|layout-ground)(::|$)/;

/** Run once before the first paint: a locked app starts from its own look, never from what was kept. */
export const forgetLooks = () => {
  if (!locked()) return;
  try {
    const store = window.localStorage;
    for (let i = store.length - 1; i >= 0; i--) { const k = store.key(i); if (k && KEPT.test(k)) store.removeItem(k); }
  } catch { /* storage blocked: nothing was kept */ }
};

/** A setter that does nothing in a locked app. */
export const unlessLocked = <A extends unknown[]>(set: (...a: A) => void) => (...a: A) => { if (!locked()) set(...a); };
