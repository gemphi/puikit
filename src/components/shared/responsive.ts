import React from 'react';

export type Breakpoint = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/**
 * A HAND'S WIDTH. The one number the kit calls a phone, so no component picks
 * its own: the same 760px the stepped form's narrow rules already use. Parts
 * that only change their looks say it in a media query; a part that changes
 * what it draws (a long form becoming tabs) has to know it in script, and asks
 * here.
 */
export const PHONE_WIDTH = 760;

/** Whether the window is a hand's width or less. False where there is no window (a server render), so the full
 *  layout is what gets sent and the phone's shape arrives on the first paint in the browser. */
export const useNarrow = (): boolean => {
  const query = `(max-width: ${PHONE_WIDTH}px)`;
  const subscribe = React.useCallback((changed: () => void) => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
    const media = window.matchMedia(query);
    media.addEventListener('change', changed);
    return () => media.removeEventListener('change', changed);
  }, [query]);
  const read = React.useCallback(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    [query],
  );
  return React.useSyncExternalStore(subscribe, read, () => false);
};
export type ResponsiveValue<T> = T | Partial<Record<Breakpoint, T>>;

export const RESPONSIVE_BREAKPOINTS: Breakpoint[] = ['xs', 'sm', 'md', 'lg', 'xl'];

type ResponsiveRecord<T> = Partial<Record<Breakpoint, T>>;

function isResponsiveRecord<T>(value: ResponsiveValue<T>): value is ResponsiveRecord<T> {
  return typeof value === 'object' && value !== null;
}

export function responsiveCSSVars<T>(
  name: string,
  value: ResponsiveValue<T> | undefined,
  serialize: (value: T) => string = String,
): React.CSSProperties {
  const vars: Record<string, string> = {};

  if (value === undefined) {
    return vars as React.CSSProperties;
  }

  if (!isResponsiveRecord(value)) {
    vars[`--${name}`] = serialize(value);
    return vars as React.CSSProperties;
  }

  for (const breakpoint of RESPONSIVE_BREAKPOINTS) {
    const breakpointValue = value[breakpoint];
    if (breakpointValue !== undefined) {
      const suffix = breakpoint === 'xs' ? '' : `-${breakpoint}`;
      vars[`--${name}${suffix}`] = serialize(breakpointValue);
    }
  }

  return vars as React.CSSProperties;
}
