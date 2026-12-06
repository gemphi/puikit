import React from 'react';
import { Box, Button } from '@pui/components';
import { Access } from './module/access';
import { useKeptOut } from './standing';
import { siteBase } from './address';
import gate from './gate.json';
import words from './words.json';

/** Whether a press lands on a link to a page anyone may read (gate.json `page`: the terms, the privacy). */
const toOpenPage = (at: Element | null) => {
  const a = at?.closest('a[href]');
  if (!(a instanceof HTMLAnchorElement)) return false;
  const url = new URL(a.href, window.location.href); const base = siteBase();
  return url.origin === window.location.origin && url.pathname.startsWith(base) && gate.page.includes(url.pathname.slice(base.length).split('/')[0]);
};

/**
 * The gate of an app on invitation: while a person is kept out (not signed in, or not let in yet), every press anywhere
 * on the site opens one window over it, which says how they stand and what to do: sign in, wait for an invitation, or
 * type the invitation code mailed to them. Only the window itself, the sign-in's own window and links to the pages
 * anyone may read (gate.json `page`) take presses. Nothing
 * of the site is read past its home page (PhiApp and Phiegg show only that).
 */
export const Gate: React.FC<{ app: string; off?: boolean }> = ({ app, off }) => {
  const kept = useKeptOut(app) && !off;
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (!kept) { setOpen(false); return undefined; }
    const stop = (e: Event) => {
      const at = e.target instanceof Element ? e.target : null;
      if (at?.closest('[data-phi-gate], [role="dialog"]') || toOpenPage(at)) return;
      e.preventDefault(); e.stopPropagation(); setOpen(true);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); else if (e.key === 'Enter') stop(e); };
    const kinds = ['click', 'auxclick', 'submit', 'contextmenu'];
    kinds.forEach((k) => document.addEventListener(k, stop, true)); document.addEventListener('keydown', key, true);
    return () => { kinds.forEach((k) => document.removeEventListener(k, stop, true)); document.removeEventListener('keydown', key, true); };
  }, [kept]);
  if (!kept || !open) return null;
  return (
    <Box data-phi-gate="" role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 9000, display: 'grid', placeItems: 'center', padding: 'var(--phi-space-4)', background: 'color-mix(in srgb, var(--phi-color-background) 62%, transparent)', backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)' }}
      onClick={(e: React.MouseEvent) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <Box style={{ width: 'min(30rem, 100%)', position: 'relative' }}>
        <Access b={{ kind: 'access', words: { ...words.members, ...words.gate } }} />
        <Box style={{ position: 'absolute', top: 'var(--phi-space-3)', right: 'var(--phi-space-3)' }}>
          <Button size="sm" variant="ghost" aria-label={words.gate.close} onClick={() => setOpen(false)}>{words.gate.close}</Button>
        </Box>
      </Box>
    </Box>
  );
};
