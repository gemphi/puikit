import { Box, drawGrounds, Stack, Text, Title } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import React from 'react';
import { createPortal } from 'react-dom';
import { pathOf } from '../address';
import type { Block } from '../data';
import { colourOf } from './layercard';
import s from './layershot.module.scss';

type Var = React.CSSProperties & Record<`--${string}`, string | undefined>;

/**
 * `{ "kind": "layershot", "heading", "subtitle", "wear", "view", "state" }`: a store's picture of the app, made of
 * the app itself. Over the whole window: a ground of the theme `wear` names (drawn as SVG by phisvg), the heading and its line, and under them
 * a phone showing the page `view` of this app as a phone draws it, in the state its address says (`state`, the words
 * after the ?). Nothing in it is drawn by hand or pasted in: the phone's screen is the running page. Picture it at
 * the size the store asks (a phone's: 9 to 16), one page a picture.
 */
export const LayerShot: React.FC<{ b: Block }> = ({ b }) => {
  const { isDark } = usePuiTheme();
  const ground = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => { if (ground.current) drawGrounds(ground.current, 'shot', 'var(--shot-colour, var(--phi-color-primary))', 'var(--shot-far)'); }, [b.wear, isDark]);
  const shot = (
    <Box ref={ground} className={s.shot} style={{ '--shot-colour': colourOf(b.wear ?? '', isDark) } as Var}>
      <Stack direction="column" gap={2} align="center" className={s.head}>
        <Title level={1} className={s.title}>{b.heading}</Title>
        {b.subtitle ? <Text as="span" size="inherit" intent="inherit" align="center" className={s.line}>{b.subtitle}</Text> : null}
      </Stack>
      <Box className={s.phone}>
        <Box as="iframe" className={s.screen} src={pathOf(b.view ?? '') + (b.state ? '?' + b.state : '')} title={b.heading} />
      </Box>
    </Box>);
  return typeof document !== 'undefined' ? createPortal(shot, document.body) : shot;
};
