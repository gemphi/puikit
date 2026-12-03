import React, { useEffect, useState } from 'react';
import { Button, Stack, Text } from '@pui/components';
import { apiGet, apiSend } from '@phi-kit/api';
import words from './review.json';
import type { ConsoleView } from './part';

/** A request to join as the review link shows it (phiora-server/src/access.mjs). */
type Request = { name?: string; handle?: string; email?: string; note?: string; at?: number; state: string };

const say = (line: string, fill: Record<string, string>) => Object.entries(fill).reduce((s, [k, v]) => s.split('{' + k + '}').join(v), line);
const keyOf = () => (window.location.hash.match(/^#\/?review\/([\w-]+)/) ?? window.location.pathname.match(/\/review\/([\w-]+)/))?.[1] ?? '';

/**
 * Review: the page the house's letter links to (one.phiogy.com/review/<key>; the `#/review` of a letter mailed
 * before this still lands). The key in the link is the right to
 * decide, so no sign-in is asked: it shows who asks to join, and Approve (an invitation code is mailed to them) or
 * Reject (they are told nothing). A key works once, and runs out.
 */
export const useReviewView = (): ConsoleView => {
  const key = keyOf();
  const [asked, setAsked] = useState<Request | null>();
  const [done, setDone] = useState('');
  useEffect(() => { void apiGet<Request>('/access/review/' + key).then((r) => setAsked(r ?? null)); }, [key]);
  const decide = (decision: 'approve' | 'reject') => void apiSend<Request>('POST', '/access/review', { token: key, decision }).then((r) => setDone(r.ok ? words.done[decision] : words.gone));
  if (asked === undefined) return { title: words.title, blocks: [] };
  if (asked === null) return { title: words.title, noteList: [{ text: words.gone, intent: 'warning' }], blocks: [] };
  const who = asked.name || asked.handle || asked.email || '';
  return {
    title: words.title,
    sub: say(words.sub, { who }),
    noteList: done ? [{ text: say(done, { who }), intent: 'secondary' }] : [],
    blocks: [{ kind: 'table', title: words.table, cols: [words.col.who, words.col.email, words.col.when, words.col.note], rows: [[
      <Text key="w" as="span" size="sm">{[asked.name, asked.handle && '@' + asked.handle].filter(Boolean).join(' · ')}</Text>,
      <Text key="e" as="span" size="sm">{asked.email ?? ''}</Text>,
      <Text key="t" as="span" size="sm" numeric>{asked.at ? new Date(asked.at).toLocaleString() : ''}</Text>,
      <Text key="n" as="span" size="sm">{asked.note ?? ''}</Text>,
    ]] }],
    action: done ? undefined : (
      <Stack direction="row" gap={1}>
        <Button size="sm" variant="primary" onClick={() => decide('approve')}>{words.approve}</Button>
        <Button size="sm" variant="outline" onClick={() => decide('reject')}>{words.reject}</Button>
      </Stack>),
  };
};
