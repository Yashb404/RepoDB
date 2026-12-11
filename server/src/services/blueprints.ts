import type { BlueprintView, Created, FieldWarning, ForkedFrom, RevisionList, SqlField } from '@repodb/contract';
import { scan } from '@repodb/scanner';
import type { Types } from 'mongoose';
import { AppError, notFound } from '../errors.js';
import type { OwnerAuth } from '../lib/auth.js';
import { hashToken, newOwnerToken, newSlug, tokenMatches } from '../lib/capabilities.js';
import { isDuplicateKey, notExpired } from '../lib/mongo.js';
import { Blueprint } from '../models/blueprint.js';
import { Proposal } from '../models/proposal.js';
import { Revision } from '../models/revision.js';
import { User } from '../models/user.js';
import { EXPIRY_MS, type CreateBlueprintInput } from '../schemas.js';

const SQL_FIELDS = ['schemaSql', 'seedSql', 'querySql'] as const;
export type { FieldWarning, ForkedFrom };

const MAX_SLUG_ATTEMPTS = 3;

/** Scan every SQL field. BLOCK findings stop the request (422); WARN findings are returned to be stored. */
export function scanFields(fields: Record<SqlField, string>): FieldWarning[] {
  const blocking: FieldWarning[] = [];
  const warnings: FieldWarning[] = [];
  for (const field of SQL_FIELDS) {
    for (const finding of scan(fields[field])) {
      const entry = { field, rule: finding.rule, line: finding.line };
      (finding.severity === 'BLOCK' ? blocking : warnings).push(entry);
    }
  }
  if (blocking.length > 0) {
    throw new AppError('SECRET_DETECTED', 'The SQL contains what looks like a secret. Remove it and save again.', blocking);
  }
  return warnings;
}

interface Deps {
  generateSlug: () => string;
}

export async function createBlueprint(
  input: CreateBlueprintInput,
  deps: Deps = { generateSlug: newSlug },
  forkedFrom: ForkedFrom | null = null,
  ownerUserId: Types.ObjectId | null = null,
): Promise<Created> {
  const warnings = scanFields(input); // throws before anything is written
  const ownerToken = newOwnerToken();
  const expiresAt = new Date(Date.now() + EXPIRY_MS[input.expiry]);

  // A 126-bit slug practically never collides, but the unique index is the real guarantee: retry on E11000.
  let blueprint = null;
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS && !blueprint; attempt++) {
    try {
      blueprint = await Blueprint.create({
        slug: deps.generateSlug(),
        ownerTokenHash: hashToken(ownerToken),
        ownerUserId,
        title: input.title,
        latestRev: 1,
        forkedFrom,
        expiresAt,
      });
    } catch (err) {
      if (!isDuplicateKey(err, 'slug')) throw err;
    }
  }
  if (!blueprint) throw new Error(`Could not allocate a unique slug after ${MAX_SLUG_ATTEMPTS} attempts`);

  try {
    await Revision.create({
      blueprintId: blueprint._id,
      rev: 1,
      schemaSql: input.schemaSql,
      seedSql: input.seedSql,
      querySql: input.querySql,
      message: input.message,
      warnings,
      expiresAt,
    });
  } catch (err) {
    // No transactions: undo the blueprint so we never leave one without its first revision.
    await Blueprint.deleteOne({ _id: blueprint._id });
    throw err;
  }

  return { slug: blueprint.slug, ownerToken, rev: 1, expiresAt: expiresAt.toISOString(), warnings };
}

export async function getBlueprint(slug: string, rev?: number, viewerUserId: Types.ObjectId | null = null): Promise<BlueprintView> {
  const blueprint = await Blueprint.findOne({ slug, ...notExpired() }).lean();
  if (!blueprint) throw notFound();

  const revision = await Revision.findOne({ blueprintId: blueprint._id, rev: rev ?? blueprint.latestRev, ...notExpired() }).lean();
  if (!revision) throw notFound();

  let author: { login: string; avatarUrl: string | null } | null = null;
  if (blueprint.showAuthor && blueprint.ownerUserId) {
    const owner = await User.findById(blueprint.ownerUserId).select('login avatarUrl').lean();
    if (owner) {
      author = { login: owner.login, avatarUrl: owner.avatarUrl ?? null };
    }
  }

  // An explicit allow-list of fields: ownerTokenHash, ownerUserId, and internal ids never leave the server.
  return {
    slug: blueprint.slug,
    title: blueprint.title,
    rev: revision.rev,
    latestRev: blueprint.latestRev,
    forkCount: blueprint.forkCount,
    forkedFrom: blueprint.forkedFrom ?? null,
    ownedByYou: Boolean(viewerUserId && blueprint.ownerUserId && blueprint.ownerUserId.equals(viewerUserId)),
    author,
    expiresAt: blueprint.expiresAt.toISOString(),
    createdAt: revision.createdAt.toISOString(),
    message: revision.message,
    schemaSql: revision.schemaSql,
    seedSql: revision.seedSql,
    querySql: revision.querySql,
    warnings: revision.warnings as FieldWarning[],
  };
}

/** Load a live blueprint and check the caller's owner token or session. 404 if missing/expired, 403 if neither matches. */
export async function loadOwnedBlueprint(slug: string, auth: OwnerAuth) {
  const blueprint = await Blueprint.findOne({ slug, ...notExpired() });
  if (!blueprint) throw notFound();

  const tokenOk = auth.token !== undefined && tokenMatches(auth.token, blueprint.ownerTokenHash);
  const userOk = auth.userId !== undefined && blueprint.ownerUserId != null && blueprint.ownerUserId.equals(auth.userId);
  if (!tokenOk && !userOk) {
    throw new AppError('FORBIDDEN', 'This owner token does not match the blueprint');
  }
  return blueprint;
}

/** Revision metadata for the history view, newest first. Bounded by MAX_REVISIONS per blueprint. */
export async function listRevisions(slug: string): Promise<RevisionList> {
  const blueprint = await Blueprint.findOne({ slug, ...notExpired() }).lean();
  if (!blueprint) throw notFound();
  const revisions = await Revision.find({ blueprintId: blueprint._id, ...notExpired() })
    .sort({ rev: -1 })
    .select({ rev: 1, message: 1, createdAt: 1, _id: 0 })
    .lean();
  return {
    slug,
    latestRev: blueprint.latestRev,
    revisions: revisions.map((r) => ({ rev: r.rev, message: r.message, createdAt: r.createdAt.toISOString() })),
  };
}

/** Hard delete. Blueprint first: every read goes through it, so its revisions and proposals become unreachable at once. */
export async function deleteBlueprint(slug: string, auth: OwnerAuth): Promise<void> {
  const blueprint = await loadOwnedBlueprint(slug, auth);
  await Blueprint.deleteOne({ _id: blueprint._id });
  await Revision.deleteMany({ blueprintId: blueprint._id });
  await Proposal.deleteMany({ parentId: blueprint._id });
}

/** Copy one revision's SQL into a brand-new blueprint (rev 1, new token). The parent can be deleted later without affecting it. */
export async function forkBlueprint(
  slug: string,
  input: { rev?: number | undefined; expiry: CreateBlueprintInput['expiry'] },
  ownerUserId: Types.ObjectId | null = null,
) {
  const source = await getBlueprint(slug, input.rev); // same 404 rules as reading
  const created = await createBlueprint(
    {
      title: source.title,
      schemaSql: source.schemaSql,
      seedSql: source.seedSql,
      querySql: source.querySql,
      message: `Forked from ${slug} rev ${source.rev}`,
      expiry: input.expiry,
    },
    undefined,
    { slug, rev: source.rev },
    ownerUserId,
  );
  // Best-effort counter for display only. If the parent expired in between, nothing to update.
  await Blueprint.updateOne({ slug, ...notExpired() }, { $inc: { forkCount: 1 } });
  return created;
}

/** Atomically links an anonymous blueprint to an account, proven by its owner token. */
export async function claimBlueprint(slug: string, userId: Types.ObjectId, token: string): Promise<{ slug: string }> {
  const bp = await Blueprint.findOne({ slug, ...notExpired() }).select('_id ownerTokenHash ownerUserId').lean();
  if (!bp) throw notFound();
  if (!tokenMatches(token, bp.ownerTokenHash)) {
    throw new AppError('FORBIDDEN', 'This owner token does not match the blueprint');
  }
  if (bp.ownerUserId) {
    if (bp.ownerUserId.equals(userId)) return { slug };
    throw new AppError('CONFLICT', 'This blueprint is already linked to another account');
  }

  const updated = await Blueprint.findOneAndUpdate(
    { _id: bp._id, ownerUserId: null, ...notExpired() },
    { $set: { ownerUserId: userId } },
    { returnDocument: 'after' },
  ).lean();

  if (!updated) {
    const current = await Blueprint.findOne({ _id: bp._id, ...notExpired() }).select('ownerUserId').lean();
    if (!current) throw notFound();
    if (current.ownerUserId?.equals(userId)) return { slug };
    throw new AppError('CONFLICT', 'This blueprint is already linked to another account');
  }

  return { slug };
}

/** Generates a new owner key and immediately invalidates the previous one. */
export async function regenerateOwnerKey(slug: string, auth: OwnerAuth): Promise<{ ownerToken: string }> {
  const bp = await loadOwnedBlueprint(slug, auth);
  const ownerToken = newOwnerToken();
  await Blueprint.findOneAndUpdate({ _id: bp._id, ...notExpired() }, { $set: { ownerTokenHash: hashToken(ownerToken) } });
  return { ownerToken };
}

/** Toggles public GitHub attribution on a blueprint (session owner only). */
export async function setShowAuthor(slug: string, userId: Types.ObjectId, showAuthor: boolean) {
  const bp = await Blueprint.findOne({ slug, ...notExpired() }).select('_id ownerUserId').lean();
  if (!bp) throw notFound();
  if (!bp.ownerUserId || !bp.ownerUserId.equals(userId)) {
    throw new AppError('FORBIDDEN', 'Link this blueprint to your account first');
  }
  await Blueprint.updateOne({ _id: bp._id }, { $set: { showAuthor } });
  return { slug, showAuthor };
}
