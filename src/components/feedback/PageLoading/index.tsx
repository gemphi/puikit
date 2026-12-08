import React from 'react';
import { Box } from '../../layout/Box';
import { Spinner } from '../Spinner';

/**
 * WAITING LOOKS THE SAME EVERYWHERE.
 *
 * One shape (the house's egg, `feedback/Spinner`), in one place (the middle of
 * whatever is waiting), for both kinds of wait there are: a page that is not
 * made yet, and a page on its way out of the one in front. A bar along the top
 * said "something is happening" without saying where, and only pages built one
 * way ever showed it; the middle of the window is where the eye already is.
 */
const Wait: React.FC<{ over?: boolean }> = ({ over = false }) => (
  <Box
    role="status"
    aria-busy="true"
    style={
      over
        ? {
            position: 'fixed', inset: 0, zIndex: 3000, display: 'grid', placeItems: 'center', pointerEvents: 'none',
            // The page it covers is on its way out, so it is put behind the page's own colour, half there, and a
            // breath of blur. Without it the egg is 32px over whatever picture happens to be under it and is missed,
            // which is the whole of what this is for. The colour is the theme's: none is written here.
            backgroundColor: 'color-mix(in srgb, var(--phi-color-background) 55%, transparent)',
            backdropFilter: 'blur(2px)', WebkitBackdropFilter: 'blur(2px)',
          }
        : { display: 'grid', placeItems: 'center', minHeight: '70vh', width: '100%' }
    }
  >
    <Spinner size="lg" />
  </Box>
);

/** A page still being made: the egg in the middle of the page, never at a corner of it. */
export const Loading: React.FC = () => <Wait />;

// Whether a page is on its way. Nothing but the wait listens, so turning it on draws the wait alone, at once, however
// large the page in front is.
let moving = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { if (moving !== v) { moving = v; subs.forEach((f) => f()); } };
/** A press began a move: the wait shows. */
export const startMoving = () => set(true);
/** The next page is drawn: the wait goes. */
export const stopMoving = () => set(false);

/**
 * Going to another place: the same egg, over the middle of the window from the press until the next page is drawn, so
 * every press answers at once and answers in the one way. It lets presses through, so a move that never finishes
 * leaves nobody shut out of the page they are already on.
 */
export const Moving: React.FC = () => {
  const on = React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => moving);
  return on ? <Wait over /> : null;
};
