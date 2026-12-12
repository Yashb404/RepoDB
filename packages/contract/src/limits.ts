// Single source of truth for field limits and expiry options shared by server and client.
export const MAX_CHARS = {
  title: 100,
  message: 200,
  proposalBody: 2000,
  schemaSql: 32 * 1024,
  seedSql: 64 * 1024,
  querySql: 16 * 1024,
} as const;

export const MAX_REVISIONS = 200;
export const LOOKUP_MAX_SLUGS = 50;
export const SLUG_PATTERN = /^[A-Za-z0-9_-]{21}$/;

// Sum of field caps + title + JSON envelope overhead, rounded up (guards against decompression bombs).
export const LOCAL_LINK_MAX_BYTES = 128 * 1024;

export const ANON_EXPIRIES = ['1h', '24h', '7d', '30d'] as const;
export const SIGNED_IN_EXPIRIES = [...ANON_EXPIRIES, '90d'] as const;

export type AnonExpiry = (typeof ANON_EXPIRIES)[number];
export type Expiry = (typeof SIGNED_IN_EXPIRIES)[number];
