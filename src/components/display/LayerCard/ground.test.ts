import { describe, expect, it } from 'vitest';
import { fade, run } from './ground';

const svgOf = (url: string) => decodeURIComponent(url.slice('url("data:image/svg+xml,'.length, -2));
const stopsOf = (svg: string) => Array.from(svg.matchAll(/<linearGradient id="g"[^>]*>(.*?)<\/linearGradient>/g))[0][1].match(/<stop [^>]+>/g) ?? [];

describe('the card\'s grounds, drawn by phisvg', () => {
  it('draws a ground as an SVG picture in linear light, from one colour to the other, either way', () => {
    const one = svgOf(run('rgb(191, 34, 49)', 'rgb(220, 120, 120)', false));
    expect(one.startsWith('<svg')).toBe(true);
    expect(one).toContain('color-interpolation="linearRGB"');
    expect(stopsOf(one).map((s) => s.match(/stop-color="([^"]+)"/)![1])).toEqual(['rgb(191, 34, 49)', 'rgb(220, 120, 120)']);
    const back = svgOf(run('rgb(191, 34, 49)', 'rgb(220, 120, 120)', true));
    expect(stopsOf(back).map((s) => s.match(/stop-color="([^"]+)"/)![1])).toEqual(['rgb(220, 120, 120)', 'rgb(191, 34, 49)']);
  });

  it('draws a fade whole at its first mark and gone by its second, eased between, and turned for the other side', () => {
    const stops = stopsOf(svgOf(fade(0.3, 0.64, false))).map((s) => [parseFloat(s.match(/offset="([^"]+)"/)![1]), parseFloat(s.match(/stop-opacity="([^"]+)"/)![1])]);
    expect(stops[0]).toEqual([30, 1]);
    expect(stops[stops.length - 1]).toEqual([64, 0]);
    // Eased: it leaves the first mark and reaches the second gently, so neither shows as a line.
    expect(stops.length).toBeGreaterThan(8);
    expect(1 - stops[1][1]).toBeLessThan(0.03);
    expect(stops[stops.length - 2][1]).toBeLessThan(0.03);
    for (let i = 1; i < stops.length; i += 1) expect(stops[i][1]).toBeLessThanOrEqual(stops[i - 1][1]);
    const back = stopsOf(svgOf(fade(0.3, 0.64, true))).map((s) => [parseFloat(s.match(/offset="([^"]+)"/)![1]), parseFloat(s.match(/stop-opacity="([^"]+)"/)![1])]);
    expect(back[0]).toEqual([36, 0]);
    expect(back[back.length - 1]).toEqual([70, 1]);
  });
});
