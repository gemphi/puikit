import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Clip } from './index';

describe('Clip', () => {
  it('stands for a video by its poster, with the play mark over it', () => {
    render(<Clip src="/v.mp4" poster="/v.jpg" label="Lora's video" />);
    const clip = screen.getByRole('img', { name: "Lora's video" });
    expect(clip.querySelector('img')?.getAttribute('src')).toBe('/v.jpg');
    expect(clip.querySelector('video')).toBeNull();
    expect(clip.querySelector('svg')).toBeTruthy();
  });

  it('shows the video\'s own first frame where it has no poster, silent and unread aloud', () => {
    render(<Clip src="/v.mp4" label="Kairo's video" />);
    const video = screen.getByRole('img', { name: "Kairo's video" }).querySelector('video');
    expect(video?.getAttribute('src')).toBe('/v.mp4');
    expect(video?.muted).toBe(true);
    expect(video?.getAttribute('aria-hidden')).toBe('true');
  });
});
