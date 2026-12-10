import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashToken, newOwnerToken, newSlug, tokenMatches } from '../src/lib/capabilities.js';

describe('capabilities', () => {
  it('slugs are 21 URL-safe characters and unique', () => {
    const slugs = new Set(Array.from({ length: 1000 }, newSlug));
    expect(slugs.size).toBe(1000);
    for (const s of slugs) expect(s).toMatch(/^[A-Za-z0-9_-]{21}$/);
  });

  it('owner tokens are 32 random bytes in base64url (43 chars)', () => {
    const token = newOwnerToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(newOwnerToken()).not.toBe(token);
  });

  it('hashToken is sha256 hex', () => {
    expect(hashToken('abc')).toBe(createHash('sha256').update('abc').digest('hex'));
  });

  it('tokenMatches accepts the right token and rejects others, including malformed hashes', () => {
    const token = newOwnerToken();
    const hash = hashToken(token);
    expect(tokenMatches(token, hash)).toBe(true);
    expect(tokenMatches(newOwnerToken(), hash)).toBe(false);
    expect(tokenMatches('', hash)).toBe(false);
    expect(tokenMatches(token, 'not-a-hash')).toBe(false);
  });
});
