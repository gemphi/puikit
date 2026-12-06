import { describe, expect, it } from 'vitest';
import { fade, run, shareOf } from './ground';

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

  it('draws a fade as one long eased curve from the lit edge, all but gone by its second mark, and turned for the other side', () => {
    const read = (url: string) => stopsOf(svgOf(url)).map((s) => [parseFloat(s.match(/offset="([^"]+)"/)![1]), parseFloat(s.match(/stop-opacity="([^"]+)"/)![1])]);
    const stops = read(fade(0.3, 0.64, false));
    // Whole at the edge itself, and ending level half as far again beyond the second mark: no level stretch, no knee.
    expect(stops[0]).toEqual([0, 1]);
    expect(stops[stops.length - 1]).toEqual([81, 0]);
    const at = (share: number) => { const k = stops.findIndex(([x]) => x >= share); const [x0, a0] = stops[k - 1]; const [x1, a1] = stops[k]; return a0 + ((a1 - a0) * (share - x0)) / (x1 - x0); };
    expect(at(30)).toBeGreaterThan(0.65);
    expect(at(64)).toBeLessThan(0.08);
    // It leaves and lands level, and never turns suddenly: each step differs from the last by very little.
    expect(stops.length).toBeGreaterThan(24);
    expect(1 - stops[1][1]).toBeLessThan(0.01);
    expect(stops[stops.length - 2][1]).toBeLessThan(0.01);
    for (let i = 1; i < stops.length; i += 1) expect(stops[i][1]).toBeLessThanOrEqual(stops[i - 1][1]);
    const steps = stops.slice(1).map(([, a], i) => stops[i][1] - a);
    for (let i = 1; i < steps.length; i += 1) expect(Math.abs(steps[i] - steps[i - 1])).toBeLessThan(0.012);
    const back = read(fade(0.3, 0.64, true));
    expect(back[0]).toEqual([19, 0]);
    expect(back[back.length - 1]).toEqual([100, 1]);
  });

  it('shares a fade among stacks that lie over one another: unlike shares that together make the one curve', () => {
    const read = (url: string) => stopsOf(svgOf(url)).map((s) => parseFloat(s.match(/stop-opacity="([^"]+)"/)![1]));
    const one = read(fade(0.3, 0.64, false));
    const turns = [0, 1, 2].map((turn) => read(fade(0.3, 0.64, false, 3, turn)));
    // What is left of the ground under all three is what is left under the one.
    for (let i = 0; i < one.length; i += 1) expect(1 - turns.reduce((left, t) => left * (1 - t[i]), 1)).toBeCloseTo(one[i], 1);
    expect([0, 1, 2].reduce((sum, turn) => sum + shareOf(turn, 3), 0)).toBeCloseTo(1, 10);
    // No two take the same share, so their steps do not fall together.
    const mid = Math.floor(one.length / 2);
    expect(turns[0][mid]).toBeLessThan(turns[1][mid]); expect(turns[1][mid]).toBeLessThan(turns[2][mid]);
    for (const turn of turns) { expect(turn[0]).toBe(1); expect(turn[turn.length - 1]).toBe(0); expect(turn[mid]).toBeLessThan(one[mid]); }
    // Each carries a fine noise of its own, so the steps of its faint light break into grain and not into lines.
    const seeds = [0, 1, 2].map((turn) => svgOf(fade(0.3, 0.64, false, 3, turn)).match(/<feTurbulence[^>]*seed="(\d+)"/)![1]);
    expect(new Set(seeds).size).toBe(3);
  });
});
