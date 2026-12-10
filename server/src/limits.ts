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
