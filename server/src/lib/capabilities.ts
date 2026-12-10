import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { nanoid } from 'nanoid';

// Capability model: the slug grants read access, the owner token grants write/delete.

/** 21 chars from A-Za-z0-9_- (~126 bits): unguessable, so a link can't be enumerated. */
export function newSlug(): string {
  return nanoid();
}

/** 32 random bytes, base64url. Shown to the owner once; only its hash is stored. */
export function newOwnerToken(): string {
  return randomBytes(32).toString('base64url');
}

/** sha256 is enough here: the token is 256 random bits, so a slow password hash adds nothing. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Constant-time comparison of hashes, so response timing doesn't reveal how much of a guess was right. */
export function tokenMatches(token: string, storedHash: string): boolean {
  const actual = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (actual.length !== expected.length) return false; // malformed stored hash; timingSafeEqual would throw
  return timingSafeEqual(actual, expected);
}
