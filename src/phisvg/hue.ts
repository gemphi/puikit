// The one-hue ground: the house's law for a coloured ground, drawn as SVG (never a CSS gradient). One colour, whole at
// the lit side and eased to nothing, over the same colour deeper; over that only white
// light, a soft blurred glow from the lit side. Never a second hue and never black. The numbers are data (hue.json).
import data from './hue.json';
import { svgUrl } from './index';

/** The house's settings for the one-hue ground (hue.json). */
export const HUE = data as { hue: number; under: { light: number; dark: number }; light: { light: number; dark: number }; from: number; to: number; window: string[] };

/** The house's ease (smootherstep): level where it leaves and level where it lands, and no sudden bend at either, so
 *  the eye finds no place where a light begins or ends. */
export const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** How many eased steps a fade is drawn in, and the glow. */
const STEPS = 32, GLOW = 12;
const pct = (n: number) => +(n * 100).toFixed(2) + '%';
const num = (n: number) => +n.toFixed(4);

/** A colour as its red, green and blue (0-255): `#rgb`, `#rrggbb`, `rgb()` or `rgba()`; null for anything else. */
export function rgbOf(colour: string): [number, number, number] | null {
  const c = colour.trim();
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) { const h = hex[1].length === 3 ? hex[1].replace(/./g, (x) => x + x) : hex[1]; return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]; }
  const fn = c.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return fn ? [+fn[1], +fn[2], +fn[3]] : null;
}

/** `share` of colour `a` let into colour `b` (as CSS color-mix in srgb), as `rgb()`; `a` as it is if either is unread. */
export function mix(a: string, b: string, share: number): string {
  const x = rgbOf(a), y = rgbOf(b);
  if (!x || !y) return a;
  return `rgb(${x.map((v, i) => Math.round(v * share + y[i] * (1 - share))).join(', ')})`;
}

/** A one-hue ground as an SVG document with no size of its own (it takes the size of what it is the ground of). `hue`
 *  is whole at the lit side (the left, or the right with `back`), most of it still there at `from`, all but gone by
 *  `to` and landing level half as far again; `under` is what shows where it has gone, the same hue deeper into the
 *  page; over both, white light at strength `light`, sitting toward the lit side and falling away as (1-t)^2.2,
 *  blurred. The hue's stops come first, so the first colour the document names is the hue. */
export function hueSvg(hue: string, under: string, o: { light?: number; from?: number; to?: number; back?: boolean } = {}): string {
  const { light = HUE.light.light, from = HUE.from, to = HUE.to, back = false } = o;
  const end = Math.min(1, to + (to - from) / 2);
  const run = Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS; return [end * t, 1 - ease(t)] as const; });
  const stops = (back ? run.map(([at, a]) => [1 - at, a] as const).reverse() : run)
    .map(([at, a]) => `<stop offset="${pct(at)}" stop-color="${hue}" stop-opacity="${num(a)}"/>`).join('');
  const glow = Array.from({ length: GLOW + 1 }, (_, i) => { const t = i / GLOW; return `<stop offset="${pct(t)}" stop-color="#fff" stop-opacity="${num(light * Math.pow(1 - t, 2.2))}"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none"><defs>`
    + `<linearGradient id="h" x1="0" y1="0" x2="1" y2="0" color-interpolation="linearRGB">${stops}</linearGradient>`
    + `<radialGradient id="l" cx="${back ? 0.92 : 0.08}" cy="0.5" r="0.8">${glow}</radialGradient>`
    + `<filter id="b"><feGaussianBlur stdDeviation="12"/></filter></defs>`
    + `<rect width="100%" height="100%" fill="${under}"/>`
    + `<rect width="100%" height="100%" fill="url(#h)"/>`
    // The glow's own rect runs past every edge, so its blur never thins the light where the ground ends.
    + `<rect x="-10%" y="-10%" width="120%" height="120%" fill="url(#l)" filter="url(#b)"/></svg>`;
}

/** The one-hue ground as a CSS image. */
export const hueGround = (hue: string, under: string, o?: Parameters<typeof hueSvg>[2]) => svgUrl(hueSvg(hue, under, o));

/** The theme's one-hue grounds, from its colour and its page ground as they are now: `--phi-hue-ground` lit from the
 *  left, `-back` from the right, and in the looks that stand on it the window's own (`--phi-gradient-main`). */
export function hueTokens(primary: string, ground: string, isDark: boolean, look: string): Record<string, string> {
  const hue = mix(primary, ground, HUE.hue), under = mix(primary, ground, isDark ? HUE.under.dark : HUE.under.light);
  const light = isDark ? HUE.light.dark : HUE.light.light;
  const out: Record<string, string> = {
    '--phi-hue-ground': hueGround(hue, under, { light }),
    '--phi-hue-ground-back': hueGround(hue, under, { light, back: true }),
  };
  if (HUE.window.includes(look)) out['--phi-gradient-main'] = out['--phi-hue-ground'];
  return out;
}
