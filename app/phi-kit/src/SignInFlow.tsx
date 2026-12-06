import React from 'react';
import { Button, FormGroup, Input, Stack, Text, Title } from '@pui/components';
import { apiSend } from './api';
import { demoSignIn, demoUsers, loadMe, useMe, type DemoUser } from './auth';
import { sendCode, switchedTo, takeCode } from './account';
import { loadStanding } from './standing';
import words from './words.json';

/**
 * The one sign-in, the same screen Phiogy's window and phone show (appkit's `signin` form), a phone's width wide (the
 * kit's `sm` dialog): no tabs, one field a step - a username or an email, then the six digits Phione mailed, which go
 * on by themselves. One the code made an account for gives the name and handle it goes by, with an invitation code
 * where they have one; without one they wait to be let in (the kit's gate says where they stand); a member is in. No
 * password. Where Phiora does not answer a line says so, with Try again; where it is a demo, its members are listed.
 */
type Step = 'login' | 'code' | 'name';
const W = words.signin;
/** How many digits a mailed code has. */
const DIGITS = 6;
const fill = (text: string, to: string) => text.replace('{to}', to);

/** `onJoining` is told when the person is naming the account a code just made: it is no guest's any more, and the page
 *  that holds this one keeps it until they are done. */
export const SignInFlow: React.FC<{ onDone?: () => void; onJoining?: (on: boolean) => void }> = ({ onDone, onJoining }) => {
  const me = useMe();
  const [off, setOff] = React.useState(false);
  const [step, setStep] = React.useState<Step>('login');
  const [line, setLine] = React.useState(''); const [login, setLogin] = React.useState(''); const [mailed, setMailed] = React.useState(false);
  const [name, setName] = React.useState(''); const [handle, setHandle] = React.useState(''); const [invite, setInvite] = React.useState('');
  const [busy, setBusy] = React.useState(false); const [fault, setFault] = React.useState('');
  const [demo, setDemo] = React.useState<DemoUser[]>([]);
  // Phiora not answering is said, not waited on for ever.
  React.useEffect(() => { if (!me) void loadMe().then((v) => setOff(!v)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (me?.canDemo && !demo.length) void demoUsers().then(setDemo); }, [me?.canDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  const said = (r: { ok: boolean; status?: number; message?: string }) => (r.ok ? '' : r.status === 0 ? W.unanswered : r.message || W.unanswered);
  const go = (s: Step, keep = '') => { setStep(s); setLine(keep); setFault(''); };
  const send = async (to = line.trim()) => {
    if (!to || busy) return;
    setBusy(true); setFault(''); setLogin(to);
    const r = await sendCode(to); setBusy(false);
    if (!r.ok) return setFault(said(r));
    setMailed(!!r.body.wait); go('code', r.body.devCode ?? '');
  };
  const take = async (code: string) => {
    setBusy(true); setFault('');
    const r = await takeCode(login, code); setBusy(false);
    if (!r.ok) return setFault(said(r));
    // An account the code just made: its name and handle come next, and the page keeps this one meanwhile. A member is in.
    const naming = !!r.body.new;
    if (naming) { onJoining?.(true); setName(r.body.name ?? ''); setHandle(r.body.handle ?? ''); go('name'); }
    await switchedTo();
    if (!naming) { await loadStanding(); onDone?.(); }
  };
  const join = async () => {
    setBusy(true); setFault('');
    const r = await apiSend('POST', '/auth/profile', { name, handle });
    if (!r.ok) { setBusy(false); return setFault(said(r)); }
    if (invite.trim()) {
      const used = await apiSend('POST', '/access/redeem', { code: invite.trim() });
      if (!used.ok) { setBusy(false); await loadMe(); return setFault(used.message || words.members.wrong); }
    }
    await loadMe(); await loadStanding(); setBusy(false); onDone?.();
  };
  const typed = (v: string) => {
    if (step !== 'code') return setLine(v);
    const digits = v.replace(/\D/g, '').slice(0, DIGITS);
    setLine(digits);
    if (digits.length === DIGITS) void take(digits);
  };
  const paste = async () => { try { typed((await navigator.clipboard.readText()).trim()); } catch { /* the browser said no */ } };

  if (off) return (
    <Stack direction="column" gap={3}>
      <Title level={3} size="md">{words.account.signIn}</Title>
      <Text size="sm" role="alert">{W.off}</Text>
      <Button variant="glass" onClick={() => { setOff(false); void loadMe().then((v) => setOff(!v)); }}>{W.try}</Button>
    </Stack>);
  if (!me) return <Text intent="muted">{W.connecting}</Text>;

  if (step === 'name') return (
    <Stack direction="column" gap={3}>
      <Stack direction="column" gap={1}><Title level={3} size="md">{W.nameHead}</Title><Text size="sm" intent="muted">{W.nameLine}</Text></Stack>
      <FormGroup label={W.name}><Input value={name} autoComplete="name" autoFocus onChange={(e) => setName(e.target.value)} /></FormGroup>
      <FormGroup label={W.handle}><Input value={handle} autoComplete="username" autoCapitalize="none" onChange={(e) => setHandle(e.target.value.replace(/^@/, ''))} placeholder="@handle" /></FormGroup>
      <FormGroup label={W.invite} helperText={W.nocode}><Input value={invite} inputMode="numeric" onChange={(e) => setInvite(e.target.value)} placeholder={W.inviteHint}
        onKeyDown={(e) => { if (e.key === 'Enter') void join(); }} /></FormGroup>
      {fault && <Text size="sm" intent="danger" role="alert">{fault}</Text>}
      <Button variant="glass" disabled={busy || !name.trim() || !handle.trim()} onClick={() => void join()}>{W.go}</Button>
    </Stack>);

  return (
    <Stack direction="column" gap={3}>
      <Stack direction="column" gap={1}><Title level={3} size="md">{step === 'code' ? W.check : W.title}</Title>
        <Text size="sm" intent="muted">{step === 'code' ? (mailed ? fill(W.sent, login) : W.unsent) : W.why}</Text></Stack>
      <Input key={step} value={line} autoFocus aria-label={step === 'code' ? W.code : W.loginHint}
        inputMode={step === 'code' ? 'numeric' : 'email'} autoComplete={step === 'code' ? 'one-time-code' : 'username'} autoCapitalize="none"
        placeholder={step === 'code' ? W.code : W.loginHint} disabled={busy}
        onChange={(e) => typed(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void (step === 'code' ? take(line) : send()); }} />
      <Text size="xs" intent="muted">{step === 'code' ? W.codeSmall : W.loginSmall}</Text>
      {fault && <Text size="sm" intent="danger" role="alert">{fault}</Text>}
      <Stack direction="row" gap={2} wrap>
        {step === 'login' && <Button variant="glass" disabled={busy || !line.trim()} onClick={() => void send()}>{W.send}</Button>}
        {step === 'code' && <Button variant="glass" disabled={busy} onClick={() => void send(login)}>{W.again}</Button>}
        {step === 'code' && <Button variant="ghost" onClick={() => go('login', login)}>{W.change}</Button>}
        <Button variant="ghost" onClick={() => void paste()}>{W.paste}</Button>
      </Stack>
      {me.canDemo && demo.length > 0 && step === 'login' && <Stack direction="column" gap={1}>
        <Text size="xs" intent="muted" weight="bold">{W.demo}</Text><Text size="xs" intent="muted">{W.demoLine}</Text>
        {demo.map((u) => <Button key={u.id} variant="glass" align="start" disabled={busy} onClick={() => void demoSignIn(u.id).then((r) => { if (r.ok) onDone?.(); })}>{u.name} · @{u.handle}</Button>)}
      </Stack>}
      <Text size="xs" intent="muted">{W.phione}</Text>
    </Stack>
  );
};
