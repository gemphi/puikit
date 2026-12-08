import React, { useState } from 'react';
import { Accordion, AccordionItem, Avatar, Button, Drawer, Pressable, Stack, Text } from '@pui/components';
import { LogIn, LogOut, User, UserCog } from 'lucide-react';
import { openSignIn } from './signin';
import { accountsEnabled, signOut, useMe } from './auth';
import { appUrl } from './data';
import { FONTS, useFont } from '@pui/providers';
import { SettingsView } from './settings';
import { LABEL, USD, useWallet, type Coin } from './wallet';
import { ProfileView } from './ProfileView';
import words from './words.json';
import kit from './kit.module.scss';

const W = words.account;
const COINS: Coin[] = ['usd', 'egg', 'sum', 'eth'];
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

/**
 * The account drawer: the one thing the header's right-hand button opens, the same in every app, because the account
 * belongs to Phione, not to the app. Its parts — wallet, appearance (the one Settings every app shares: theme, mode,
 * surface, corners, spacing, layout), font, account — are glass accordions, the same expandable pane as the sidebar's
 * groups, so one fold pattern runs through the whole app. An app may say where its own profile page is (`onProfile`).
 */
export const AccountDrawer: React.FC<{ onProfile?: () => void }> = ({ onProfile }) => {
  const me = useMe(); const w = useWallet(); const [font, setFont] = useFont();
  const [open, setOpen] = useState(false);
  // Which sections are folded open; the appearance is open first, the rest a tap away. Several may be open at once.
  const [shown, setShown] = useState<Record<string, boolean>>({ appearance: true });
  const fold = (k: string) => setShown((s) => ({ ...s, [k]: !s[k] }));
  const name = me && !me.guest ? me.name : W.guest;
  const initials = name.split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const total = COINS.reduce((a, c) => a + (w[c] ?? 0) * USD[c], 0);
  const go = (f: () => void) => () => { setOpen(false); f(); };
  // Signed in is a person; anyone else is simply not signed in, never shown as a guest.
  const signedIn = !!me && !me.guest;
  const canSignOut = accountsEnabled && signedIn;
  const face = (size: 'sm' | 'md') => (signedIn ? <Avatar initials={initials} seed={me?.id} size={size} className={size === 'md' ? kit.fill : undefined} /> : <User size={size === 'md' ? 18 : 16} />);
  return (
    <>
      {/* Not signed in: Sign in stands in the header itself, one press from anywhere. */}
      {accountsEnabled && !signedIn && <Button variant="glass" size="sm" iconLeft={LogIn} onClick={openSignIn}>{W.signIn}</Button>}
      {/* A face is its own picture; the plain icon of a visitor stands on the label's chip, as every icon does. */}
      <Pressable rounded="full" aria-label={W.open} aria-expanded={open} onClick={() => setOpen(true)}
        style={{ ...(signedIn ? {} : { backgroundImage: 'var(--phi-control-ground)', borderRadius: 'var(--phi-radius-md)' }), width: 'var(--pui-shell-control, 2.25rem)', height: 'var(--pui-shell-control, 2.25rem)', padding: 0, display: 'grid', placeItems: 'center', flex: 'none', minWidth: 'var(--pui-shell-control, 2.25rem)' }}>
        {face('md')}</Pressable>
      <Drawer isOpen={open} onClose={() => setOpen(false)} position="right" size="md" title={W.title}>
        <Stack direction="column" gap={3}>
          <ProfileView variant="line" record={{ id: me?.id ?? 'guest', name, handle: me?.handle ?? undefined, avatar: face('md'),
            // Signing in and out stand at the top, under who is signed in, never folded away.
            actions: [
              ...(onProfile ? [{ id: 'profile', label: W.profile, icon: User, onClick: go(onProfile) }] : []),
              ...(canSignOut ? [{ id: 'signout', label: W.signOut, icon: LogOut, primary: true, onClick: go(() => { void signOut(); }) }]
                : accountsEnabled ? [{ id: 'signin', label: W.signIn, icon: LogIn, primary: true, onClick: go(openSignIn) }] : []),
            ] }} />

          <Accordion>
            <AccordionItem open={!!shown.wallet} onToggle={() => fold('wallet')}
              title={<><Text as="span" size="sm" weight="medium">{W.wallet}</Text> <Text as="span" size="xs" mono intent="muted">{usd(total)}</Text></>}>
              <Stack direction="column" gap={1}>
                {COINS.map((c) => <Stack key={c} direction="row" justify="between"><Text size="xs" intent="muted">{LABEL[c]}</Text><Text size="xs" mono>{(w[c] ?? 0).toLocaleString('en-US')}</Text></Stack>)}
              </Stack>
            </AccordionItem>

            {/* Settings every app shares (prefs.json `shared`), once: theme, mode, surface, corners, spacing, layout. */}
            <AccordionItem title={W.appearance} open={!!shown.appearance} onToggle={() => fold('appearance')}>
              <SettingsView shared />
            </AccordionItem>

            <AccordionItem title={W.font} open={!!shown.font} onToggle={() => fold('font')}>
              <Stack direction="column" gap={0}>{FONTS.map((f) => <Pressable key={f.id} fill hover selected={f.id === font.id} pad="sm" onClick={() => setFont(f.id)}>{f.label}</Pressable>)}</Stack>
            </AccordionItem>

            <AccordionItem title={W.account} open={!!shown.account} onToggle={() => fold('account')}>
              <Stack direction="column" gap={0}>
                {onProfile ? <Button variant="glass" iconLeft={User} onClick={go(onProfile)}>{W.profile}</Button> : null}
                {accountsEnabled ? <Button variant="glass" iconLeft={UserCog} onClick={go(openSignIn)}>{W.account}</Button> : null}
              </Stack>
            </AccordionItem>
          </Accordion>

          <Stack direction="row" justify="between" align="center"><Text size="xs" intent="muted">{W.phione}</Text><Button variant="glass" href={appUrl('phione')}>{W.manage}</Button></Stack>
        </Stack>
      </Drawer>
    </>
  );
};
