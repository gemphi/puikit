// The door the apps share: what a visitor who has not signed in may have from Phiora. The rule is data, the kit's
// gate.json (app/phi-kit/src/gate.json), the same file the kit draws by and nginx serves by (build-all.mjs). An app on
// invitation (`app`) gives a visitor nothing of its own, not even its document; any other app is anyone's. The
// records about people, members, profiles and rooms (`kind`) leave Phiora only to people who have signed in, whatever
// app asks, as every app shares them. A guest account is a visitor too, and so is a person signed in but not let in
// (access.mjs): being signed in is not being in.
import { readFileSync } from 'node:fs';

/** The gate the rule in `file` (the kit's gate.json) says, read once; Phiora does not start without it. */
export function createGate(file, isIn = () => true) {
  const rule = JSON.parse(readFileSync(file, 'utf8'));
  const invited = new Set(rule.app); const kept = new Set(rule.kind);
  /** Whether this person is a stranger: nobody, a guest account, or signed in but not let in (`isIn`). */
  const stranger = (u) => !u || !!u.guest || !isIn(u);
  /** Whether a kind of record is about people (kept from strangers). */
  const shut = (kind) => kept.has(kind);
  /** The kinds a person may read of those asked (none asked: `every` kind there is). A member reads what they ask; a
   *  stranger reads the asked kinds that are not about people, or null when every kind asked is. */
  const kindsFor = (u, asked, every = []) => {
    if (!stranger(u)) return asked;
    const left = (asked.length ? asked : every).filter((k) => !shut(k));
    return left.length ? left : null;
  };
  /** The refusal a stranger gets: 401, sign in. */
  const refusal = { status: 401, code: 'sign_in', message: rule.word.sign_in };
  /** What a person is refused of an app before its own rule (access.mjs) is asked: a stranger, an app on invitation. */
  const appRefusal = (u, key) => (stranger(u) && invited.has(key) ? refusal : null);
  /** Whether an app is on invitation. */
  const invites = (key) => invited.has(key);
  return { stranger, shut, kindsFor, refusal, appRefusal, invites };
}
