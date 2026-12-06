import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ShellPin } from './Brand';

const bar = (node: HTMLElement) => node.querySelector('[data-pin-bar]')!;
const square = (node: HTMLElement) => node.querySelector('[data-pin-pair]');
const num = (el: Element, name: string) => Number(el.getAttribute(name));
/** A drawn box's numbers, in the order they are written. */
const nums = (el: Element) => (el.getAttribute('d') ?? '').match(/-?\d+(\.\d+)?/g)!.map(Number);
/** How many of a drawn box's four corners are round (an arc of some radius). */
const round = (el: Element) => ((el.getAttribute('d') ?? '').match(/A(?!0 0 )/g) ?? []).length;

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
    expect(round(square(container)!)).toBe(4);
  });

  it('as a pair, the bar does not fold to a line', () => {
    const { container, rerender } = render(<ShellPin open pair />);
    const wide = num(bar(container), 'width');
    rerender(<ShellPin open={false} pair />);
    expect(num(bar(container), 'width')).toBe(wide);
  });

  it('sharp: the square is round at two corners only', () => {
    const { container } = render(<ShellPin open pair="sharp" />);
    expect(round(square(container)!)).toBe(2);
    expect(bar(container).tagName.toLowerCase()).toBe('rect');
  });

  it('leaf: bar and square are both round at two corners only', () => {
    const { container } = render(<ShellPin open pair="leaf" />);
    expect(round(square(container)!)).toBe(2);
    expect(round(bar(container))).toBe(2);
  });

  it('cut: the frame is a p, and the bar stands in its stem, left of the square', () => {
    const { container } = render(<ShellPin open pair="cut" />);
    expect(container.querySelector('svg > path:not([data-pin-pair]):not([data-pin-bar])')).not.toBeNull();
    expect(container.querySelector('rect:not([fill="currentColor"])')).toBeNull();
    const b = bar(container);
    expect(num(b, 'x') + num(b, 'width')).toBeLessThan(nums(square(container)!)[0]);
  });
});
