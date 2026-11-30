// The address: which site a page is, and where in it. One owner for both, so every site reads and writes its places
// the same way and the address is the data: phipad.com/club/<id> is the club's page, shared or reloaded as it is.
//
// The site: the path's first segment when that names a config app (/phiogy/ on any host, /phisum/ on localhost), else
// the host, an app's `domain` in registry.json (phipad.com) or, on this machine, <key>.localhost. The rest of the path
// is the place: /<view> or /<kind>/<id>, with ?name=value for values a page is handed (a form filled in).
import registry from './registry.json';

type Site = { key: string; config?: boolean; domain?: string };
const SITES = registry as Site[];
const EVENT = 'phi:address';

const host = () => window.location.hostname.replace(/^www\./, '');
const firstSegment = () => window.location.pathname.split('/')[1] ?? '';
const isSite = (key: string) => SITES.some((a) => a.config && a.key === key);
/** The site the host names: its domain, or <key>.localhost. */
export const hostSite = () => SITES.find((a) => a.config && (a.domain === host() || a.key + '.localhost' === host()))?.key;
const segmentSite = () => (isSite(firstSegment()) ? firstSegment() : undefined);

/** The site this page is. */
export const siteKey = () => segmentSite() ?? hostSite() ?? firstSegment();
/** Where the site's places start: / at its own host, /<key>/ when the path names it. */
export const siteBase = () => (segmentSite() || !hostSite() ? '/' + siteKey() + '/' : '/');

/** A place, written any way the kit and app data write one ('#/team', '/team', 'team', 'club/x?y=1', ''), as a path. */
export const pathOf = (to: string) => siteBase() + to.replace(/^#?\/?/, '');
/** A link as data writes it: another site's or a file's address stays as it is, a place of this site becomes its path. */
export const hrefOf = (to: string) => (/^([a-z][\w+.-]*:|\/\/|\/)/i.test(to) ? to : pathOf(to));

/** An old hash address (#/team, from a link made before places were paths) becomes the path it meant. */
const adoptHash = () => {
  const h = window.location.hash;
  if (h.startsWith('#/')) window.history.replaceState(window.history.state, '', pathOf(h.slice(2)));
};

/** Where the page is: the place's first segment (a view or a kind) and the rest (a record's id). */
export const readAddress = () => {
  adoptHash();
  const m = window.location.pathname.slice(siteBase().length).match(/^([\w.-]+)(?:\/(.+?))?\/?$/);
  return { seg0: m?.[1] ?? '', seg1: m?.[2] ? decodeURIComponent(m[2]) : '' };
};
/** The values the address hands the page (?look=..., ?roundId=...). */
export const queryOf = (): Record<string, string> => Object.fromEntries(new URLSearchParams(window.location.search));

const told = () => window.dispatchEvent(new Event(EVENT));
/** Go to a place of this site; the browser's back and forward walk the same places. */
export const go = (to: string) => {
  const p = pathOf(to);
  if (p !== window.location.pathname + window.location.search) window.history.pushState(null, '', p);
  told();
};
/** Change the address's values without a new step in the history (a look picked on a runway). */
export const setQuery = (values: Record<string, string | null>) => {
  const q = new URLSearchParams(window.location.search);
  Object.entries(values).forEach(([k, v]) => (v == null ? q.delete(k) : q.set(k, v)));
  const s = q.toString();
  window.history.replaceState(window.history.state, '', window.location.pathname + (s ? '?' + s : ''));
  told();
};
/** Hear every change of place: a link followed, go(), back and forward. Returns the way to stop. */
export const onAddress = (f: () => void) => {
  window.addEventListener('popstate', f); window.addEventListener(EVENT, f);
  return () => { window.removeEventListener('popstate', f); window.removeEventListener(EVENT, f); };
};

/** A plain click on a link to a place of this site moves within the page instead of loading it again. Links to other
 *  sites, files, new tabs and modified clicks are the browser's. Installed once. */
let following = false;
export const followLinks = () => {
  if (following) return; following = true;
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a');
    if (!a || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href, window.location.href);
    const base = siteBase();
    if (url.origin !== window.location.origin || !url.pathname.startsWith(base)) return;
    const first = url.pathname.slice(1).split('/')[0];
    if (base === '/' && isSite(first)) return;
    if (/\.\w+$/.test(url.pathname)) return;
    e.preventDefault();
    go(url.pathname.slice(base.length) + url.search);
  });
};
