// The draw: who of the people asking to join is let in this time. A fair draw by the system's randomness, as many as
// the lottery's count (data/access.json `lottery`), never anyone refused or already in. When the next draw is: the last
// one and the hours between draws. Nothing here keeps or mails anything: access.mjs does, with what this picks.
import { randomInt } from 'node:crypto';

/** `count` of the people asking (each `{ id, state }`), picked at random; `pick` gives a number below its argument. */
export function drawFrom(people, count, pick = randomInt) {
  const asking = people.filter((p) => p.state === 'asked');
  for (let i = asking.length - 1; i > 0; i--) { const j = pick(i + 1); [asking[i], asking[j]] = [asking[j], asking[i]]; }
  return asking.slice(0, Math.max(0, count));
}

/** When the next draw is due: `every` hours after the last, or now when there has been none. */
export const nextDraw = (last, every) => (last ? last + every * 3600 * 1000 : Date.now());
