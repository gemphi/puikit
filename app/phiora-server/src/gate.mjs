// The door every app shares: what a visitor who has not signed in may have from Phiora. The rule is data, the kit's
// gate.json (app/phi-kit/src/gate.json), the same file the kit draws by and nginx serves by (build-all.mjs): the kinds
// of record a visitor may read; nothing else about anybody (people, members, profiles, rooms, an app's document)
// leaves Phiora before the one sign-in. A guest account is a visitor too.
import { readFileSync } from 'node:fs';

/** The gate the rule in `file` (the kit's gate.json) says, read once; Phiora does not start without it. */
export function createGate(file) {
  const rule = JSON.parse(readFileSync(file, 'utf8'));
  const open = new Set(rule.kind);
  const word = rule.word.sign_in;
  /** Whether this person has not signed in (nobody, or a guest account). */
  const stranger = (u) => !u || !!u.guest;
  /** The kinds a person may read of those asked (all asked, or none named: every kind for a member, the open ones for a
   *  stranger); null when a stranger asked only for kinds that are not open. */
  const kindsFor = (u, asked) => {
    if (!stranger(u)) return asked;
    const kept = (asked.length ? asked : [...open]).filter((k) => open.has(k));
    return kept.length ? kept : null;
  };
  /** The refusal a stranger gets: 401, sign in. */
  const refusal = { status: 401, code: 'sign_in', message: word };
  return { stranger, kindsFor, refusal, open: (kind) => open.has(kind) };
}
