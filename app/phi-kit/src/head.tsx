import React from 'react';
import { Button, Stack } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import { Moon, Search, Settings, Sun } from 'lucide-react';
import W from './head.json';
import { locked } from './plain';

/** The tools at the header's right end of every app, before the account: light or dark at a press, Settings, and
 *  the search, which stands last so it is beside the person - a press opens finding people, and nobody is left with
 *  no way onward. Their words are head.json's. */
export const HeadTools: React.FC<{ go: (view: string) => void }> = ({ go }) => {
  const { isDark, setTheme } = usePuiTheme();
  const next = isDark ? W.light : W.dark;
  return (
    <Stack direction="row" gap={1} align="center">
      {/* A locked app (plain.ts) follows the system's light and dark: no switch of its own. */}
      {locked() ? null : <Button variant="glass" iconLeft={isDark ? Sun : Moon} aria-label={next} title={next} onClick={() => setTheme(isDark ? 'light' : 'dark')} />}
      <Button variant="glass" iconLeft={Settings} aria-label={W.settings} title={W.settings} onClick={() => go('_settings')} />
      <Button variant="glass" iconLeft={Search} aria-label={W.search} title={W.search} onClick={() => go('_people')} />
    </Stack>
  );
};
