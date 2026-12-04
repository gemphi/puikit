import React from 'react';

/**
 * THE MENU'S MARK, DRAWN BY THE HOUSE - not a borrowed set's three bars.
 * The same mark the Rust apps draw from the measures (phikit,
 * `asset/icon.tsv`, `menu`): the pin's rounded square on the 24 grid,
 * stroke 1.75 with round ends, and inside it one of two signs:
 *
 *   `equal`  the pills lying down: the top bar whole, the lower one half
 *            its width and left-aligned - B turned flat.
 *   `pills`  the equal sign stood up - two pills, the right one half the
 *            left's length, top-aligned, as the bowl of Phiogy's own p
 *            stands against its stem.
 *   `blocks` two rounded shapes stacked, filled as the p's own pill is:
 *            a bar on top and a block twice its height under it, the
 *            pair as wide as `pills` stands and the same breath apart.
 *   `thirds` pills with the right one twice the width: the stem and the
 *            full bowl, Phiogy's own p standing in the square.
 *   `cut`    thirds with the bowl's top-right and bottom-left corners cut
 *            sharp: two round, two square, as the pin family cuts them.
 *   `lean`   one shape alone: E's bowl grown to two thirds of the inner
 *            height, its width and its two round corners grown in the
 *            same proportion, leaning 45 degrees in the middle.
 *   `four`   THE HOUSE'S MENU MARK: A's two lying bars, the lower one
 *            left-aligned at two thirds the top's width and half again
 *            its height (3:2 across, 2:3 down), cut sharp at its own
 *            top-left and bottom-right - two round, two square, the pin
 *            family's cut.
 *   `nest`   the letter H of Phiber itself, standing in the square.
 *   `echo`   lean twice, in two colours that stand against each other:
 *            the house's own colour under, and over it the same shape
 *            turned back anticlockwise, in the ink - by nine degrees,
 *            or fifteen (`echo15`), or thirty (`echo30`).
 *
 * One of the two is the house's (`MENU_MARK`); both are here so they can
 * be stood side by side and chosen between.
 */
export type MenuMarkVariant = 'equal' | 'pills' | 'blocks' | 'thirds' | 'cut' | 'lean' | 'four' | 'nest' | 'echo' | 'echo15' | 'echo30';

/** The sign the house draws, everywhere the menu shows. */
export const MENU_MARK: MenuMarkVariant = 'four';

export const MenuMark: React.FC<{ size?: number; variant?: MenuMarkVariant }> = ({ size = 20, variant = MENU_MARK }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    {variant === 'equal' ? (
      <>
        <path d="M8 10h8" />
        <path d="M8 14h4" />
      </>
    ) : variant === 'pills' ? (
      <>
        <path d="M10 7.5v9" />
        <path d="M14 7.5v4.5" />
      </>
    ) : variant === 'blocks' ? (
      <>
        <rect x="9" y="7" width="6" height="2.5" rx="1.25" fill="currentColor" stroke="none" />
        <rect x="9" y="12" width="6" height="5" rx="1.5" fill="currentColor" stroke="none" />
      </>
    ) : variant === 'thirds' ? (
      <>
        <path d="M10 7.5v9" />
        <rect x="13.125" y="6.625" width="3.5" height="5.375" rx="1.75" fill="currentColor" stroke="none" />
      </>
    ) : variant === 'cut' ? (
      <>
        <path d="M10 7.5v9" />
        <path d="M14.875 6.625H16.625V10.25A1.75 1.75 0 0 1 14.875 12H13.125V8.375A1.75 1.75 0 0 1 14.875 6.625Z" fill="currentColor" stroke="none" />
      </>
    ) : variant === 'lean' ? (
      <path d="M12 8.415H14.335V13.25A2.335 2.335 0 0 1 12 15.585H9.665V10.75A2.335 2.335 0 0 1 12 8.415Z" transform="rotate(45 12 12)" fill="currentColor" stroke="none" />
    ) : variant === 'echo' || variant === 'echo15' || variant === 'echo30' ? (
      <>
        <path d="M12 8.415H14.335V13.25A2.335 2.335 0 0 1 12 15.585H9.665V10.75A2.335 2.335 0 0 1 12 8.415Z" transform="rotate(45 12 12)" fill="var(--phi-color-primary, currentColor)" opacity="0.9" stroke="none" />
        <path d="M12 8.415H14.335V13.25A2.335 2.335 0 0 1 12 15.585H9.665V10.75A2.335 2.335 0 0 1 12 8.415Z" transform={`rotate(${variant === 'echo30' ? 15 : variant === 'echo15' ? 30 : 36} 12 12)`} fill="currentColor" stroke="none" />
      </>
    ) : variant === 'four' ? (
      <>
        <path d="M8 10h8" />
        <path d="M8 12.69H12.02A1.31 1.31 0 0 1 13.33 14V15.31H9.31A1.31 1.31 0 0 1 8 14V12.69Z" fill="currentColor" stroke="none" />
      </>
    ) : (
      <path d="M202 260 205 272 213 281 219 289 235 303 254 311 259 314 261 316 287 320 302 323 333 325 378 323 398 320 429 309 445 303 461 289 470 281 479 260V72L478 64L477 53L475 43L474 34V33L475 26H478L477 24L478 12L489 7L502 3L529 0L545 1L559 3L568 6L582 12V18L581 19L586 24L587 32L584 44L583 53L582 64L581 73V562L582 571L584 591L586 603V611L581 616L582 617V623L559 632L545 634L535 635L502 632L489 628L478 623L474 611L479 603L480 602L474 601L475 592L477 582L479 563V475L470 454L461 446L445 432L424 424L398 415L378 412L333 410L300 412L261 419L259 421L254 424L235 432L219 446L213 454L205 463L202 473V483L201 484V563L200 571V581L199 592L194 611L187 623L181 629L175 632L165 634L146 635H104L67 634H99L66 632L67 631L69 629L70 627L77 620V15L69 8H68L66 4V3L63 1H67L68 0H151L175 3L188 12L182 18V19L190 24V26H195L199 43L200 54V64L201 72V85L202 86Z" transform="translate(7.3937 16.5) scale(0.01417 -0.01417)" fill="currentColor" stroke="none" />
    )}
  </svg>
);
