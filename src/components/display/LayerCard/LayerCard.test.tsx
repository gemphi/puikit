import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LayerCard } from './index';

const layersIn = (el: Element) => Array.from(el.querySelectorAll(':scope > [data-stack] > span')) as HTMLElement[];
const deckOf = (card: HTMLElement) => card.firstElementChild!.firstElementChild as HTMLElement;
const pairOf = (card: HTMLElement) => deckOf(card).lastElementChild as HTMLElement;

describe('LayerCard', () => {
  it('lays 64 layers between its edge and the heart of each section: the first tier its own, the rest the section\'s', () => {
    render(<LayerCard aria-label="Card" thin="a" wide="b" />);
    const card = screen.getByRole('group', { name: 'Card' });
    const own = layersIn(deckOf(card));
    expect(own).toHaveLength(16);
    const sections = Array.from(pairOf(card).children) as HTMLElement[];
    expect(sections).toHaveLength(2);
    for (const section of sections) expect(own.length + layersIn(section).length).toBe(64);
    // A layer is told where it stands in the whole card: the section's first follows the card's last.
    expect(own[15].style.getPropertyValue('--i')).toBe('15');
    expect(layersIn(sections[0])[0].style.getPropertyValue('--i')).toBe('16');
    expect(layersIn(sections[0])[47].style.getPropertyValue('--i')).toBe('63');
    expect(card.style.getPropertyValue('--pui-layer-n')).toBe('64');
  });

  it('keeps each tier in a stack of its own, which fades as one', () => {
    render(<LayerCard aria-label="Card" />);
    const card = screen.getByRole('group', { name: 'Card' });
    expect(deckOf(card).querySelectorAll(':scope > [data-stack]')).toHaveLength(1);
    const section = pairOf(card).firstElementChild as HTMLElement;
    const stacks = Array.from(section.querySelectorAll(':scope > [data-stack]')) as HTMLElement[];
    expect(stacks.map((x) => x.children.length)).toEqual([16, 16, 16]);
    expect(stacks.map((x) => x.style.getPropertyValue('--i'))).toEqual(['16', '32', '48']);
  });

  it('rises in tiers: a layer knows how far through its tier it is, from 0 at the crest', () => {
    render(<LayerCard aria-label="Card" layers={64} tiers={4} />);
    const card = screen.getByRole('group', { name: 'Card' });
    const own = layersIn(deckOf(card));
    const layers = layersIn(pairOf(card).firstElementChild as HTMLElement);
    expect(own[0].style.getPropertyValue('--p')).toBe('0');
    expect(own[8].style.getPropertyValue('--p')).toBe('0.5');
    // The section's first layer begins the second tier, its seventeenth the third.
    expect(layers[0].style.getPropertyValue('--p')).toBe('0');
    expect(layers[4].style.getPropertyValue('--p')).toBe('0.25');
    expect(layers[16].style.getPropertyValue('--p')).toBe('0');
    expect(layers[47].style.getPropertyValue('--p')).toBe('0.9375');
  });

  it('is lit smoothly unless told to be lit in ridges, or between the two', () => {
    const { rerender } = render(<LayerCard aria-label="Card" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect(card().getAttribute('data-look')).toBe('smooth');
    rerender(<LayerCard aria-label="Card" look="ridge" />);
    expect(card().getAttribute('data-look')).toBe('ridge');
    rerender(<LayerCard aria-label="Card" look="soft" />);
    expect(card().getAttribute('data-look')).toBe('soft');
    rerender(<LayerCard aria-label="Card" look="faint" />);
    expect(card().getAttribute('data-look')).toBe('faint');
  });

  it('differs in its shades as its look draws them unless told how strongly', () => {
    const { rerender } = render(<LayerCard aria-label="Card" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect(card().style.getPropertyValue('--pui-layer-contrast')).toBe('');
    rerender(<LayerCard aria-label="Card" contrast={0.6} />);
    expect(card().style.getPropertyValue('--pui-layer-contrast')).toBe('0.6');
    rerender(<LayerCard aria-label="Card" contrast={1.5} />);
    expect(card().style.getPropertyValue('--pui-layer-contrast')).toBe('1.5');
  });

  it('takes more layers, the same share of them its own', () => {
    render(<LayerCard aria-label="Card" layers={256} />);
    const card = screen.getByRole('group', { name: 'Card' });
    expect(layersIn(deckOf(card))).toHaveLength(64);
    expect(layersIn(pairOf(card).firstElementChild as HTMLElement)).toHaveLength(192);
    expect(card.style.getPropertyValue('--pui-layer-n')).toBe('256');
  });

  it('always holds two sections, the thin one first unless the wide one leads, each holding what it is given', () => {
    const { rerender } = render(<LayerCard aria-label="Card" thin="thin words" wide="wide words" />);
    const parts = () => Array.from(pairOf(screen.getByRole('group', { name: 'Card' })).children).map((s) => s.getAttribute('data-part'));
    expect(parts()).toEqual(['thin', 'wide']);
    expect(screen.getByText('thin words').closest('[data-part]')?.getAttribute('data-part')).toBe('thin');
    expect(screen.getByText('wide words').closest('[data-part]')?.getAttribute('data-part')).toBe('wide');
    rerender(<LayerCard aria-label="Card" lead="wide" thin="thin words" wide="wide words" />);
    expect(parts()).toEqual(['wide', 'thin']);
  });

  it('lies unless told to stand, wears a colour it is given, and takes its true size from a scale', () => {
    const { rerender } = render(<LayerCard aria-label="Card" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect(card().getAttribute('data-way')).toBe('horizontal');
    expect(card().hasAttribute('data-sized')).toBe(false);
    expect(card().style.getPropertyValue('--pui-layer-color')).toBe('');
    rerender(<LayerCard aria-label="Card" way="vertical" color="#bf2232" scale={2} />);
    expect(card().getAttribute('data-way')).toBe('vertical');
    expect(card().style.getPropertyValue('--pui-layer-color')).toBe('#bf2232');
    expect(card().hasAttribute('data-sized')).toBe(true);
    expect(card().style.getPropertyValue('--pui-layer-scale')).toBe('2');
  });

  it('says when its colour is very light or very dark, and never under glass', () => {
    const { rerender } = render(<LayerCard aria-label="Card" color="#eef0f3" tone="pale" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect(card().getAttribute('data-tone')).toBe('pale');
    rerender(<LayerCard aria-label="Card" color="#141416" tone="deep" />);
    expect(card().getAttribute('data-tone')).toBe('deep');
    rerender(<LayerCard aria-label="Card" tone="pale" glass />);
    expect(card().hasAttribute('data-tone')).toBe(false);
  });

  it('is glass when told to be: no colour of its own, whatever colour it is handed', () => {
    render(<LayerCard aria-label="Card" glass color="#bf2232" />);
    const card = screen.getByRole('group', { name: 'Card' });
    expect(card.hasAttribute('data-glass')).toBe(true);
    expect(card.style.getPropertyValue('--pui-layer-color')).toBe('');
  });

  it('is a box when told whether it is open: a lid of the same layers, its cover out and its inside in', () => {
    const { rerender } = render(<LayerCard aria-label="Box" open={false} cover="on the lid" lid="in the lid" thin="a" wide="b" way="vertical" />);
    const card = () => screen.getByRole('group', { name: 'Box' });
    expect(card().hasAttribute('data-box')).toBe(true);
    expect(card().getAttribute('data-open')).toBe('false');
    // A box always lies.
    expect(card().getAttribute('data-way')).toBe('horizontal');
    // Each face of the lid is one whole section, 64 layers from its edge to its heart like the base's.
    for (const words of ['on the lid', 'in the lid']) {
      const section = screen.getByText(words).closest('[data-part]') as HTMLElement;
      expect(section.getAttribute('data-part')).toBe('whole');
      expect(layersIn(section)).toHaveLength(48);
      expect(layersIn(section.parentElement!.parentElement!)).toHaveLength(16);
    }
    rerender(<LayerCard aria-label="Box" open cover="on the lid" lid="in the lid" />);
    expect(card().getAttribute('data-open')).toBe('true');
    rerender(<LayerCard aria-label="Box" />);
    expect(card().hasAttribute('data-box')).toBe(false);
    expect(screen.queryByText('in the lid')).toBeNull();
  });

  it('is a button when it can be pressed: a press, Enter or Space, and it says whether it is open', () => {
    let pressed = 0;
    render(<LayerCard aria-label="Open the box" open={false} onPress={() => { pressed += 1; }} />);
    const card = screen.getByRole('button', { name: 'Open the box' });
    expect(card.getAttribute('aria-expanded')).toBe('false');
    expect(card.tabIndex).toBe(0);
    fireEvent.click(card);
    fireEvent.keyDown(card, { key: 'Enter' });
    fireEvent.keyDown(card, { key: ' ' });
    fireEvent.keyDown(card, { key: 'a' });
    expect(pressed).toBe(3);
  });

  it('is a card of even corners on a flat ground unless told its room, its shape and its ground', () => {
    const { rerender } = render(<LayerCard aria-label="Card" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect([card().getAttribute('data-fit'), card().getAttribute('data-shape'), card().getAttribute('data-ground'), card().hasAttribute('data-narrow')]).toEqual(['card', 'even', 'gradient', false]);
    rerender(<LayerCard aria-label="Card" fit="room" narrow shape="p" ground="flat" />);
    expect([card().getAttribute('data-fit'), card().getAttribute('data-shape'), card().getAttribute('data-ground'), card().hasAttribute('data-narrow')]).toEqual(['room', 'p', 'flat', true]);
    rerender(<LayerCard aria-label="Card" shape="b" />);
    expect(card().getAttribute('data-shape')).toBe('b');
    expect(card().hasAttribute('data-flip')).toBe(false);
    rerender(<LayerCard aria-label="Card" shape="p" flip="xy" />);
    expect(card().getAttribute('data-flip')).toBe('xy');
  });

  it('names two tabs for its sections when told to, and shows the one whose tab is pressed (the wide one first)', () => {
    const { rerender } = render(<LayerCard aria-label="Card" tabs={{ label: 'Part', thin: 'Mark', wide: 'Words' }} thin="a" wide="b" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    expect(card().hasAttribute('data-tabs')).toBe(true);
    expect(card().getAttribute('data-shown')).toBe('wide');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Mark', 'Words']);
    fireEvent.click(screen.getByRole('tab', { name: 'Mark' }));
    expect(card().getAttribute('data-shown')).toBe('thin');
    expect(screen.getByRole('tab', { name: 'Mark' }).getAttribute('aria-selected')).toBe('true');
    // The tabs stand in the order of the sections.
    rerender(<LayerCard aria-label="Card" lead="wide" tabs={{ thin: 'Mark', wide: 'Words' }} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Words', 'Mark']);
    rerender(<LayerCard aria-label="Card" />);
    expect(card().hasAttribute('data-tabs')).toBe(false);
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('takes a third section, and walks the path of the three: a tab to any, the way back to the one before', () => {
    const names = { label: 'Section', thin: 'Menu', wide: 'Page', side: 'Card', back: 'Back' };
    render(<LayerCard aria-label="Card" tabs={names} show="side" thin="a" wide="b" side="c" />);
    const card = screen.getByRole('group', { name: 'Card' });
    expect(screen.getByText('c').closest('[data-part]')?.getAttribute('data-part')).toBe('side');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Menu', 'Page', 'Card']);
    expect([card.getAttribute('data-shown'), card.style.getPropertyValue('--pui-layer-at')]).toEqual(['side', '2']);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect([card.getAttribute('data-shown'), card.style.getPropertyValue('--pui-layer-at')]).toEqual(['wide', '1']);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(card.getAttribute('data-shown')).toBe('thin');
    // At the head of the path there is no way back.
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('lets its holder keep the path, and slides to the next section on a swipe', () => {
    const asked: string[] = [];
    render(<LayerCard aria-label="Card" tabs={{ thin: 'Menu', wide: 'Page', side: 'Card' }} show="wide" onShow={(p) => asked.push(p)} side="c" />);
    const card = screen.getByRole('group', { name: 'Card' });
    fireEvent.click(screen.getByRole('tab', { name: 'Menu' }));
    // The holder was asked, and has not answered: the card still shows what it was told.
    expect(asked).toEqual(['thin']);
    expect(card.getAttribute('data-shown')).toBe('wide');
    const track = pairOf(card);
    fireEvent(track, new MouseEvent('pointerdown', { bubbles: true, clientX: 200 }));
    fireEvent(track, new MouseEvent('pointerup', { bubbles: true, clientX: 100 }));
    expect(asked).toEqual(['thin', 'side']);
    fireEvent(track, new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }));
    fireEvent(track, new MouseEvent('pointerup', { bubbles: true, clientX: 120 }));
    expect(asked).toEqual(['thin', 'side']);
  });

  it('holds a sheet that is up or down', () => {
    const { rerender } = render(<LayerCard aria-label="Card" sheet="mine" />);
    const sheet = () => screen.getByText('mine');
    expect(sheet().hasAttribute('data-open')).toBe(false);
    rerender(<LayerCard aria-label="Card" sheet="mine" sheetOpen />);
    expect(sheet().hasAttribute('data-open')).toBe(true);
  });

  it('leans toward the pointer and settles when it leaves; held still, it does not lean', () => {
    const { rerender } = render(<LayerCard aria-label="Card" />);
    const card = () => screen.getByRole('group', { name: 'Card' });
    card().getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    // jsdom's pointer events carry no place, so the move is a mouse event of the pointer's name.
    const move = () => fireEvent(card(), new MouseEvent('pointermove', { bubbles: true, clientX: 200, clientY: 0 }));
    move();
    expect(card().style.getPropertyValue('--pui-layer-x')).toBe('1');
    expect(card().style.getPropertyValue('--pui-layer-y')).toBe('-1');
    fireEvent.pointerLeave(card());
    expect(card().style.getPropertyValue('--pui-layer-x')).toBe('');
    rerender(<LayerCard aria-label="Card" still />);
    move();
    expect(card().style.getPropertyValue('--pui-layer-x')).toBe('');
  });

  it('keeps any count of layers and tiers whole (a small card in a tab)', () => {
    render(<LayerCard aria-label="Card" layers={16} tiers={2} still />);
    const card = screen.getByRole('group', { name: 'Card' });
    expect(layersIn(deckOf(card))).toHaveLength(8);
    expect(layersIn(pairOf(card).firstElementChild as HTMLElement)).toHaveLength(8);
  });
});
