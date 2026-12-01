import React from 'react';
import { Box } from '../../layout/Box';
import { ProgressBar } from '../ProgressBar';
import { Spinner } from '../Spinner';

/** A page still loading: the kit's spinner in the middle of the page, never at a corner of it. */
export const Loading: React.FC = () => (
  <Box role="status" style={{ display: 'grid', placeItems: 'center', minHeight: '70vh', width: '100%' }}><Spinner /></Box>
);

// Whether a page is on its way. Nothing but the bar listens, so turning it on draws the bar alone, at once, however
// large the page in front is.
let moving = false;
const subs = new Set<() => void>();
const set = (v: boolean) => { if (moving !== v) { moving = v; subs.forEach((f) => f()); } };
/** A press began a move: the bar runs. */
export const startMoving = () => set(true);
/** The next page is drawn: the bar stops. */
export const stopMoving = () => set(false);

/** Going to another page: the kit's bar, running, along the very top of the window from the press until the page is
 *  drawn, so every press answers at once. */
export const Moving: React.FC = () => {
  const on = React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => moving);
  return on ? <Box role="progressbar" aria-busy="true" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 3000, pointerEvents: 'none' }}><ProgressBar bare /></Box> : null;
};
