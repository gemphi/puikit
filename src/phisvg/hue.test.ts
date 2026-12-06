import { describe, expect, it } from 'vitest';
import { HUE, ease, hueSvg, hueTokens, mix, rgbOf } from './index';

const stops = (svg: string) => [...svg.matchAll(/<stop offset="([\d.]+)%" stop-color="([^"]+)" stop-opacity="([\d.]+)"\/>/g)].map((m) => ({ at: +m[1], colour: m[2], alpha: +m[3] }));

describe('the one-hue ground', () => {
  it('eases level at both ends, with no place where it turns', () => {
    expect([ease(0), ease(1)]).toEqual([0, 1]);
    const slope = (t: number) => (ease(t + 1e-4) - ease(t)) / 1e-4;
    expect(slope(0)).toBeLessThan(1e-3); expect(slope(1 - 1e-4)).toBeLessThan(1e-3);
  });
  it('is one colour whole at its lit side and gone a half again past its mark, never a second hue', () => {
    const run = stops(hueSvg('#2f6bff', '#1f58e6')).filter((s) => s.colour !== '#fff');
    expect(new Set(run.map((s) => s.colour))).toEqual(new Set(['#2f6bff']));
    expect(run[0]).toMatchObject({ at: 0, alpha: 1 });
    const end = HUE.to + (HUE.to - HUE.from) / 2;
    expect(run[run.length - 1]).toMatchObject({ at: +(end * 100).toFixed(2), alpha: 0 });
    // Falling all the way, never rising again.
    for (let i = 1; i < run.length; i += 1) expect(run[i].alpha).toBeLessThanOrEqual(run[i - 1].alpha);
  });
  it('lies over its own colour deeper, with only white light over it, blurred, and no size of its own', () => {
    const svg = hueSvg('#2f6bff', '#1f58e6', { light: 0.3 });
    expect(svg).toContain('fill="#1f58e6"');
    const glow = stops(svg).filter((s) => s.colour === '#fff');
    expect(glow[0].alpha).toBe(0.3); expect(glow[glow.length - 1].alpha).toBe(0);
    expect(svg).toContain('feGaussianBlur');
    expect(svg).not.toMatch(/<svg[^>]*(width|height|viewBox)=/);
    // The first colour it names is its hue (the brand reader takes the first colour).
    expect(svg.match(/#[0-9a-f]{6}/)![0]).toBe('#2f6bff');
  });
  it('turns round to light from the right', () => {
    const run = stops(hueSvg('#2f6bff', '#1f58e6', { back: true })).filter((s) => s.colour !== '#fff');
    expect(run[run.length - 1]).toMatchObject({ at: 100, alpha: 1 });
    for (let i = 1; i < run.length; i += 1) expect(run[i].at).toBeGreaterThan(run[i - 1].at);
  });
  it('mixes a colour into the page as CSS color-mix does, and draws the window only in the looks that stand on it', () => {
    expect(rgbOf('#fff')).toEqual([255, 255, 255]); expect(rgbOf('rgb(10, 20, 30)')).toEqual([10, 20, 30]);
    expect(mix('#000000', '#ffffff', 0.25)).toBe('rgb(191, 191, 191)');
    expect(Object.keys(hueTokens('#2f6bff', '#0f1e46', true, 'jingle'))).toContain('--phi-gradient-main');
    expect(Object.keys(hueTokens('#2f6bff', '#0f1e46', true, 'muse'))).toEqual(['--phi-hue-ground', '--phi-hue-ground-back']);
  });
});
