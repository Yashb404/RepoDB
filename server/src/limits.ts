export { ANON_EXPIRIES, LOOKUP_MAX_SLUGS, MAX_CHARS, MAX_REVISIONS, SIGNED_IN_EXPIRIES, SLUG_PATTERN } from '@repodb/contract';

// Single source of truth for server-only limits.
export const BODY_LIMIT_BYTES = 128 * 1024;

export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days, fixed (not sliding)
export const OAUTH_COOKIE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_SIGNED_IN_EXPIRY_DAYS = 90;

// Per-IP request budgets. Fixed windows: a client can burst up to 2x at a window boundary (documented limitation).
export interface RateRule {
  limit: number;
  windowMs: number;
}
export interface RateRules {
  read: RateRule;
  write: RateRule;
}
export const RATE_LIMITS: RateRules = {
  read: { limit: 300, windowMs: 10 * 60 * 1000 },
  write: { limit: 30, windowMs: 10 * 60 * 1000 },
};
