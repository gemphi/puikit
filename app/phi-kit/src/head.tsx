import React from 'react';
import { Button, Stack } from '@pui/components';
import { usePuiTheme } from '@pui/providers';
import W from './head.json';
import { iconOf } from './icons';

/** The house marks this part draws (icons.tsx). */
const Moon = iconOf('moon'), Search = iconOf('search'), Settings = iconOf('settings'), Sun = iconOf('sun');

/** The tools at the header's right end of every app, before the account: light or dark at a press, Settings, and
 *  the search, which stands last so it is beside the person - a press opens finding people, and nobody is left with
 *  no way onward. Their words are head.json's. */
export const HeadTools: React.FC<{ go: (view: string) => void }> = ({ go }) => {
  const { isDark, setTheme } = usePuiTheme();
  const next = isDark ? W.light : W.dark;
  return (
    <Stack direction="row" gap={1} align="center">
      <Button variant="glass" iconLeft={isDark ? Sun : Moon} aria-label={next} title={next} onClick={() => setTheme(isDark ? 'light' : 'dark')} />
      <Button variant="glass" iconLeft={Settings} aria-label={W.settings} title={W.settings} onClick={() => go('_settings')} />
      <Button variant="glass" iconLeft={Search} aria-label={W.search} title={W.search} onClick={() => go('_people')} />
    </Stack>
  );
};
