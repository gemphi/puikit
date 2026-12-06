import React from 'react';
import { Box, Button, Input, Stack, Text, Title } from '@pui/components';
import { apiSend, apiUrl, refreshAll } from '../api';
import { openSignIn } from '../signin';
import { loadStanding, useStanding } from '../standing';
import type { Block } from '../data';

/** Every word the block says (`words` in its data). */
type Words = { title: string; guest: string; signIn: string; asked: string; next: string; invited: string; code: string; enter: string; wrong: string; refused: string; in: string; download: string; after: string };

const say = (line: string, fill: Record<string, string>) => Object.entries(fill).reduce((s, [k, v]) => s.split('{' + k + '}').join(v), line);
const day = (at?: number) => new Date(at ?? Date.now()).toLocaleDateString();

/**
 * How a person stands with the house, and what they may do (phiora-server/src/access.mjs). The house is joined by
 * invitation: a stranger is asked to sign in; signing up is asking, and the person waits for an invitation, by hand or
 * by the draw (when it is next is said); invited, they type the code mailed to them, and are in; in, they see the
 * downloads, which the server gives to nobody else. Its words are data:
 *   { "kind": "access", "words": { "title": …, "guest": …, "asked": …, "invited": …, "download": "Download {label}", … } }
 */
export const Access: React.FC<{ b: Block }> = ({ b }) => {
  const words = b.words as Words;
  const stand = useStanding();
  const [code, setCode] = React.useState('');
  const [wrong, setWrong] = React.useState(false);
  const redeem = () => void apiSend('POST', '/access/redeem', { code }).then(async (r) => {
    if (!r.ok) { setWrong(true); return; }
    setWrong(false); await loadStanding(); await refreshAll();
  });
  const state = stand?.state ?? 'guest';
  const body = {
    guest: <Stack direction="column" gap={2}><Text>{words.guest}</Text><Stack direction="row"><Button variant="glass" onClick={openSignIn}>{words.signIn}</Button></Stack></Stack>,
    asked: (
      <Stack direction="column" gap={2}>
        <Text role="status">{say(words.asked, { date: day(stand?.at) })}</Text>
        {stand?.lottery ? <Text size="sm" intent="muted">{say(words.next, { date: day(stand.lottery.next), count: String(stand.lottery.count) })}</Text> : null}
      </Stack>),
    invited: (
      <Stack direction="column" gap={2}>
        <Text>{say(words.invited, { date: day(stand?.until) })}</Text>
        <Input value={code} inputMode="numeric" autoComplete="one-time-code" placeholder={words.code} aria-label={words.code}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCode(e.target.value)} onKeyDown={(e: React.KeyboardEvent) => e.key === 'Enter' && redeem()} />
        {wrong ? <Text size="sm" intent="danger" role="alert">{words.wrong}</Text> : null}
        <Stack direction="row"><Button variant="glass" onClick={redeem}>{words.enter}</Button></Stack>
      </Stack>),
    refused: <Text role="status">{words.refused}</Text>,
    in: (
      <Stack direction="column" gap={2}>
        <Text>{words.in}</Text>
        <Stack direction="row" gap={2} wrap>{(stand?.downloads ?? []).map((d) => <Button key={d.name} variant="glass" href={apiUrl('/download/' + encodeURIComponent(d.name))}>{say(words.download, { label: d.label })}</Button>)}</Stack>
        {words.after ? <Text size="sm" intent="muted">{words.after}</Text> : null}
      </Stack>),
  }[state];
  return (
    <Box surface="region" style={{ padding: 'var(--phi-space-4)', borderRadius: 'var(--phi-radius-lg, 1rem)' }}>
      <Stack direction="column" gap={3}>
        <Title level={2}>{words.title}</Title>
        {body}
      </Stack>
    </Box>
  );
};
