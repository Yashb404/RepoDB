import type { AddRevisionResult } from '@repodb/contract';
import type { Types } from 'mongoose';
import { AppError } from '../errors.js';
import type { OwnerAuth } from '../lib/auth.js';
import { isDuplicateKey } from '../lib/mongo.js';
import { MAX_REVISIONS } from '../limits.js';
import { Blueprint } from '../models/blueprint.js';
import { Revision } from '../models/revision.js';
import type { AddRevisionInput } from '../schemas.js';
import { loadOwnedBlueprint, scanFields } from './blueprints.js';

async function readLatestRevFromDb(blueprintId: Types.ObjectId): Promise<number> {
  const latest = await Revision.findOne({ blueprintId }).sort({ rev: -1 }).select({ rev: 1 }).lean();
  return latest?.rev ?? 0;
}

interface Options {
  maxRetries: number;
  /** Injectable so a test can simulate always losing the race. */
  readLatestRev: (blueprintId: Types.ObjectId) => Promise<number>;
}

const DEFAULTS: Options = { maxRetries: 25, readLatestRev: readLatestRevFromDb };

const jitter = () => new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 15));

/**
 * Gap-free revision numbers under concurrency, without a counter. No auth here: callers check
 * ownership first (addRevision below; acceptProposal in services/proposals.ts).
 *   read the highest rev -> insert rev+1 -> if another writer took that number (E11000 on the
 *   unique {blueprintId, rev} index), wait a little and try again -> then $max latestRev.
 * A counter incremented *before* the insert would burn a number every time the insert failed
 * afterwards (validation, crash), leaving permanent gaps. Here the unique index is the only truth.
 */
export async function appendRevision(
  blueprint: { _id: Types.ObjectId; slug: string; expiresAt: Date },
  input: AddRevisionInput,
  options: Partial<Options> = {},
): Promise<AddRevisionResult> {
  const { maxRetries, readLatestRev } = { ...DEFAULTS, ...options };
  const warnings = scanFields(input);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const rev = (await readLatestRev(blueprint._id)) + 1;
    if (rev > MAX_REVISIONS) {
      throw new AppError('CONFLICT', `A blueprint can have at most ${MAX_REVISIONS} revisions. Fork it to continue.`);
    }
    try {
      await Revision.create({ blueprintId: blueprint._id, rev, ...input, warnings, expiresAt: blueprint.expiresAt });
    } catch (err) {
      if (!isDuplicateKey(err, 'rev')) throw err;
      await jitter();
      continue;
    }
    // $max, not $set: a slower writer that finished later must not move latestRev backwards.
    await Blueprint.updateOne({ _id: blueprint._id }, { $max: { latestRev: rev } });
    return { slug: blueprint.slug, rev, warnings };
  }
  throw new AppError('CONFLICT', 'Too many simultaneous saves. Try again.');
}

/**
 * Loads the owned blueprint and appends a new immutable revision.
 */
export async function addRevision(
  slug: string,
  auth: OwnerAuth,
  input: AddRevisionInput,
  options: Partial<Options> = {},
): Promise<AddRevisionResult> {
  const blueprint = await loadOwnedBlueprint(slug, auth);
  return appendRevision(blueprint, input, options);
}
