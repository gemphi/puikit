import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FileCard } from './index';

describe('FileCard', () => {
  it('says the file\'s name and size and downloads it under its own name', () => {
    render(<FileCard name="plan.pdf" size="2.4 MB" href="/room/a/media/x?download" download="Download" />);
    expect(screen.getByText('plan.pdf')).toBeTruthy();
    expect(screen.getByText('2.4 MB')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Download plan.pdf' });
    expect(link.getAttribute('href')).toBe('/room/a/media/x?download');
    expect(link.getAttribute('download')).toBe('plan.pdf');
  });

  it('leaves the size out where none is known', () => {
    const { container } = render(<FileCard name="notes.txt" href="/n" download="Download" />);
    expect(container.textContent).toBe('notes.txt');
  });
});
