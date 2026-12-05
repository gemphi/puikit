// The card's grounds and fades as phisvg draws them: SVG, blended in linear light, never a CSS gradient. This file
// only says what to draw; phisvg draws it.
import { groundSvg, svgUrl, type Ground, type GroundStop } from '../../../phisvg';

/** How many eased steps a fade is drawn in, from whole to nothing. */
const STEPS = 12;
/** A mask is drawn in one ink; only how much of it shows matters. */
const INK = { ink: 'white' };

/** A ground of one colour running to another across its width, or back the other way. */
export const run = (near: string, far: string, back: boolean): string =>
  svgUrl(groundSvg({ stop: [['near', back ? 1 : 0, 1], ['far', back ? 0 : 1, 1]].sort((a, b) => (a[1] as number) - (b[1] as number)) as GroundStop[], feather: [0, 0] }, { near, far }));

/** A fade, as a mask: whole up to `from`, nothing from `to` on (shares of the width), eased between them so neither
 *  mark shows as a line; `back` turns it to run from the other side. */
export const fade = (from: number, to: number, back: boolean): string => {
  const stop: GroundStop[] = Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS; const at = from + (to - from) * t;
    return ['ink', back ? 1 - at : at, 1 - t * t * (3 - 2 * t)] as GroundStop;
  }).sort((a, b) => a[1] - b[1]);
  const g: Ground = { stop, feather: [0, 0] };
  return svgUrl(groundSvg(g, INK));
};

/** Draws on `node`, as custom properties, a ground from `near` to `far` both ways and (with marks) a fade both ways.
 *  The colours may be written any way CSS allows: a probe inside the node gives each back as one plain colour. */
export function drawGrounds(node: HTMLElement, name: string, near: string, far: string, marks?: [from: string, to: string]): void {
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
}
