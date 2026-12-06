import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Paperclip } from 'lucide-react';
import { FilePick } from './index';

const pick = (props: Partial<React.ComponentProps<typeof FilePick>> = {}) => {
  const onPick = vi.fn();
  const { container } = render(<FilePick onPick={onPick} label="Share a file" icon={Paperclip} multiple {...props} />);
  return { onPick, field: container.querySelector('input[type=file]') as HTMLInputElement };
};

describe('FilePick', () => {
  it('opens the system\'s chooser from its button', () => {
    const { field } = pick();
    const click = vi.spyOn(field, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Share a file' }));
    expect(click).toHaveBeenCalledOnce();
  });

  it('hands over the files chosen, and nothing when the chooser is put away', () => {
    const { onPick, field } = pick();
    const one = new File(['a'], 'a.png', { type: 'image/png' }); const two = new File(['b'], 'b.pdf', { type: 'application/pdf' });
    fireEvent.change(field, { target: { files: [one, two] } });
    expect(onPick).toHaveBeenCalledWith([one, two]);
    fireEvent.change(field, { target: { files: [] } });
    expect(onPick).toHaveBeenCalledOnce();
  });

  it('keeps its field out of the reading order and passes on what it accepts', () => {
    const { field } = pick({ accept: 'image/*,video/*' });
    expect(field.tabIndex).toBe(-1);
    expect(field.getAttribute('aria-hidden')).toBe('true');
    expect(field.accept).toBe('image/*,video/*');
    expect(field.multiple).toBe(true);
  });
});
