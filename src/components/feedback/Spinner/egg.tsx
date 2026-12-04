import React from 'react';
import { cn } from '../../../utils/cn';
import styles from './styles.module.scss';

/**
 * THE LOADING SHAPE OF THE HOUSE: Phiegg's egg, softened.
 *
 * The brand's egg (`brand/marks.tsx`, `EGG`) is drawn on the same 24 grid, the
 * same width and the same height, and its belly is a true half circle of
 * radius 7 - that round belly is what makes an egg an egg, so it is kept here
 * exactly. Only the crown is softened: its handles reach a step wider and
 * start their fall a step higher, so the top reads round where the mark's
 * comes to a shoulder. Waiting is not a logo, and a shoulder that sharp turns
 * into a point at 16px. Nothing else in the house draws a ring: every spinner,
 * every button at work and every page on its way wears this.
 *
 * The run is a dash travelling the egg's own outline, not a turning of the egg
 * itself: an egg on its side reads as a mistake. `pathLength` is set to 100 so
 * the dash is written in hundredths of the outline and stays right whatever
 * the egg is scaled to.
 */
export const EGG_SOFT = 'M12 3C7 3 5 8 5 13A7 7 0 0 0 19 13C19 8 17 3 12 3Z';

export type EggRunProps = {
  /** Side of the square the egg is drawn in, in pixels. */
  size?: number;
  /** Still: the egg alone, nothing running (a shape on a page, not a wait). */
  still?: boolean;
  className?: string;
};

/**
 * The egg, with a light running round its outline while something is on its
 * way. It takes the colour of whatever holds it, as every mark of the house
 * does, and carries no role of its own: the part that shows it says what it
 * means (`Spinner` a status, `Button` a press at work).
 */
export const EggRun = ({ size = 24, still = false, className }: EggRunProps) => (
  <svg
    className={cn(styles.egg, className)}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    aria-hidden
    focusable="false"
  >
    {/* The egg at rest, faint: the track the light runs on, so the shape is
        whole at every moment of the wait and never reads as a broken mark. */}
    <path d={EGG_SOFT} className={styles.eggTrack} pathLength={100} />
    {!still && <path d={EGG_SOFT} className={styles.eggRun} pathLength={100} />}
  </svg>
);
