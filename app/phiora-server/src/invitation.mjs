// The keys of being let in: an invitation code (digits, mailed, typed back) and a review key (in the link the house
// is mailed). Both from the system's randomness, compared in constant time.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** An invitation code of `digits` digits. */
export const codeOf = (digits) => Array.from({ length: digits }, () => randomInt(10)).join('');

/** A review key: long, hard to guess, fit for a link. */
export const tokenOf = () => randomBytes(24).toString('base64url');

/** Whether two keys are the same, in the same time whatever they hold; nothing is the same as nothing. */
export const same = (a, b) => {
  const x = Buffer.from(String(a ?? '')); const y = Buffer.from(String(b ?? ''));
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};
