import React from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { ShellPin } from './Brand';

const filled = (node: HTMLElement) => Array.from(node.querySelectorAll('rect[fill="currentColor"]'));
const num = (el: Element, name: string) => Number(el.getAttribute(name));

describe('ShellPin', () => {
  it('is the bar alone unless a pair is asked for', () => {
    const { container } = render(<ShellPin open />);
    expect(filled(container)).toHaveLength(1);
  });

  it('as a pair, has a square at the top right, half the bar in height, clear of the bar', () => {
    const { container } = render(<ShellPin open pair />);
    const [bar, square] = filled(container);
    expect(num(square, 'height')).toBe(num(bar, 'height') / 2);
    expect(num(square, 'width')).toBe(num(square, 'height'));
    expect(num(square, 'y')).toBe(num(bar, 'y'));
    expect(num(square, 'x')).toBeGreaterThan(num(bar, 'x') + num(bar, 'width'));
    // As far from the frame's right as the bar is from its left.
    expect(24 - (num(square, 'x') + num(square, 'width'))).toBe(num(bar, 'x'));
  });

  it('keeps the square while the bar folds to a line', () => {
    const { container } = render(<ShellPin open={false} pair />);
    const [bar, square] = filled(container);
    expect(num(bar, 'width')).toBeLessThan(num(square, 'width'));
  });

  it('sharp: the square is a leaf, round at two corners only', () => {
    const { container } = render(<ShellPin open pair="sharp" />);
    const leaf = container.querySelector('path[data-pin-pair]');
    expect(leaf).not.toBeNull();
    expect((leaf!.getAttribute('d') ?? '').match(/A/g)).toHaveLength(2);
    expect(filled(container)).toHaveLength(1);
  });

  it('cut: the frame is a p, and the bar stands in its stem, left of the square', () => {
    const { container } = render(<ShellPin open pair="cut" />);
    expect(container.querySelector('svg > path:not([data-pin-pair])')).not.toBeNull();
    expect(container.querySelector('rect:not([fill="currentColor"])')).toBeNull();
    const [bar, square] = filled(container);
    expect(num(bar, 'x') + num(bar, 'width')).toBeLessThan(num(square, 'x'));
  });
});
