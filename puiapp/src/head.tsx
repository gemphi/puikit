import React from 'react';
import { Button, Stack } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { Moon, Settings, Sun } from 'lucide-react';
import W from './head.json';

/** The tools at the header's right end of every app, before the account: light or dark at a press, and Settings.
 *  Their words are head.json's. */
export const HeadTools: React.FC<{ go: (view: string) => void }> = ({ go }) => {
  const { isDark, setTheme } = usePuiTheme();
  const next = isDark ? W.light : W.dark;
  return (
    <Stack direction="row" gap={1} align="center">
      <Button variant="glass" iconLeft={isDark ? Sun : Moon} aria-label={next} title={next} onClick={() => setTheme(isDark ? 'light' : 'dark')} />
      <Button variant="glass" iconLeft={Settings} aria-label={W.settings} title={W.settings} onClick={() => go('_settings')} />
    </Stack>
  );
};
