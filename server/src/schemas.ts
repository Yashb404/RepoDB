import { z } from 'zod';
import { LOOKUP_MAX_SLUGS, MAX_CHARS, MAX_REVISIONS, MAX_SIGNED_IN_EXPIRY_DAYS, SLUG_PATTERN } from './limits.js';

// Request schemas. Every one is strict: unknown keys are rejected, and every field must be a
// plain string/enum, so an operator object like {"$gt": ""} can never reach a Mongo query.

const HOUR = 3600 * 1000;
export const EXPIRY_MS = {
  '1h': HOUR,
  '24h': 24 * HOUR,
  '7d': 7 * 24 * HOUR,
  '30d': 30 * 24 * HOUR,
  '90d': MAX_SIGNED_IN_EXPIRY_DAYS * 24 * HOUR,
} as const;

const sqlText = (max: number) => z.string().max(max).default('');

export const CreateBlueprintBody = z.strictObject({
  title: z.string().trim().min(1).max(MAX_CHARS.title).default('Untitled'),
  schemaSql: sqlText(MAX_CHARS.schemaSql),
  seedSql: sqlText(MAX_CHARS.seedSql),
  querySql: sqlText(MAX_CHARS.querySql),
  message: z.string().trim().max(MAX_CHARS.message).default(''),
  expiry: z.enum(['1h', '24h', '7d', '30d', '90d']).default('7d'),
});
export type CreateBlueprintInput = z.output<typeof CreateBlueprintBody>;

export const AddRevisionBody = z.strictObject({
  schemaSql: sqlText(MAX_CHARS.schemaSql),
  seedSql: sqlText(MAX_CHARS.seedSql),
  querySql: sqlText(MAX_CHARS.querySql),
  message: z.string().trim().max(MAX_CHARS.message).default(''),
});
export type AddRevisionInput = z.output<typeof AddRevisionBody>;

export const ForkBody = z.strictObject({
  rev: z.number().int().min(1).max(MAX_REVISIONS).optional(),
  expiry: z.enum(['1h', '24h', '7d', '30d', '90d']).default('7d'),
});

export const PatchBlueprintBody = z.strictObject({
  showAuthor: z.boolean(),
});

export const CreateProposalBody = z.strictObject({
  fromSlug: z.string().regex(/^[A-Za-z0-9_-]{21}$/),
  fromRev: z.number().int().min(1).max(MAX_REVISIONS).optional(),
  title: z.string().trim().min(1).max(MAX_CHARS.title),
  body: z.string().trim().max(MAX_CHARS.proposalBody).default(''),
});
export type CreateProposalInput = z.output<typeof CreateProposalBody>;

export const ListProposalsQuery = z.strictObject({
  status: z.enum(['open', 'all']).default('all'),
  from: z.string().regex(/^[A-Za-z0-9_-]{21}$/).optional(),
});

export const MeProposalsQuery = z.strictObject({
  status: z.enum(['open', 'all']).default('open'),
});

// ?rev=N must be a single string of digits (Express gives an array for ?rev=1&rev=2).
export const GetBlueprintQuery = z.strictObject({
  rev: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(MAX_REVISIONS))
    .optional(),
});

export const LookupBody = z.strictObject({
  slugs: z
    .array(z.string().regex(SLUG_PATTERN))
    .min(1)
    .max(LOOKUP_MAX_SLUGS)
    .transform((arr) => [...new Set(arr)]),
});

/** A slug that can't exist is simply "not found"; we don't tell callers what a valid slug looks like. */
export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && SLUG_PATTERN.test(value);
}
