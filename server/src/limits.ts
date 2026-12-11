// Single source of truth for size limits. Used by Express (body), Zod (requests) and Mongoose (storage).
// Field limits are in characters; the body limit is in bytes (it guards the parser itself).
export const BODY_LIMIT_BYTES = 128 * 1024;

export const MAX_CHARS = {
  title: 100,
  message: 200,
  schemaSql: 32 * 1024,
  seedSql: 64 * 1024,
  querySql: 16 * 1024,
} as const;

export const MAX_REVISIONS = 200;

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
