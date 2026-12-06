import React from 'react';
import { Avatar, Button, Divider, FormGroup, Input, Modal, Stack, Tag, Text, Title } from '@pui/components';
import { signOut, useMe, accountsEnabled } from './auth';
import { deleteAccount, exportUrl, listSessions, readAccountLink, revokeOtherSessions, revokeSession, setEmail, verifyEmail, type Account, type AccountLink, type SessionInfo } from './account';
import { SignInFlow } from './SignInFlow';

type Result = { ok: boolean; message?: string; body?: unknown };
const initials = (n: string) => n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
const devLinkOf = (r: Result) => (r.ok && r.body && typeof r.body === 'object' && 'devLink' in r.body ? String((r.body as { devLink?: string }).devLink ?? '') : '');

/** Dev only: Phiora returns the emailed link when no mail transport is set up. */
const DevLink: React.FC<{ href: string }> = ({ href }) => (href ? (
  <Stack direction="row" gap={2} align="center" wrap>
    <Tag minimal round intent="warning">Dev mail</Tag>
    <Button variant="glass" href={href}>Open the emailed link</Button>
  </Stack>) : null);

/** A guest: the one sign-in (SignInFlow - Join or Sign in, a code by email, no password). Signed in: the email, the
 *  browsers signed in, sign out, the data out, and deleting the account. */
export const AccountPanel: React.FC<{ onDone?: () => void }> = ({ onDone }) => {
  const me = useMe() as Account | undefined;
  const [email, setEmailField] = React.useState(''); const [current, setCurrent] = React.useState('');
  const [busy, setBusy] = React.useState(false); const [error, setError] = React.useState(''); const [note, setNote] = React.useState('');
  const [dev, setDev] = React.useState(''); const [joining, setJoining] = React.useState(false);
  const [editEmail, setEditEmail] = React.useState(false);
  const [sessions, setSessions] = React.useState<SessionInfo[] | null>(null); const [danger, setDanger] = React.useState(false); const [confirm, setConfirm] = React.useState('');
  const loadSessions = () => void listSessions().then(setSessions);

  const run = async (p: Promise<Result>, then?: (r: Result) => void) => {
    setBusy(true); setError(''); setNote(''); setDev('');
    const r = await p; setBusy(false);
    if (r.ok) { setCurrent(''); setDev(devLinkOf(r)); then ? then(r) : onDone?.(); } else setError(r.message ?? 'Something went wrong.');
  };

  // Not known yet (or Phiora not answering), a guest, or one who joined a moment ago and is naming the account: the
  // sign-in, which says each of these itself.
  if (!me || me.guest || joining) return <SignInFlow onDone={() => { setJoining(false); onDone?.(); }} onJoining={setJoining} />;

  return (
    <Stack direction="column" gap={3}>
      <Stack direction="row" gap={3} align="center">
        <Avatar initials={initials(me.name)} size="lg" />
        <Stack direction="column" gap={0}><Title level={4} size="md">{me.name}</Title><Text size="sm" intent="muted">{me.handle ? '@' + me.handle : me.id}</Text></Stack>
      </Stack>
      <Text size="sm">Your wallet, looks and saved state follow this account to every Phiace app and browser.</Text>
      <Divider />

      <Stack direction="column" gap={2}>
        <Stack direction="row" gap={2} align="center" justify="between" wrap>
          <Stack direction="column" gap={0}><Text size="xs" intent="muted" weight="bold">Email</Text>
            <Stack direction="row" gap={2} align="center">
              <Text size="sm">{me.email ?? 'Not set - add one to sign in with a code.'}</Text>
              {me.email && <Tag minimal round size="sm" intent={me.emailVerified ? 'success' : 'warning'}>{me.emailVerified ? 'Confirmed' : 'Not confirmed'}</Tag>}
            </Stack></Stack>
          <Stack direction="row" gap={1}>
            {me.email && !me.emailVerified && <Button variant="glass" disabled={busy} onClick={() => void run(setEmail(me.email!), () => setNote('Confirmation sent to ' + me.email + '.'))}>Resend link</Button>}
            <Button variant="glass" onClick={() => { setEditEmail(!editEmail); setEmailField(me.email ?? ''); }}>{me.email ? 'Change' : 'Add email'}</Button>
          </Stack>
        </Stack>
        {editEmail && <Stack direction="row" gap={2} align="end">
          <FormGroup label="New email"><Input type="email" value={email} autoComplete="email" onChange={(e) => setEmailField(e.target.value)} /></FormGroup>
          <Button variant="glass" disabled={busy || !email.trim()} onClick={() => void run(setEmail(email.trim()), () => { setEditEmail(false); setNote('Check your inbox to confirm ' + email.trim() + '.'); })}>Save</Button>
        </Stack>}
      </Stack>

      <Stack direction="column" gap={2}>
        <Stack direction="row" justify="between" align="center"><Text size="xs" intent="muted" weight="bold">Signed-in browsers</Text>
          <Button variant="glass" onClick={() => (sessions ? setSessions(null) : loadSessions())}>{sessions ? 'Hide' : 'Show'}</Button></Stack>
        {sessions && <Stack direction="column" gap={1}>
          {sessions.map((x) => (
            <Stack key={x.id} direction="row" justify="between" align="center" gap={2}>
              <Stack direction="column" gap={0}><Text size="sm" weight="bold">{x.browser}{x.current ? ' · this browser' : ''}</Text>
                <Text size="xs" intent="muted">Since {new Date(x.created).toLocaleDateString()} · last seen {new Date(x.lastSeen).toLocaleString()}</Text></Stack>
              {!x.current && <Button variant="glass" disabled={busy} onClick={() => void run(revokeSession(x.id), loadSessions)}>Sign out</Button>}
            </Stack>))}
          {sessions.length > 1 && <Button variant="glass" disabled={busy} onClick={() => void run(revokeOtherSessions(), loadSessions)}>Sign out all other browsers</Button>}
        </Stack>}
      </Stack>

      {note && <Text size="sm" intent="success" role="status">{note}</Text>}
      <DevLink href={dev} />
      {error && <Text size="sm" intent="danger" role="alert">{error}</Text>}
      <Divider />
      <Stack direction="row" gap={2} wrap>
        <Button variant="glass" disabled={busy} onClick={() => void run(signOut())}>Sign out</Button>
        <Button variant="glass" href={exportUrl()}>Download my data</Button>
        <Button variant="glass" onClick={() => setDanger(!danger)}>Delete account…</Button>
      </Stack>
      {danger && <Stack direction="column" gap={2}>
        <Text size="sm" intent="danger">This deletes your account, wallet, looks and saved state for good. Your handle and email become free again.</Text>
        <FormGroup label={'Type your handle (' + (me.handle ?? '') + ') to confirm'}><Input value={confirm} onChange={(e) => setConfirm(e.target.value)} /></FormGroup>
        {/* Only an account made before codes has a password, and Phiora asks it of that one alone. */}
        {me.hasPassword && <FormGroup label="Password"><Input type="password" value={current} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} /></FormGroup>}
        <Button variant="danger" disabled={busy || confirm.toLowerCase() !== (me.handle ?? '') || (!!me.hasPassword && !current)} onClick={() => void run(deleteAccount(current, confirm))}>Delete my account</Button>
      </Stack>}
    </Stack>
  );
};

export const AccountDialog: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Your Phi One account" size="sm"><AccountPanel onDone={onClose} /></Modal>
);

/** Mounted once per app (mountWith): finishes an emailed link that confirms the email. A password link of before is
 *  spent: there are no passwords to choose. */
export const AccountLinks: React.FC = () => {
  const [link] = React.useState<AccountLink | null>(() => (accountsEnabled ? readAccountLink() : null));
  const [state, setState] = React.useState<'idle' | 'verifying' | 'verified' | 'failed'>(link?.kind === 'verify' ? 'verifying' : 'idle');
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => {
    if (link?.kind !== 'verify') return;
    void verifyEmail(link.token).then((r) => { if (r.ok) { setState('verified'); setMsg((r.body as { email?: string } | undefined)?.email ?? ''); } else { setState('failed'); setMsg(r.message ?? ''); } });
  }, [link]);
  if (state === 'idle') return null;
  return (
    <Modal isOpen onClose={() => setState('idle')} title="Email confirmation" size="sm"
      footer={<Button variant="glass" onClick={() => setState('idle')}>Continue</Button>}>
      <Text>{state === 'verifying' ? 'Confirming your email…' : state === 'verified' ? `${msg || 'Your email'} is confirmed. A code to it signs you in.` : msg || 'This link has expired or was already used.'}</Text>
    </Modal>
  );
};
