import React from 'react';
import { appBase } from './data';

/**
 * Screens as data: an app that has them (registry `screens`) draws them from three files of its own, read here and
 * nowhere else, and the kit's one renderer (screen-box.tsx) knows parts, never screens.
 *   data/screen.tsv         one part a line: screen, row, place, part, value, go
 *   data/screen-record.tsv  the records its lists show and its flows step through: kind, name, note, go
 *   data/screen-deed.tsv    what a press does before it moves on: screen, go, deed (screen-deed.ts)
 * The rules are the plain-blue board's: a list repeats `row:<kind>` once a record, `{field}` is filled from the record,
 * a `step` part names a flow (a kind whose records are its steps, in order), `<screen>@<mode>` is a screen's version
 * for a layout mode, and a go is a screen, `back`, `mode:<mode>` or `surface:<surface>`.
 */
export type Part = { screen: string; row: string; place: string; part: string; value: string; go: string };
export type Rec = { kind: string; name: string; note: string; go: string } & Record<string, string>;
export type Deed = { screen: string; go: string; deed: string };
export type Screens = { parts: Part[]; records: Rec[]; deeds: Deed[] };

/** The layout modes and surfaces a person picks (You, Layout and Surface); the first of each is the default. */
export const MODES = ['mobile', 'spatial', 'desktop'] as const;
export const SURFACES = ['gradient', 'filled'] as const;
export type Mode = (typeof MODES)[number];

/** A tab-separated file's lines, its # notes and blank lines left out. */
const lines = (text: string) => text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));

export const readScreens = (screen: string, record: string, deed: string): Screens => ({
  parts: lines(screen).map(([s, row, place, part, value, go]) => ({ screen: s, row, place, part, value, go })),
  records: lines(record).map(([kind, name, note, go]) => ({ kind, name, note, go })),
  deeds: lines(deed).map(([s, go, d]) => ({ screen: s, go, deed: d })),
});

const text = (file: string) => fetch(appBase() + 'data/' + file).then((r) => (r.ok ? r.text() : ''), () => '');
const loaded = new Map<string, Promise<Screens>>();
/** An app's screens, read once. */
export const loadScreens = (app: string) => loaded.get(app) ?? loaded.set(app, Promise.all(['screen.tsv', 'screen-record.tsv', 'screen-deed.tsv'].map(text)).then(([s, r, d]) => readScreens(s, r, d))).get(app)!;
/** An app's screens once they are in; null for an app without them, and until they are. */
export const useScreens = (app: string, on: boolean) => {
  const [screens, setScreens] = React.useState<Screens | null>(null);
  React.useEffect(() => { if (on) void loadScreens(app).then((s) => setScreens(s.parts.length ? s : null)); }, [app, on]);
  return on ? screens : null;
};

/** Whether the rows name a screen (one a person can be at: no row template, no mode version). */
export const isScreen = (s: Screens, name: string) => !!name && !name.startsWith('row:') && !name.includes('@') && s.parts.some((p) => p.screen === name);
/** The screens in the order the rows first name them (the board's order). */
export const screenNames = (s: Screens) => [...new Set(s.parts.map((p) => p.screen))].filter((n) => isScreen(s, n));
/** A screen's version for a mode (`<screen>@<mode>`), else the one version. */
export const version = (s: Screens, screen: string, mode: string) => (s.parts.some((p) => p.screen === screen + '@' + mode) ? screen + '@' + mode : screen);
/** The flow a screen is a step of: the value of its `step` part. */
export const flowOf = (s: Screens, screen: string) => s.parts.find((p) => p.screen === screen && p.part === 'step')?.value;
/** A flow's steps, in order: the records of its kind. */
export const stepsOf = (s: Screens, flow: string) => s.records.filter((r) => r.kind === flow);
/** Which step of its flow a screen is, from 0; -1 when it is none. */
export const stepAt = (s: Screens, flow: string, screen: string) => stepsOf(s, flow).findIndex((r) => r.go === screen.split('@')[0]);
/** A record's fields put into words: `{name}` becomes the record's name. Without a record the words stand. */
export const fill = (words: string, rec?: Rec) => (rec ? words.replace(/\{(\w+)\}/g, (_, k: string) => rec[k] ?? '') : words);
/** A screen's parts in one row, the rows in the order they are first named. */
export const rowsOf = (s: Screens, screen: string) => {
  const mine = s.parts.filter((p) => p.screen === screen);
  return [...new Set(mine.map((p) => p.row))].map((name) => ({ name, parts: mine.filter((p) => p.row === name) }));
};
/** A screen with the brand on it is a cover: the lunch box shut. */
export const isCover = (s: Screens, screen: string) => s.parts.some((p) => p.screen === screen && p.part === 'logo');

/** What a go is: nothing, back, a mode or a surface picked, or a screen. */
export type Go = { to: 'none' } | { to: 'back' } | { to: 'mode'; value: string } | { to: 'surface'; value: string } | { to: 'screen'; value: string };
export const goOf = (go: string): Go => {
  if (!go || go === '-') return { to: 'none' };
  if (go === 'back') return { to: 'back' };
  const [form, value] = go.split(':');
  if (value !== undefined && (form === 'mode' || form === 'surface')) return { to: form, value };
  return { to: 'screen', value: go };
};
