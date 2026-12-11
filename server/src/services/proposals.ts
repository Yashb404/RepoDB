import type {
  AcceptProposalResult,
  CreateProposalResult,
  DeclineProposalResult,
  FieldWarning,
  ProposalDetail,
  ProposalSummary,
} from '@repodb/contract';
import type { Types } from 'mongoose';
import { AppError, notFound } from '../errors.js';
import type { OwnerAuth } from '../lib/auth.js';
import { tokenMatches } from '../lib/capabilities.js';
import { isDuplicateKey, notExpired } from '../lib/mongo.js';
import { MAX_CHARS } from '../limits.js';
import { Blueprint } from '../models/blueprint.js';
import { Proposal } from '../models/proposal.js';
import { Revision } from '../models/revision.js';
import type { CreateProposalInput } from '../schemas.js';
import { loadOwnedBlueprint, scanFields } from './blueprints.js';
import { appendRevision } from './revisions.js';

const MAX_OPEN_PROPOSALS = 50;
const MAX_PROPOSAL_RETRIES = 25;
const jitter = () => new Promise((resolve) => setTimeout(resolve, 5 + Math.random() * 15));

function isOwnerOf(
  bp: { ownerTokenHash: string; ownerUserId?: Types.ObjectId | null | undefined },
  auth: OwnerAuth,
): boolean {
  const tokenOk = auth.token !== undefined && tokenMatches(auth.token, bp.ownerTokenHash);
  const userOk = auth.userId !== undefined && bp.ownerUserId != null && bp.ownerUserId.equals(auth.userId);
  return tokenOk || userOk;
}

export async function createProposal(
  parentSlug: string,
  auth: OwnerAuth,
  input: CreateProposalInput,
): Promise<CreateProposalResult> {
  // 1. Parent live
  const parent = await Blueprint.findOne({ slug: parentSlug, ...notExpired() }).lean();
  if (!parent) throw notFound();

  // 2. Fork live & owned
  const fork = await loadOwnedBlueprint(input.fromSlug, auth);

  // 3. Only a direct fork can propose
  if (fork.forkedFrom?.slug !== parentSlug) {
    throw new AppError('VALIDATION_ERROR', 'Only a direct fork can propose to this blueprint');
  }

  // 4. Copy fromRev (default: fork's latest) and rescan
  const targetRev = input.fromRev ?? fork.latestRev;
  const forkRev = await Revision.findOne({ blueprintId: fork._id, rev: targetRev, ...notExpired() }).lean();
  if (!forkRev) throw notFound();

  const sql = { schemaSql: forkRev.schemaSql, seedSql: forkRev.seedSql, querySql: forkRev.querySql };
  const warnings = scanFields(sql);

  // 5. Reject if identical to parent's current head
  const parentHead = await Revision.findOne({ blueprintId: parent._id, rev: parent.latestRev, ...notExpired() }).lean();
  if (
    parentHead &&
    parentHead.schemaSql === sql.schemaSql &&
    parentHead.seedSql === sql.seedSql &&
    parentHead.querySql === sql.querySql
  ) {
    throw new AppError('VALIDATION_ERROR', 'Nothing to propose: identical to the current head');
  }

  // 6. Cap at 50 open proposals per parent
  const openCount = await Proposal.countDocuments({ parentId: parent._id, status: 'open', ...notExpired() });
  if (openCount >= MAX_OPEN_PROPOSALS) {
    throw new AppError('CONFLICT', `A blueprint can have at most ${MAX_OPEN_PROPOSALS} open proposals`);
  }

  // 7. Gap-free proposal number allocation (same algorithm as appendRevision)
  for (let attempt = 0; attempt <= MAX_PROPOSAL_RETRIES; attempt++) {
    const latest = await Proposal.findOne({ parentId: parent._id }).sort({ number: -1 }).select({ number: 1 }).lean();
    const num = (latest?.number ?? 0) + 1;
    try {
      await Proposal.create({
        parentId: parent._id,
        number: num,
        fromSlug: fork.slug,
        fromRev: targetRev,
        baseRev: fork.forkedFrom.rev,
        title: input.title,
        body: input.body,
        ...sql,
        warnings,
        status: 'open',
        expiresAt: parent.expiresAt,
      });
      return { number: num, status: 'open' };
    } catch (err) {
      if (!isDuplicateKey(err, 'number')) throw err;
      await jitter();
    }
  }
  throw new AppError('CONFLICT', 'Too many simultaneous proposals. Try again.');
}

export async function listProposals(
  parentSlug: string,
  auth: OwnerAuth,
  query: { status: 'open' | 'all'; from?: string | undefined },
): Promise<ProposalSummary[]> {
  let parentId: Types.ObjectId;
  if (query.from) {
    await loadOwnedBlueprint(query.from, auth);
    const parent = await Blueprint.findOne({ slug: parentSlug, ...notExpired() }).select('_id').lean();
    if (!parent) throw notFound();
    parentId = parent._id;
  } else {
    const parent = await loadOwnedBlueprint(parentSlug, auth);
    parentId = parent._id;
  }

  const filter: Record<string, unknown> = {
    parentId,
    ...notExpired(),
    ...(query.status === 'open' && { status: 'open' }),
    ...(query.from && { fromSlug: query.from }),
  };

  const docs = await Proposal.find(filter)
    .sort({ number: -1 })
    .limit(100)
    .select('number title status fromSlug fromRev baseRev acceptedRev createdAt resolvedAt -_id')
    .lean();

  return docs.map((p) => ({
    number: p.number,
    title: p.title,
    status: p.status,
    fromSlug: p.fromSlug,
    fromRev: p.fromRev,
    baseRev: p.baseRev,
    acceptedRev: p.acceptedRev ?? null,
    createdAt: p.createdAt.toISOString(),
    resolvedAt: p.resolvedAt ? p.resolvedAt.toISOString() : null,
  }));
}

export async function getProposal(parentSlug: string, num: number, auth: OwnerAuth): Promise<ProposalDetail> {
  const parent = await Blueprint.findOne({ slug: parentSlug, ...notExpired() }).lean();
  if (!parent) throw notFound();

  const proposal = await Proposal.findOne({ parentId: parent._id, number: num, ...notExpired() }).lean();

  // Authorize before revealing existence: anyone who is neither the parent owner nor this proposal's
  // fork owner gets the same 403 whether or not proposal #num exists, so numbers can't be probed.
  if (!isOwnerOf(parent, auth)) {
    const fork = proposal ? await Blueprint.findOne({ slug: proposal.fromSlug, ...notExpired() }).lean() : null;
    if (!fork || !isOwnerOf(fork, auth)) {
      throw new AppError('FORBIDDEN', 'You do not have access to this proposal');
    }
  }
  if (!proposal) throw notFound();

  return {
    number: proposal.number,
    title: proposal.title,
    status: proposal.status,
    fromSlug: proposal.fromSlug,
    fromRev: proposal.fromRev,
    baseRev: proposal.baseRev,
    acceptedRev: proposal.acceptedRev ?? null,
    createdAt: proposal.createdAt.toISOString(),
    resolvedAt: proposal.resolvedAt ? proposal.resolvedAt.toISOString() : null,
    body: proposal.body,
    schemaSql: proposal.schemaSql,
    seedSql: proposal.seedSql,
    querySql: proposal.querySql,
    warnings: proposal.warnings as FieldWarning[],
    parentLatestRev: parent.latestRev,
    revisionsSinceBase: parent.latestRev - proposal.baseRev,
  };
}

export async function acceptProposal(
  parentSlug: string,
  num: number,
  auth: OwnerAuth,
  now: () => number = Date.now,
): Promise<AcceptProposalResult> {
  const parent = await loadOwnedBlueprint(parentSlug, auth);

  const claimed = await Proposal.findOneAndUpdate(
    { parentId: parent._id, number: num, status: 'open', ...notExpired() },
    { $set: { status: 'accepted', resolvedAt: new Date(now()) } },
    { returnDocument: 'after' },
  ).lean();

  if (!claimed) {
    const existing = await Proposal.findOne({ parentId: parent._id, number: num, ...notExpired() }).select('_id').lean();
    if (!existing) throw notFound();
    throw new AppError('CONFLICT', 'Proposal is already resolved');
  }

  try {
    const message = `Merge proposal #${num}: ${claimed.title}`.slice(0, MAX_CHARS.message);
    const saved = await appendRevision(parent, {
      schemaSql: claimed.schemaSql,
      seedSql: claimed.seedSql,
      querySql: claimed.querySql,
      message,
    });
    await Proposal.updateOne({ _id: claimed._id }, { $set: { acceptedRev: saved.rev } });
    return { number: num, status: 'accepted', rev: saved.rev };
  } catch (err) {
    await Proposal.updateOne({ _id: claimed._id }, { $set: { status: 'open', resolvedAt: null } });
    throw err;
  }
}

export async function declineProposal(
  parentSlug: string,
  num: number,
  auth: OwnerAuth,
  now: () => number = Date.now,
): Promise<DeclineProposalResult> {
  const parent = await loadOwnedBlueprint(parentSlug, auth);

  const declined = await Proposal.findOneAndUpdate(
    { parentId: parent._id, number: num, status: 'open', ...notExpired() },
    { $set: { status: 'declined', resolvedAt: new Date(now()) } },
    { returnDocument: 'after' },
  ).lean();

  if (!declined) {
    const existing = await Proposal.findOne({ parentId: parent._id, number: num, ...notExpired() }).select('_id').lean();
    if (!existing) throw notFound();
    throw new AppError('CONFLICT', 'Proposal is already resolved');
  }

  return { number: num, status: 'declined' };
}
