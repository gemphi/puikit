import React from 'react';
import { Box, Button, Stack, Text, Textarea, Title } from '@pui/components';
import { apiGet, apiSend, apiUrl } from '../api';
import { useMe } from '../auth';
import { openSignIn } from '../signin';
import type { Block } from '../data';

/** How a person stands with Phiegg (phiora-server/src/access.mjs), and what they may download. */
type Stand = { state: 'guest' | 'none' | 'asked' | 'in' | 'refused'; at?: number; downloads?: { name: string; label: string }[] };
/** Every word the block says (`words` in its data). */
type Words = { title: string; guest: string; signIn: string; none: string; note: string; ask: string; asked: string; refused: string; in: string; download: string; after: string };

const say = (line: string, fill: Record<string, string>) => Object.entries(fill).reduce((s, [k, v]) => s.replace('{' + k + '}', v), line);

/**
 * Who is in, and the downloads for those who are. Phiegg is joined by invitation or by a request an administrator
 * approves (in Phione): a stranger is asked to sign in, a new account asks to join with a note, and only a person let
 * in sees the download, which the server gives to nobody else. Its words are data:
 *   { "kind": "access", "words": { "title": …, "guest": …, "ask": …, "download": "Download {label}", … } }
 */
export const Access: React.FC<{ b: Block }> = ({ b }) => {
  const words = b.words as Words;
  const me = useMe();
  const [stand, setStand] = React.useState<Stand>();
  const [note, setNote] = React.useState('');
  const read = React.useCallback(() => void apiGet<Stand>('/access').then((s) => s && setStand(s)), []);
  React.useEffect(read, [read, me?.id]);
  const ask = () => void apiSend<Stand>('POST', '/access/request', { note: note.trim() }).then(read);
  if (!stand) return null;
  const body = {
    guest: <Stack direction="column" gap={2}><Text>{words.guest}</Text><Stack direction="row"><Button variant="glass" onClick={openSignIn}>{words.signIn}</Button></Stack></Stack>,
    none: (
      <Stack direction="column" gap={2}>
        <Text>{words.none}</Text>
        <Textarea value={note} placeholder={words.note} aria-label={words.note} rows={3} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNote(e.target.value)} />
        <Stack direction="row"><Button variant="glass" onClick={ask}>{words.ask}</Button></Stack>
      </Stack>),
    asked: <Text role="status">{say(words.asked, { date: new Date(stand.at ?? Date.now()).toLocaleDateString() })}</Text>,
    refused: <Text role="status">{words.refused}</Text>,
    in: (
      <Stack direction="column" gap={2}>
        <Text>{words.in}</Text>
        <Stack direction="row" gap={2} wrap>{(stand.downloads ?? []).map((d) => <Button key={d.name} variant="glass" href={apiUrl('/download/' + encodeURIComponent(d.name))}>{say(words.download, { label: d.label })}</Button>)}</Stack>
        <Text size="sm" intent="muted">{words.after}</Text>
      </Stack>),
  }[stand.state];
  return (
    <Box surface="region" style={{ padding: 'var(--phi-space-4)', borderRadius: 'var(--phi-radius-lg, 1rem)' }}>
      <Stack direction="column" gap={3}>
        <Title level={2}>{words.title}</Title>
        {body}
      </Stack>
    </Box>
  );
};
