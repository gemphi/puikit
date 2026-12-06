// The card's grounds and fades as phisvg draws them: SVG, blended in linear light, never a CSS gradient. This file
// only says what to draw; phisvg draws it.
import { groundSvg, svgUrl, type Ground, type GroundStop } from '../../../phisvg';

/** How many eased steps a fade is drawn in, from whole to nothing. */
const STEPS = 32;
/** The ease: level where it leaves and level where it lands, and no sudden turn at either (its bend starts from
 *  nothing too), so the eye finds no place where the light begins or ends. */
const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
/** A mask is drawn in one ink; only how much of it shows matters. */
const INK = { ink: 'white' };
/** How much fine noise a fade carries, a share of full strength: enough to break the steps of a faint stack's light
 *  into grain finer than a shade, too little to be seen as grain. */
const GRAIN = 0.05;

/** A ground of one colour running to another across its width, or back the other way. */
export const run = (near: string, far: string, back: boolean): string =>
  svgUrl(groundSvg({ stop: [['near', back ? 1 : 0, 1], ['far', back ? 0 : 1, 1]].sort((a, b) => (a[1] as number) - (b[1] as number)) as GroundStop[], feather: [0, 0] }, { near, far }));

/** The share of one fade that each of `n` stacks lying over one another takes. The shares are unlike on purpose and
 *  add up to one: a stack's light is faint, so it has few shades to step through, and stacks with the same share
 *  would all step at the same places, which shows as lines on a dark ground. Unlike shares step in different places,
 *  and together still make exactly the one curve. */
const UNLIKE = 0.618;
export const shareOf = (turn: number, n: number): number => {
  const of = (k: number) => 1 + k * UNLIKE; let all = 0;
  for (let k = 0; k < n; k += 1) all += of(k);
  return of(((turn % n) + n) % n) / all;
};

/** A fade, as a mask. It is one long curve from the lit edge, never a level stretch and then a slope: whole at the
 *  edge, most of it still there at `from`, all but gone by `to` (shares of the width), and ending level half as far
 *  again beyond it. `back` turns it to run from the other side. `stacks`: how many stacks lie over one another with
 *  this fade, and `turn` which of them this one is: each takes its own share of the curve (see `shareOf`), where
 *  each taking the whole curve would make the light rise at once where it begins. */
export const fade = (from: number, to: number, back: boolean, stacks = 1, turn = 0): string => {
  const end = Math.min(1, to + (to - from) / 2); const share = stacks > 1 ? shareOf(turn, stacks) : 1;
  const stop: GroundStop[] = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS; const at = end * t; const lit = 1 - ease(t);
    return ['ink', back ? 1 - at : at, 1 - Math.pow(1 - lit, share)] as GroundStop;
  }).sort((a, b) => a[1] - b[1]);
  const g: Ground = { stop, feather: [0, 0] };
  // Each of the stacks takes a noise of its own, so their grain does not fall together either.
  return svgUrl(groundSvg(g, INK, 1, { amount: GRAIN, seed: turn + 1 }));
};

/** Draws on `node`, as custom properties, a ground from `near` to `far` both ways and (with marks) a fade both ways,
 *  `-fade-` for a stack alone and `-fades-…-0`, `-1` and so on for `stacks` of them lying over one another.
 *  The colours may be written any way CSS allows: a probe inside the node gives each back as one plain colour. */
export function drawGrounds(node: HTMLElement, name: string, near: string, far: string, marks?: [from: string, to: string], stacks = 1): void {
  if (typeof getComputedStyle !== 'function') return;
  const probe = document.createElement('span'); probe.style.display = 'none'; node.appendChild(probe);
  const plain = (value: string) => { probe.style.color = ''; probe.style.color = value; return getComputedStyle(probe).color; };
  const a = plain(near); const b = plain(far);
  const seen = getComputedStyle(node);
  const share = (token: string, otherwise: number) => { const n = parseFloat(seen.getPropertyValue(token)); return Number.isFinite(n) ? n / 100 : otherwise; };
  probe.remove();
  if (!a || !b) return;
  node.style.setProperty(`--${name}-ground-with`, run(a, b, false));
  node.style.setProperty(`--${name}-ground-against`, run(a, b, true));
  if (!marks) return;
  const from = share(marks[0], 0.3); const to = share(marks[1], 0.64);
  node.style.setProperty(`--${name}-fade-with`, fade(from, to, false));
  node.style.setProperty(`--${name}-fade-against`, fade(from, to, true));
  // One for each of the stacks that lie over one another, each its own share of the curve.
  for (let turn = 0; turn < stacks; turn += 1) {
    node.style.setProperty(`--${name}-fades-with-${turn}`, fade(from, to, false, stacks, turn));
    node.style.setProperty(`--${name}-fades-against-${turn}`, fade(from, to, true, stacks, turn));
  }
}
