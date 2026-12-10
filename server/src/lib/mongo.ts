import { trusted } from 'mongoose';

/**
 * Filter for "still alive". The TTL monitor can lag ~60 s, so every read checks expiry itself.
 * `trusted` marks this operator as ours: the global sanitizeFilter would otherwise neutralise it.
 */
export function notExpired() {
  return { expiresAt: trusted({ $gt: new Date() }) };
}

/** True if `err` is a duplicate-key error (E11000) on an index that includes `field`. */
export function isDuplicateKey(err: unknown, field: string): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: unknown; keyPattern?: Record<string, unknown> };
  return e.code === 11000 && e.keyPattern !== undefined && field in e.keyPattern;
}
