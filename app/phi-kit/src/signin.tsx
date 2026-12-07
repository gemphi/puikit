/**
 * One sign-in for every app. The sign-in site (sign.json: phiogy.com) keeps it: on it, and on this machine, where
 * every app shares one Phiora and one cookie, Sign in opens the kit's one account window (AccountDialog). Anywhere
 * else Sign in goes to the sign-in site, `<home>/<place>?back=<where the person was>`; once signed in there, the site
 * asks Phiora for a pass for that way back (sign.mjs) and sends the person back with it, and the app trades the pass
 * with its own /api for a session of the same person. Phiora makes a pass only for one of the house's own addresses,
 * and the site goes back only to an app of the registry or this machine: a link naming another place gets nothing. Every app's Sign in, Sign out and "you must sign in" come here (`openSignIn`); the
 * window is held once, by the kit's mount (`SignInHost`).
 */
import React from 'react';
import { AccountDialog } from './AccountDialog';
import { apiSend, refreshAll } from './api';
import { accountsEnabled, currentMe, isVisitor, loadMe, useMe } from './auth';
import { go, hostSite } from './address';
import { appMeta, currentAppKey } from './data';
import registry from './registry.json';
import sign from './sign.json';

let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { open = v; subs.forEach((f) => f()); };
const useOpen = () => React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => open);

/** The sign-in site's address; none when the registry gives it no domain. */
const homeUrl = () => { const d = (registry as { key: string; domain?: string }[]).find((a) => a.key === sign.home)?.domain; return d ? 'https://' + d : undefined; };
/** Whether a way back is one of the house's apps (a registry domain or one under it) or this machine. */
const ours = (back: string) => {
  try {
    const host = new URL(back).hostname;
    const domain = (registry as { domain?: string }[]).map((a) => a.domain).filter((d): d is string => !!d);
    return /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(host) || domain.some((d) => host === d || host.endsWith('.' + d));
  } catch { return false; }
};

/** Whether this app draws its own screens (registry `screens`), the sign-in among them. */
const screened = () => !!appMeta(currentAppKey())?.screens;

/** Whether this page signs in by itself: it is the sign-in site, or this machine, or there is no sign-in site. */
const local = () => !homeUrl() || hostSite() === sign.home || /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(window.location.hostname);

/** Sign in (or see one's account): here where this page signs in by itself, else at the sign-in site and back. */
export const openSignIn = () => {
  // An app with screens of its own (screen.ts) signs a visitor in on them: the sign-in is a place, never a window.
  if (local() && screened() && isVisitor(currentMe())) return go(sign.place);
  if (local()) return set(true);
  window.location.href = homeUrl() + '/' + sign.place + '?' + sign.back + '=' + encodeURIComponent(window.location.href);
};

/** Take one value out of the address, leaving the rest as it was. */
const takeParam = (name: string) => {
  const url = new URL(window.location.href); const v = url.searchParams.get(name);
  if (v != null) { url.searchParams.delete(name); window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash); }
  return v;
};

/** The one account window, and the two ends of a sign-in handed between sites. Held once, by the kit's mount. */
export const SignInHost: React.FC = () => {
  const isOpen = useOpen(); const me = useMe();
  const [back, setBack] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!accountsEnabled) return;
    // Back from the sign-in site with a pass: trade it here for a session on this site.
    const pass = takeParam(sign.pass);
    if (pass) void apiSend('POST', '/auth/sign/take', { token: pass }).then(() => Promise.all([loadMe(), refreshAll()]));
    // Sent here to sign in for another site: the window opens, and once signed in the person goes back.
    const from = new URL(window.location.href).searchParams.get(sign.back);
    // On an app with screens the address is already the sign-in's place: no window over it.
    if (from && local() && ours(from)) { setBack(from); if (!screened()) set(true); }
  }, []);
  React.useEffect(() => {
    if (!back || !me || me.guest) return;
    void apiSend<{ token: string }>('POST', '/auth/sign/pass', { back }).then((r) => {
      if (!r.ok) return;
      const to = new URL(back); to.searchParams.set(sign.pass, r.body.token);
      window.location.href = to.toString();
    });
  }, [back, me]);
  return accountsEnabled ? <AccountDialog isOpen={isOpen} onClose={() => set(false)} /> : null;
};
