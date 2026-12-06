import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ShellPin } from './Brand';

const bar = (node: HTMLElement) => node.querySelector('[data-pin-bar]')!;
const square = (node: HTMLElement) => node.querySelector('[data-pin-pair]');
const num = (el: Element, name: string) => Number(el.getAttribute(name));
/** A drawn box's numbers, in the order they are written. */
const nums = (el: Element) => (el.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g)!.map(Number);
/** A drawn box's four corner radii, top right first as they are written. */
const radii = (el: Element) => [...(el.getAttribute('d') ?? '').matchAll(/A(-?[\d.]+) /g)].map((m) => Number(m[1]));
/** How many of them are the box's sharp ones: its least, where it has more than one size. */
const sharp = (el: Element) => { const r = radii(el); const least = Math.min(...r); return new Set(r).size > 1 ? r.filter((x) => x === least).length : 0; };

describe('ShellPin', () => {
  it('is the bar alone unless a pair is asked for, a line while folded', () => {
    const { container, rerender } = render(<ShellPin open />);
    expect(square(container)).toBeNull();
    const wide = num(bar(container), 'width');
    rerender(<ShellPin open={false} />);
    expect(num(bar(container), 'width')).toBeLessThan(wide);
  });

  it('as a pair, has a square at the top right, half the bar in height, clear of the bar', () => {
    const { container } = render(<ShellPin open pair />);
    const b = bar(container); const [x, y, right] = nums(square(container)!);
    expect(y).toBe(num(b, 'y'));
    expect(x).toBeGreaterThan(num(b, 'x') + num(b, 'width'));
    // Its right side is as far from the frame's right as the bar is from its left.
    expect(right).toBeLessThanOrEqual(24 - num(b, 'x'));
    expect(sharp(square(container)!)).toBe(0);
  });

  it('as a pair, the bar does not fold to a line', () => {
    const { container, rerender } = render(<ShellPin open pair />);
    const wide = num(bar(container), 'width');
    rerender(<ShellPin open={false} pair />);
    expect(num(bar(container), 'width')).toBe(wide);
  });

  it('sharp: the square is sharp at two corners, and no corner is a point', () => {
    const { container } = render(<ShellPin open pair="sharp" />);
    expect(sharp(square(container)!)).toBe(2);
    expect(Math.min(...radii(square(container)!))).toBeGreaterThan(0);
    expect(bar(container).tagName.toLowerCase()).toBe('rect');
  });

  it('leaf: bar and square are both sharp at two corners, and no corner is a point', () => {
    const { container } = render(<ShellPin open pair="leaf" />);
    expect(sharp(square(container)!)).toBe(2);
    expect(sharp(bar(container))).toBe(2);
    expect(Math.min(...radii(square(container)!), ...radii(bar(container)))).toBeGreaterThan(0);
  });

  it('cut: the frame is a p, and the bar stands in its stem, left of the square', () => {
    const { container } = render(<ShellPin open pair="cut" />);
    expect(container.querySelector('svg > path:not([data-pin-pair]):not([data-pin-bar])')).not.toBeNull();
    expect(container.querySelector('rect:not([fill="currentColor"])')).toBeNull();
    const b = bar(container);
    expect(num(b, 'x') + num(b, 'width')).toBeLessThan(nums(square(container)!)[0]);
  });
});
