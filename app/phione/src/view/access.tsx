import React, { useCallback, useState } from 'react';
import { Avatar, Button, Input, Stack, Tag, Text } from '@pui/components';
import { apiGet, apiSend } from '@phi-kit/api';
import { useMe } from '@phi-kit/auth';
import words from './access.json';
import { usePoll, type ConsoleView } from './part';

/** A person as Phiora keeps their standing (phiora-server/src/access.mjs). */
type Person = { id: string; name?: string; handle?: string | null; email?: string | null; state: 'asked' | 'invited' | 'in' | 'refused'; at: number; by?: string; via?: string; note?: string };
type Invite = { who: string; by: string; at: number; used?: { id: string; at: number } };
type People = { people: Person[]; invites: Invite[]; lottery?: { next: number; count: number }; log: { at: number; who: string; what: string; person?: string }[] };

const say = (line: string, fill: Record<string, string>) => Object.entries(fill).reduce((s, [k, v]) => s.replace('{' + k + '}', v), line);
const when = (at: number) => <Text as="span" size="sm" numeric>{new Date(at).toLocaleString()}</Text>;
const who = (p: Person) => (
  <Stack direction="row" gap={2} align="center">
    <Avatar size="sm" seed={p.id} initials={(p.name || p.handle || '?').slice(0, 1).toUpperCase()} />
    <Stack direction="column" gap={0}><Text as="span" size="sm" weight="semibold">{p.name || p.handle}</Text><Text as="span" size="xs" intent="muted">{[p.handle && '@' + p.handle, p.email].filter(Boolean).join(' · ')}</Text></Stack>
  </Stack>
);

/**
 * Access: who is in Phiegg. The people asking to join, each let in or not with one press; an invitation by handle or
 * email (an account already there is in at once); the people let in and not; the invitations; and what happened. Only
 * an administrator of Phiora sees it; the rules and the download they open are Phiora's.
 */
export const useAccessView = (): ConsoleView => {
  const me = useMe();
  const [data, setData] = useState<People>();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const admin = !!me?.admin;
  const read = useCallback(() => apiGet<People>('/access/people').then((d) => d && setData(d)), []);
  usePoll(admin, read, 15000);
  const decide = (p: Person, state: 'in' | 'refused') => void apiSend('POST', '/access/decide', { id: p.id, state }).then(read);
  const draw = () => void apiSend<{ drawn: number }>('POST', '/access/draw').then((r) => { setNote(say(words.lottery.drawn, { n: String(r.ok ? r.body.drawn : 0) })); void read(); });
  const invite = () => {
    const target = name.trim(); if (!target) return;
    void apiSend<{ in: boolean }>('POST', '/access/invite', { who: target }).then((r) => { setNote(say(r.ok && r.body.in ? words.invite.doneIn : words.invite.done, { who: target })); setName(''); void read(); });
  };
  if (!admin) return { title: words.title, sub: words.sub, noteList: [{ text: words.denied, intent: 'warning' }], blocks: [] };
  const people = data?.people ?? [];
  const asked = people.filter((p) => p.state === 'asked');
  const decided = people.filter((p) => p.state !== 'asked');
  const stand = (p: Person) => <Tag size="sm" minimal round intent={p.state === 'in' ? 'success' : p.state === 'refused' ? 'error' : 'warning'}>{words.state[p.state]}{p.via ? ' · ' + (words.via as Record<string, string>)[p.via] : ''}</Tag>;
  return {
    title: words.title,
    sub: words.sub,
    action: (
      <Stack direction="row" gap={1} align="center">
        <Input value={name} placeholder={words.invite.placeholder} aria-label={words.invite.placeholder} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && invite()} />
        <Button size="sm" variant="primary" onClick={invite}>{words.invite.button}</Button>
        <Button size="sm" variant="outline" onClick={draw}>{words.lottery.draw}</Button>
      </Stack>),
    noteList: [...(data?.lottery ? [{ text: say(words.lottery.next, { date: new Date(data.lottery.next).toLocaleString(), count: String(data.lottery.count) }), intent: 'secondary' as const }] : []), ...(note ? [{ text: note, intent: 'secondary' as const }] : [])],
    blocks: [
      { kind: 'table', title: words.asked.title, cols: [words.col.person, words.col.when, words.col.note, ''],
        rows: asked.length ? asked.map((p) => [who(p), when(p.at), <Text key="n" as="span" size="sm">{p.note || ''}</Text>,
          <Stack key="a" direction="row" gap={1}><Button size="sm" variant="primary" onClick={() => decide(p, 'in')}>{words.action.in}</Button><Button size="sm" variant="outline" onClick={() => decide(p, 'refused')}>{words.action.refuse}</Button></Stack>])
          : [[words.asked.empty, '', '', '']] },
      { kind: 'table', title: words.decided.title, cols: [words.col.person, words.col.state, words.col.when, words.col.by, ''],
        rows: decided.map((p) => [who(p), stand(p), when(p.at), <Text key="b" as="span" size="sm">{p.by || ''}</Text>,
          p.state === 'refused' ? <Button key="g" size="sm" variant="outline" onClick={() => decide(p, 'in')}>{words.action.again}</Button> : <Button key="r" size="sm" variant="ghost" onClick={() => decide(p, 'refused')}>{words.action.refuse}</Button>]) },
      { kind: 'table', title: words.invites.title, cols: [words.col.who, words.col.by, words.col.when, words.col.state],
        rows: (data?.invites ?? []).map((i) => [<Text key="w" as="span" size="sm" mono>{i.who}</Text>, <Text key="b" as="span" size="sm">{i.by}</Text>, when(i.at), <Tag key="s" size="sm" minimal round intent={i.used ? 'success' : undefined}>{i.used ? words.invites.used : words.invites.open}</Tag>]) },
      { kind: 'table', title: words.log.title, cols: [words.col.when, words.col.by, words.col.what],
        rows: (data?.log ?? []).slice(0, 50).map((l) => [when(l.at), <Text key="b" as="span" size="sm">{l.who}</Text>, <Text key="w" as="span" size="sm">{[l.what, l.person].filter(Boolean).join(' · ')}</Text>]) },
    ],
  };
};
