import React, { useLayoutEffect, useRef, useState } from 'react';
import { usePuiTheme } from '../../../providers/PuiProvider';
import { cn } from '../../../utils/cn';
import { Box } from '../../layout/Box';
import styles from './styles.module.scss';

/** The devices a screen is shown on, each at its own width and height in CSS pixels. */
export const SCREEN_DEVICES = { phone: [390, 844], tablet: [820, 1180], desktop: [1440, 900] } as const;
export type ScreenDevice = keyof typeof SCREEN_DEVICES;

export type ScreenProps = {
  /** The page shown: an address of this same site, so it wears the same theme. */
  src: string;
  device?: ScreenDevice;
  /** Read out for it (the page is only shown, never used). */
  label: string;
  /** What shows in its place where a screen cannot be (inside another screen, so the site never nests without end). */
  fallback?: React.ReactNode;
  className?: string;
};

/** Inside a screen: a page shown in a frame of this site. */
const framed = () => { try { return window.self !== window.top; } catch { return true; } };

/**
 * Screen: the site rendered inside itself. The page at `src` opens at a real device's size (a phone, a tablet, a desk)
 * in a frame scaled to the width it is given, so every rule for that size applies as it would on the device, and it
 * is drawn by the very components the page uses. It wears the theme that is on (the same site keeps the same choices)
 * and opens again when the theme changes. It is a picture to look at: nothing in it can be pressed. Inside another
 * screen it shows its `fallback` instead.
 */
export const Screen = ({ src, device = 'desktop', label, fallback = null, className }: ScreenProps) => {
  const [w, h] = SCREEN_DEVICES[device];
  const box = useRef<HTMLElement | null>(null);
  const [scale, setScale] = useState(0);
  // Shown once its page has drawn: a page that is still opening is no white box.
  const [shown, setShown] = useState(false);
  const { paletteId, theme, themeStyle, gradientLevel } = usePuiTheme();
  const look = [typeof paletteId === 'string' ? paletteId : '', theme, themeStyle, gradientLevel].join('/');
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const fit = () => setScale(el.clientWidth / w);
    fit();
    const seen = new ResizeObserver(fit); seen.observe(el);
    return () => seen.disconnect();
  }, [w]);
  if (framed()) return <>{fallback}</>;
  return (
    <Box ref={box} as="span" className={cn(styles.screen, styles[device], className)} style={{ aspectRatio: `${w} / ${h}` } as React.CSSProperties} role="img" aria-label={label}>
      {scale > 0 ? (
        <iframe key={look} className={styles.page} src={src} title={label} loading="lazy" tabIndex={-1} aria-hidden="true"
          onLoad={() => setShown(true)} style={{ width: w, height: h, transform: `scale(${scale})`, opacity: shown ? 1 : 0 }} />
      ) : null}
    </Box>
  );
};
