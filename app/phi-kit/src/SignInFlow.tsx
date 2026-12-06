import React from 'react';
import { Button, FormGroup, Input, Stack, TabList, Text, Title } from '@pui/components';
import { apiSend } from './api';
import { demoSignIn, demoUsers, loadMe, useMe, type DemoUser } from './auth';
import { sendCode, switchedTo, takeCode } from './account';
import { loadStanding } from './standing';
import words from './words.json';

/**
 * The one sign-in, as the flows canvas draws it (the same page Phiogy's window and phone show, appkit's `signin` form):
 * Join and Sign in, two tabs of one page, and Email and Phone under them; one field a step - the address, then the six
 * digits Phione mailed, which go on by themselves. Joining, the name and handle the account goes by, with an invitation
 * code where the person has one; without one they wait to be let in (the kit's gate says where they stand). No
 * password. Where Phiora does not answer a line says so, with Try again; where it is a demo, its members are listed.
 */
type Way = 'join' | 'signin';
type By = 'email' | 'phone';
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
  const [way, setWay] = React.useState<Way>('join'); const [by, setBy] = React.useState<By>('email');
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
    // A number Phione cannot text a code to yet: said so, and Email is the way.
    if (by === 'phone' && !r.body.wait) return setFault(W.phoneNone);
    setMailed(!!r.body.wait); go('code', r.body.devCode ?? '');
  };
  const take = async (code: string) => {
    setBusy(true); setFault('');
    const r = await takeCode(login, code); setBusy(false);
    if (!r.ok) return setFault(said(r));
    // Joining, or an account the code just made: its name and handle come next, and the page keeps this one meanwhile.
    const naming = way === 'join' || !!r.body.new;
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

  const head = step === 'code' ? (by === 'phone' ? W.checkPhone : W.checkEmail) : way === 'join' ? W.joinHead : W.backHead;
  const under = step === 'code' ? (mailed ? fill(W.sent, login) : W.unsent) : way === 'join' ? W.joinLine : W.backLine;
  return (
    <Stack direction="column" gap={3}>
      <TabList size="sm" variant="pills" aria-label={words.account.signIn} activeId={way} onChange={(id) => { setWay(id as Way); setFault(''); }}
        items={[{ id: 'join', label: W.join }, { id: 'signin', label: W.signin }]} />
      <TabList size="sm" variant="pills" aria-label={W.email + ' / ' + W.phone} activeId={by} onChange={(id) => { setBy(id as By); go('login'); }}
        items={[{ id: 'email', label: W.email }, { id: 'phone', label: W.phone }]} />
      <Stack direction="column" gap={1}><Title level={3} size="md">{head}</Title><Text size="sm" intent="muted">{under}</Text></Stack>
      <Input key={step + by} value={line} autoFocus aria-label={step === 'code' ? W.code : by === 'phone' ? W.phoneHint : W.email}
        inputMode={step === 'code' ? 'numeric' : by === 'phone' ? 'tel' : 'email'} autoComplete={step === 'code' ? 'one-time-code' : by === 'phone' ? 'tel' : 'email'} autoCapitalize="none"
        placeholder={step === 'code' ? W.code : by === 'phone' ? W.phoneHint : W.emailHint} disabled={busy}
        onChange={(e) => typed(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void (step === 'code' ? take(line) : send()); }} />
      <Text size="xs" intent="muted">{step === 'code' ? W.codeSmall : way === 'join' ? W.joinSmall : W.backSmall}</Text>
      {fault && <Text size="sm" intent="danger" role="alert">{fault}</Text>}
      <Stack direction="row" gap={2} wrap>
        {step === 'login' && <Button variant="glass" disabled={busy || !line.trim()} onClick={() => void send()}>{W.send}</Button>}
        {step === 'code' && <Button variant="glass" disabled={busy} onClick={() => void send(login)}>{W.again}</Button>}
        {step === 'code' && <Button variant="ghost" onClick={() => go('login', login)}>{by === 'phone' ? W.changePhone : W.changeEmail}</Button>}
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
