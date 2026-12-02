// Tests: let accounts in, as an invitation code used would (access.mjs keeps each standing in <data>/access/people.json).
// Being signed in is not being in, so a test whose people read the shared records lets them in first.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Mark each id in `ids` as in, in the access folder under `dataDir`. */
export function letIn(dataDir, ...ids) {
  const root = join(dataDir, 'access'); mkdirSync(root, { recursive: true });
  const file = join(root, 'people.json');
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { people: {}, invites: [] };
  ids.forEach((id) => { all.people[id] = { id, state: 'in', at: Date.now(), via: 'test' }; });
  writeFileSync(file, JSON.stringify(all));
}
