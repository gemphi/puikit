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

  it('soft: the leaf, its square rounder at the top right and bottom left, still less than at the others', () => {
    const { container, rerender } = render(<ShellPin open pair="leaf" />);
    const leaf = radii(square(container)!); const barLeaf = radii(bar(container));
    rerender(<ShellPin open pair="soft" />);
    const soft = radii(square(container)!);
    // Written top right, bottom right, bottom left, top left.
    expect(soft[0]).toBeGreaterThan(leaf[0]); expect(soft[2]).toBeGreaterThan(leaf[2]);
    expect(soft[0]).toBeLessThan(soft[1]); expect(soft[1]).toBe(leaf[1]); expect(soft[3]).toBe(leaf[3]);
    expect(radii(bar(container))).toEqual(barLeaf);
  });

  it('step and cross: the square takes its four own sizes, the bar sharp at two corners', () => {
    const { container, rerender } = render(<ShellPin open pair="step" />);
    // Written top right, bottom right, bottom left, top left.
    expect(radii(square(container)!)).toEqual([2.5, 2, 1.5, 3]);
    expect(sharp(bar(container))).toBe(2);
    rerender(<ShellPin open pair="cross" />);
    expect(radii(square(container)!)).toEqual([2, 2.5, 1.5, 3]);
    expect(sharp(bar(container))).toBe(2);
  });

  it('leaf and soft: the bar is half the square in width, the square half the bar in height, the sides roomier', () => {
    /** A drawn box's sides: left, top, right, bottom. */
    const sides = (el: Element) => {
      const d = el.getAttribute('d') ?? ''; const xs: number[] = []; const ys: number[] = [];
      for (const [, op, rest] of d.matchAll(/([MHVA])([^MHVAZ]*)/g)) {
        const v = rest.trim().split(/[ ,]+/).map(Number);
        if (op === 'H') xs.push(v[0]); else if (op === 'V') ys.push(v[0]); else { xs.push(v[v.length - 2]); ys.push(v[v.length - 1]); }
      }
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    };
    for (const pair of ['leaf', 'soft', [3, 1.4, 1.5, 1.3]] as const) {
      const { container, unmount } = render(<ShellPin open pair={pair as 'leaf' | 'soft' | number[]} />);
      const b = sides(bar(container)); const q = sides(square(container)!);
      expect(b[2] - b[0]).toBeCloseTo((q[2] - q[0]) / 2, 5);
      expect(q[3] - q[1]).toBeCloseTo((b[3] - b[1]) / 2, 5);
      // The room left in the frame: as much at the left as at the right, and more than over and under.
      expect(b[0]).toBeCloseTo(24 - q[2], 5);
      expect(b[0]).toBeGreaterThan(b[1]); expect(24 - q[2]).toBeGreaterThan(24 - b[3]);
      unmount();
    }
  });

  it('given four corners: the square takes them, top left first, scaled down together where they cannot fit', () => {
    const { container, rerender } = render(<ShellPin open pair={[3, 1.4, 1.7, 1.3]} />);
    // Written top right, bottom right, bottom left, top left.
    expect(radii(square(container)!)).toEqual([1.4, 1.7, 1.3, 3]);
    expect(sharp(bar(container))).toBe(2);
    rerender(<ShellPin open pair={[11, 11, 0, 0]} />);
    expect(radii(square(container)!)).toEqual([2.75, 0, 0, 2.75]);
  });

  it('given its sizes too: the right shape stands twice as high as wide, the two in the middle, corners made to fit', () => {
    const edge = (el: Element) => { const d = el.getAttribute('d') ?? ''; const xs = [...d.matchAll(/[HM](-?[\d.]+)/g)].map((m) => Number(m[1])); const ys = [...d.matchAll(/V(-?[\d.]+)/g)].map((m) => Number(m[1])); return { xs, ys }; };
    const { container, rerender } = render(<ShellPin open pair={{ corner: [3, 2.5, 2, 1.5], bar: 4, wide: 5.5, high: 11 }} />);
    expect(radii(square(container)!)).toEqual([2.5, 2, 1.5, 3]);
    const d = square(container)!.getAttribute('d') ?? '';
    // From 12 to 17.5 across, from 6.5 to 17.5 down: 5.5 by 11.
    expect(d.startsWith('M15 6.5H15A')).toBe(true); expect(d).toContain(' 17.5 9V15.5A'); expect(d).toContain('H13.5A');
    expect(Math.min(...edge(bar(container)).xs)).toBeGreaterThanOrEqual(6.5);
    rerender(<ShellPin open pair={{ corner: [3, 2.5, 2, 1.5], bar: 4, wide: 2.75, high: 5.5 }} />);
    // 3 and 2.5 cannot share a side of 2.75: all four shrink by the same share.
    expect(radii(square(container)!)).toEqual([1.25, 1, 0.75, 1.5]);
  });

  it('given its edge: the frame is a body of that thickness at each side, and the parts stand in its room', () => {
    const { container } = render(<ShellPin open pair={{ corner: [2.4, 1.6, 1.8, 1.2], edge: [1, 2, 1.5, 2.5] }} />);
    const frame = container.querySelector('[data-pin-edge]')!;
    expect(frame.getAttribute('fill-rule')).toBe('evenodd');
    expect(container.querySelector('rect:not([fill="currentColor"])')).toBeNull();
    // The frame's outer edge runs from 2.125 to 21.875; the room starts 2.5 in from the left and 1 down from the top.
    const [, room] = (frame.getAttribute('d') ?? '').split('Z');
    expect(room.startsWith('M' + (2.125 + 2.5 + (5.875 - 2.5)) + ' ' + (2.125 + 1) + 'H')).toBe(true);
    // The room is 19.875 - 4.625 across and 20.375 - 3.125 down; the two parts stand in its middle.
    const xs = (el: Element) => [...(el.getAttribute('d') ?? '').matchAll(/(?:[HM]|0 0 1 )(-?[\d.]+)/g)].map((m) => Number(m[1]));
    const from = Math.min(...xs(bar(container))); const to = 16.875 + (2.5 - 2) / 2;
    expect(from - 4.625).toBeCloseTo(19.875 - to, 5);
  });

  it('cut: the frame is a p, and the bar stands in its stem, left of the square', () => {
    const { container } = render(<ShellPin open pair="cut" />);
    expect(container.querySelector('svg > path:not([data-pin-pair]):not([data-pin-bar])')).not.toBeNull();
    expect(container.querySelector('rect:not([fill="currentColor"])')).toBeNull();
    const b = bar(container);
    expect(num(b, 'x') + num(b, 'width')).toBeLessThan(nums(square(container)!)[0]);
  });
});
