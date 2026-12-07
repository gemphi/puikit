import React from 'react';
import { apiGet, hasApi } from './api';
import { appBase } from './data';

/**
 * Screens as data: an app that has them (registry `screens`) draws them from files of its own, read here and nowhere
 * else, and the kit's one renderer (screen-box.tsx, screen-draw.tsx) knows parts, never screens.
 *   data/screen.tsv         one part a line: screen, row, place, part, value, go
 *   data/screen-record.tsv  the records its lists show and its flows step through: kind, name, note, go, then any more
 *                           fields as key=value
 *   data/screen-deed.tsv    what a press does before it moves on: screen, go, deed (screen-deed.ts)
 *   data/screen-source.tsv  the kinds whose records, for one signed in, are Phiora's: kind, Phiora's kind, how many,
 *                           go, then each field as key=<words with {field} filled from Phiora's record>
 * The rules are the plain-blue board's (its README): a list repeats `row:<kind>` once a record, `{field}` is filled from
 * the record, a `step` part names a flow (a kind whose records are its steps, in order), `<screen>@<mode>` is a screen's
 * version for a layout mode, a go is a screen, `back`, `mode:<mode>`, `surface:<surface>` or `mark:<field>`, and parts
 * that share a row name are one region. `mark:<field>` is a press that marks the record it stands on and, pressed
 * again, unmarks it (a like, a follow): a field that is a number moves by one while it is marked. On a screen about a
 * record, not a list's row, it names the kind too: `mark:<kind>.<field>`.
 */
export type Part = { screen: string; row: string; place: string; part: string; value: string; go: string };
export type Rec = { kind: string; name: string; note: string; go: string } & Record<string, string>;
export type Deed = { screen: string; go: string; deed: string };
type Source = { kind: string; tree: string; n: string; go: string; fields: Record<string, string> };
export type Screens = { parts: Part[]; records: Rec[]; deeds: Deed[] };

/** The layout modes and surfaces a person picks (You, Layout and Surface); the first of each is the default. */
export const MODES = ['mobile', 'spatial', 'desktop'] as const;
export const SURFACES = ['gradient', 'filled'] as const;

/** A tab-separated file's lines, its # notes and blank lines left out; `-` is the word for nothing. */
const lines = (text: string) => text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));
/** Fields written key=value. */
const keyed = (more: string[]) => Object.fromEntries(more.filter((m) => m.includes('=')).map((m) => [m.slice(0, m.indexOf('=')), m.slice(m.indexOf('=') + 1)]));

export const readScreens = (screen: string, record: string, deed: string): Screens => ({
  parts: lines(screen).map(([s, row, place, part, value, go]) => ({ screen: s, row, place, part, value, go })),
  records: lines(record).map(([kind, name, note, go, ...more]) => ({ ...keyed(more), kind, name, note, go })),
  deeds: lines(deed).map(([s, go, d]) => ({ screen: s, go, deed: d })),
});
const readSources = (text: string): Source[] => lines(text).map(([kind, tree, n, go, ...more]) => ({ kind, tree, n, go, fields: keyed(more) }));

/** Words with `{field}` filled from a record; `{field:1}` is the field's first letter. A field it lacks is empty. */
const filled = (words: string, from: Record<string, unknown>) => words.replace(/\{(\w+)(?::(\d+))?\}/g, (_, k: string, n?: string) => {
  const v = from[k] == null ? '' : String(from[k]);
  return n ? v.slice(0, Number(n)).toUpperCase() : v;
});

const text = (file: string) => fetch(appBase() + 'data/' + file).then((r) => (r.ok ? r.text() : ''), () => '');
const loaded = new Map<string, Promise<Screens>>();
/** An app's screens, read once; a read that brought none is not kept, so the next one asks again. */
export const loadScreens = (app: string) => loaded.get(app) ?? loaded.set(app, Promise.all(['screen.tsv', 'screen-record.tsv', 'screen-deed.tsv'].map(text)).then(([s, r, d]) => {
  const got = readScreens(s, r, d);
  if (!got.parts.length) loaded.delete(app);
  return got;
})).get(app)!;

/** For one signed in, the kinds Phiora keeps stand in its records for the file's: a kind it gives none of keeps the
 *  file's own. Phiora gives a visitor none of them. */
const fromPhiora = async (s: Screens): Promise<Screens> => {
  if (!hasApi) return s;
  const sources = readSources(await text('screen-source.tsv'));
  const got = await Promise.all(sources.map(async (src) => {
    const rows = (await apiGet<{ rows: Record<string, unknown>[] }>(`/tree/rows?kind=${encodeURIComponent(src.tree)}&n=${src.n}`).catch(() => null))?.rows ?? [];
    const records = rows.map((row) => ({ kind: src.kind, name: '', note: '', go: src.go, id: String(row.id ?? ''), ...Object.fromEntries(Object.entries(src.fields).map(([k, w]) => [k, filled(w, row)])) }) as Rec);
    return { kind: src.kind, records };
  }));
  const theirs = got.filter((g) => g.records.length);
  if (!theirs.length) return s;
  const kinds = new Set(theirs.map((g) => g.kind));
  return { ...s, records: [...s.records.filter((r) => !kinds.has(r.kind)), ...theirs.flatMap((g) => g.records)] };
};

/** An app's screens once they are in, with Phiora's records for one signed in; null for an app without them. */
export const useScreens = (app: string, on: boolean, signedIn: boolean) => {
  const [screens, setScreens] = React.useState<Screens | null>(null);
  React.useEffect(() => {
    if (!on) return;
    void loadScreens(app).then(async (s) => {
      if (!s.parts.length) return;
      setScreens(s);
      if (signedIn) setScreens(await fromPhiora(s));
    });
  }, [app, on, signedIn]);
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
/** A flow's heading: the name of the `flow` record whose go is the flow's kind. */
export const flowHead = (s: Screens, flow: string) => s.records.find((r) => r.kind === 'flow' && r.go === flow)?.name ?? '';
/** A record's fields put into words: `{name}` is the row's own record's (a list's), and `{kind.field}` is the record
 *  the screen is about (`about`: the one open, `me` the person signed in). Without a record a `{name}` stands. */
export const fill = (words: string, rec?: Rec, about?: (kind: string) => Rec | undefined) => words
  .replace(/\{(\w+)\.(\w+)\}/g, (_, kind: string, k: string) => about?.(kind)?.[k] ?? '')
  .replace(/\{(\w+)\}/g, (m, k: string) => (rec ? rec[k] ?? '' : m));
/** A screen's parts by row, the rows in the order they are first named: parts that share a row name are one region. */
export const rowsOf = (parts: Part[]) => [...new Set(parts.map((p) => p.row))].map((name) => ({ name, parts: parts.filter((p) => p.row === name) }));
export const partsOf = (s: Screens, screen: string) => s.parts.filter((p) => p.screen === screen);
/** A screen with the brand on it is a cover: the lunch box shut. */
export const isCover = (s: Screens, screen: string) => s.parts.some((p) => p.screen === screen && p.part === 'logo');

/** What a go is: nothing, back, a mode or a surface picked, a file to open, a record marked, or a screen. */
export type Go = { to: 'none' } | { to: 'back' } | { to: 'mode' | 'surface' | 'link' | 'mark'; value: string } | { to: 'screen'; value: string };
export const goOf = (go: string): Go => {
  if (!go || go === '-') return { to: 'none' };
  if (go === 'back') return { to: 'back' };
  const at = go.indexOf(':');
  const [form, value] = at < 0 ? [go, undefined] : [go.slice(0, at), go.slice(at + 1)];
  if (value !== undefined && (form === 'mode' || form === 'surface' || form === 'link' || form === 'mark')) return { to: form, value };
  return { to: 'screen', value: go };
};

/** MARKS: what one person marked while the screens are open (a like, a follow), by record and field. A record is told
 *  by Phiora's id, else by its own words. */
export type Marks = Record<string, boolean>;
/** What a mark names: `<field>` of the record the press stands on (no kind), or `<kind>.<field>` of the one the screen
 *  is about. */
export const markOf = (value: string) => {
  const dot = value.indexOf('.');
  return dot < 0 ? { kind: '', field: value } : { kind: value.slice(0, dot), field: value.slice(dot + 1) };
};
export const markKey = (rec: Rec, field: string) => (rec.id || [rec.kind, rec.name, rec.note, rec.text ?? ''].join('|')) + '#' + field;
/** A record as the person sees it: each field they marked, where it is a number, one more. */
export const seen = (rec: Rec, marks: Marks): Rec => {
  const mine = Object.keys(rec).filter((k) => marks[markKey(rec, k)] && /^\d+$/.test(rec[k]));
  return mine.length ? { ...rec, ...Object.fromEntries(mine.map((k) => [k, String(Number(rec[k]) + 1)])) } : rec;
};
/** A picture a part's value names (an art reference, by how its name ends), which a media or a reel part shows. */
export const isPicture = (value: string) => /\.(webp|png|jpe?g|avif|gif|svg)$/i.test(value);
