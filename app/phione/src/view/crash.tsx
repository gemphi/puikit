import React, { useCallback, useState } from 'react';
import { Button, Stack, Text } from '@pui/components';
import { apiGet } from '@phi-kit/api';
import { useMe } from '@phi-kit/auth';
import words from './crash.json';
import { usePoll, type ConsoleView } from './part';

/** A crash report as Phione keeps it (phione data/crash.tsv names its words), with who sent it, added by Phiora. */
type Report = { app?: string; version?: string; system?: string; what?: string; where?: string; steps?: string[]; kept?: string; at?: string; who?: { id?: string; handle?: string; name?: string; guest?: boolean } };
type Day = { day: string; count: number; days: string[]; report: Report[] };

const say = (line: string, fill: Record<string, string | number>) => Object.entries(fill).reduce((s, [k, v]) => s.replace('{' + k + '}', String(v)), line);
const when = (r: Report) => <Text as="span" size="sm" numeric>{r.kept ? new Date(r.kept).toLocaleTimeString() : ''}</Text>;
const app = (r: Report) => (
  <Stack direction="column" gap={0}>
    <Text as="span" size="sm">{[r.app, r.version].filter(Boolean).join(' ')}</Text>
    <Text as="span" size="xs" intent="muted">{r.system ?? ''}</Text>
  </Stack>);
const what = (r: Report) => (
  <Stack direction="column" gap={0}>
    <Text as="span" size="sm">{r.what ?? ''}</Text>
    <Text as="span" size="xs" intent="muted">{r.where ?? ''}</Text>
  </Stack>);
const who = (r: Report) => <Text as="span" size="sm">{r.who?.guest || !r.who?.handle ? words.guest : '@' + r.who.handle}</Text>;
const steps = (r: Report) => <Text as="span" size="xs" intent="muted">{(r.steps ?? []).slice(-words.steps).join(words.between)}</Text>;

/**
 * Crashes: what made an app close by itself, a day at a time, the newest first. The days that have reports are a row of
 * choices at the head; each report says when, which app and version on what system, what broke and where, who it was,
 * and their last steps. Only an administrator of Phiora sees it; the reports are Phione's.
 */
export const useCrashView = (): ConsoleView => {
  const me = useMe();
  const [day, setDay] = useState<string>();
  const [data, setData] = useState<Day>();
  const admin = !!me?.admin;
  const read = useCallback(() => apiGet<Day>('/crash' + (day ? '?day=' + encodeURIComponent(day) : '')).then((d) => d && setData(d)), [day]);
  usePoll(admin, read, 30000);
  if (!admin) return { title: words.title, sub: words.sub, noteList: [{ text: words.denied, intent: 'warning' }], blocks: [] };
  const shown = data?.day ?? day ?? '';
  const reports = data?.report ?? [];
  return {
    title: words.title,
    sub: words.sub,
    action: (
      <Stack direction="row" gap={1} align="center" wrap>
        {(data?.days ?? []).slice(0, 7).map((d) => (
          <Button key={d} size="sm" variant={d === shown ? 'primary' : 'outline'} onClick={() => setDay(d)}>{d}</Button>))}
      </Stack>),
    noteList: [{ text: reports.length ? say(words.count, { count: data?.count ?? reports.length, day: shown }) : say(words.none, { day: shown }), intent: reports.length ? 'warning' : 'secondary' }],
    blocks: reports.length ? [
      { kind: 'table', title: words.table, cols: [words.col.when, words.col.app, words.col.what, words.col.who, words.col.steps],
        rows: reports.map((r) => [when(r), app(r), what(r), who(r), steps(r)]) },
    ] : [],
  };
};

