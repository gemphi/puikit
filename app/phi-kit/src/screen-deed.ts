import { apiSend, refreshAll } from './api';
import { currentMe, loadMe } from './auth';
import { sendCode, takeCode } from './account';
import { loadStanding } from './standing';
import words from './words.json';

/**
 * What a press on a screen does before it moves on (data/screen-deed.tsv names which press does which): the asks the
 * way in makes of Phiora, one a deed. Each is handed what the screens' fields hold, by screen, and answers how it went:
 * on to where the rows go, a fault said under the field, or in (signed in, so the screens go to the app's home, or,
 * for one not let in yet, to where they stand). What it fills in for the next screen (a code shown on this machine)
 * comes back with it.
 */
export type Held = Record<string, string>;
export type Answer = { go: 'on' | 'in'; fill?: Held } | { go: 'fault'; fault: string };

type Refusal = { ok: false; status: number; message: string };
const W = words.screen;
/** Phiora's words for a refusal; nothing said is Phiora not answering. */
const fault = (r: Refusal): Answer => ({ go: 'fault', fault: r.status === 0 || !r.message ? W.unanswered : r.message });
/** Signed in: who and where the person stands are read again. */
const settled = async (): Promise<Answer> => { await Promise.all([loadMe(), refreshAll()]); await loadStanding(); return { go: 'in' }; };

const DEEDS: Record<string, (held: Held) => Promise<Answer>> = {
  // Let's go: a code to the username, email or handle typed.
  'code.ask': async (held) => {
    const login = held.signin?.trim();
    if (!login) return { go: 'fault', fault: W.login };
    const r = await sendCode(login);
    if (!r.ok) return fault(r);
    return { go: 'on', fill: { login, code: r.body.devCode ?? '' } };
  },
  // Access Code: signed in by it. An account it made goes on to its name; a member is in.
  'code.take': async (held) => {
    const code = (held.code ?? '').replace(/\D/g, '');
    if (!code) return { go: 'fault', fault: W.code };
    const r = await takeCode(held.login ?? held.signin ?? '', code);
    if (!r.ok) return fault(r);
    if (!r.body.new) return settled();
    return { go: 'on', fill: { name: r.body.name ?? '' } };
  },
  // Your Name: the name the account goes by, its handle kept.
  profile: async (held) => {
    const name = held.name?.trim() ?? '';
    if (!name) return { go: 'fault', fault: W.name };
    const r = await apiSend('POST', '/auth/profile', { name, handle: currentMe()?.handle ?? '' });
    if (!r.ok) return fault(r);
    await loadMe();
    return { go: 'on' };
  },
  // Confirmation: in.
  settle: () => settled(),
};

/** Run a deed by its name; one the kit does not know moves on as the rows say. */
export const runDeed = (deed: string, held: Held): Promise<Answer> => (DEEDS[deed] ?? (async (): Promise<Answer> => ({ go: 'on' })))(held);
