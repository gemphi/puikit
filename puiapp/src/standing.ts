/**
 * How the person stands with the house (phiora-server/src/access.mjs): a guest, asking, invited (a code mailed), in,
 * or refused. Read again whenever who is signed in changes, and after a code is used. Being signed in is not being in:
 * an app on invitation (gate.json `app`) keeps out everyone who is not in, and with no Phiora (no accounts) nobody is.
 */
import { useSyncExternalStore } from 'react';
import { apiGet, hasApi } from './api';
import { currentMe, isVisitor, useMe } from './auth';
import gate from './gate.json';

export type Stand = { state: 'guest' | 'asked' | 'invited' | 'in' | 'refused'; at?: number; until?: number; lottery?: { next: number; count: number }; downloads?: { name: string; label: string }[] };

let stand: Stand | undefined;
let asked = '';
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Read the standing again (after signing in or out, or using a code). */
export const loadStanding = () => {
  if (!hasApi) return Promise.resolve(undefined);
  return apiGet<Stand>('/access').then((s) => { stand = s ?? undefined; emit(); return stand; });
};

/** The standing, read once for each person signed in. */
export const useStanding = (): Stand | undefined => {
  const me = useMe();
  const key = me && !me.guest ? me.id : '';
  if (hasApi && key && key !== asked) { asked = key; stand = undefined; void loadStanding(); }
  if (!key && stand) { stand = undefined; asked = ''; }
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => stand);
};

/** Whether this person is kept out of `app`: an app on invitation keeps out a visitor and anyone signed in who is not
 *  in (still read counts as not in); with no accounts, everyone. Any other app is anyone's. */
export const useKeptOut = (app: string): boolean => {
  const me = useMe(); const s = useStanding();
  if (!gate.app.includes(app)) return false;
  if (!hasApi) return true;
  return isVisitor(me ?? currentMe()) || s?.state !== 'in';
};
