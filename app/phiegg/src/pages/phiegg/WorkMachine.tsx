import React from 'react';
import { Box, Button, Stack, Text, Title } from '@pui/components';
import { Icon } from './WorkSide';
import work from '../../data/work.json';
import { ago, isOnline, record, revoke, size, sync, type Machine } from '../../lib/work';
import styles from './WorkPage.module.scss';

/** Connected: an admin pressed Connect (or invited the person), or it was syncing before Connect was asked for. */
const connected = (m: Machine) => !!m.connected || m.recording;

/**
 * The machine itself, on the right while no file is pressed: whose it is, whether it is online and syncing, what it has
 * sent, the administrators' buttons (sync now, connect, pause, take off), and what happened, newest first.
 */
export const WorkMachine: React.FC<{ machine: Machine; reload: () => void; none: string }> = ({ machine: m, reload, none }) => {
  const act = (go: () => Promise<unknown>) => void go().then(reload);
  const rows: [string, string][] = [
    [work.machine.person, m.user?.name || m.person || ''], [work.machine.host, m.host || m.name],
    [work.machine.seen, `${ago(m.lastSeen)} · ${isOnline(m) ? work.online.here : work.online.away}`],
    [work.machine.files, `${m.files} · ${size(m.bytes)}`],
    ...(m.status?.pending ? [[work.machine.waiting, String(m.status.pending)] as [string, string]] : []),
    ...(m.status?.error ? [[work.machine.error, m.status.error] as [string, string]] : []),
  ];
  return (
    <Stack direction="column" gap={3} className={styles.inspect}>
      <Text size="sm" intent="muted">{none}</Text>
      <Title level={3} size="md">{m.host || m.name}</Title>
      <Box surface="region" className={styles.group}>
        <Box className={styles.facts}>{rows.map(([k, v]) => <React.Fragment key={k}><Text size="sm" intent="muted">{k}</Text><Text size="sm" className={styles.value}>{v}</Text></React.Fragment>)}</Box>
      </Box>
      <Stack direction="row" gap={1} wrap>
        {m.state === 'active' && m.recording && <Button variant="glass" size="sm" icon={<Icon name={work.ui.sync} />} onClick={() => act(() => sync(m.id))}>{work.action.sync}</Button>}
        {/* The first press connects it: the administrator's consent, given once. */}
        {m.state === 'active' && !connected(m) && <Button variant="glass" size="sm" icon={<Icon name={work.ui.connect} />} onClick={() => act(() => record(m.id, true))}>{work.action.connect}</Button>}
        {m.state === 'active' && connected(m) && <Button variant="glass" size="sm" onClick={() => act(() => record(m.id, !m.recording))}>{m.recording ? work.action.pause : work.action.resume}</Button>}
        {m.state !== 'revoked' && <Button variant="glass" size="sm" onClick={() => act(() => revoke(m.id))}>{work.action.revoke}</Button>}
      </Stack>
      <Box surface="region" className={styles.group}>
        <Text as="span" size="sm" weight="semibold">{work.machine.log}</Text>
        <Box className={styles.log}>
          {(m.log ?? []).map((l) => <Text key={`${l.at}${l.what}${l.path ?? ''}`} size="xs" intent="muted">{new Date(l.at).toLocaleString()} · {l.who} · {l.what}{l.path ? ` · ${l.path}` : ''}</Text>)}
        </Box>
      </Box>
    </Stack>
  );
};
