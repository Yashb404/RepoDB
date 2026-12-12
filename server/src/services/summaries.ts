import type { ActivityEvent, BlueprintSummary, ForkedFrom, MyBlueprint, MyProposal } from '@repodb/contract';
import { trusted, type Types } from 'mongoose';
import { notExpired } from '../lib/mongo.js';
import { Blueprint } from '../models/blueprint.js';
import { Proposal } from '../models/proposal.js';
import { Revision } from '../models/revision.js';

interface SummaryBlueprintDoc {
  _id: Types.ObjectId;
  slug: string;
  title: string;
  latestRev: number;
  forkCount: number;
  forkedFrom?: ForkedFrom | null | undefined;
  ownerUserId?: Types.ObjectId | null | undefined;
  showAuthor?: boolean | undefined;
  expiresAt: Date;
  createdAt: Date;
}

/** Build shared blueprint summaries in two bounded aggregations (revisions + open proposals for owned rows). */
export async function buildSummaries(
  docs: SummaryBlueprintDoc[],
  viewerUserId: Types.ObjectId | null,
): Promise<BlueprintSummary[]> {
  if (docs.length === 0) return [];

  const ids = docs.map((b) => b._id);
  const ownedSet = new Set(
    viewerUserId ? docs.filter((b) => b.ownerUserId?.equals(viewerUserId)).map((b) => b._id.toString()) : [],
  );
  const ownedIds = docs.filter((b) => ownedSet.has(b._id.toString())).map((b) => b._id);

  const [revLatest, openCounts] = await Promise.all([
    Revision.aggregate<{ _id: Types.ObjectId; updatedAt: Date; lastMessage: string }>([
      { $match: { blueprintId: { $in: ids } } },
      { $sort: { blueprintId: 1, rev: -1 } },
      { $group: { _id: '$blueprintId', updatedAt: { $first: '$createdAt' }, lastMessage: { $first: '$message' } } },
    ]),
    ownedIds.length > 0
      ? Proposal.aggregate<{ _id: Types.ObjectId; count: number }>([
          { $match: { parentId: { $in: ownedIds }, status: 'open', ...notExpired() } },
          { $group: { _id: '$parentId', count: { $sum: 1 } } },
        ])
      : Promise.resolve([]),
  ]);

  const revByBlueprint = new Map(revLatest.map((r) => [r._id.toString(), r]));
  const openByParent = new Map(openCounts.map((c) => [c._id.toString(), c.count]));

  return docs.map((b): BlueprintSummary => {
    const id = b._id.toString();
    const rev = revByBlueprint.get(id);
    return {
      slug: b.slug,
      title: b.title,
      latestRev: b.latestRev,
      forkCount: b.forkCount,
      forkedFrom: b.forkedFrom ?? null,
      openProposals: ownedSet.has(id) ? (openByParent.get(id) ?? 0) : null,
      expiresAt: b.expiresAt.toISOString(),
      createdAt: b.createdAt.toISOString(),
      updatedAt: (rev?.updatedAt ?? b.createdAt).toISOString(),
      lastMessage: rev?.lastMessage ?? '',
    };
  });
}

export async function listMyBlueprints(userId: Types.ObjectId): Promise<MyBlueprint[]> {
  const docs = await Blueprint.find({ ownerUserId: userId, ...notExpired() })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('slug title latestRev forkCount forkedFrom ownerUserId showAuthor expiresAt createdAt')
    .lean();

  const summaries = await buildSummaries(docs, userId);
  return summaries.map((summary, i): MyBlueprint => ({
    ...summary,
    showAuthor: Boolean(docs[i]?.showAuthor),
    openProposals: summary.openProposals ?? 0,
  }));
}

/**
 * Capability-gated batch summary lookup: callers already hold each slug (read capability).
 * Missing, expired, and deleted slugs are omitted identically, preserving request order.
 */
export async function lookupBlueprints(slugs: string[], viewerUserId: Types.ObjectId | null): Promise<BlueprintSummary[]> {
  const docs = await Blueprint.find({ slug: trusted({ $in: slugs }), ...notExpired() })
    .select('slug title latestRev forkCount forkedFrom ownerUserId expiresAt createdAt')
    .lean();

  const summaries = await buildSummaries(docs, viewerUserId);
  const bySlug = new Map(summaries.map((s) => [s.slug, s]));
  return slugs.map((slug) => bySlug.get(slug)).filter((s): s is BlueprintSummary => Boolean(s));
}

export async function listMyProposals(userId: Types.ObjectId, status: 'open' | 'all' = 'open'): Promise<MyProposal[]> {
  const parents = await Blueprint.find({ ownerUserId: userId, ...notExpired() })
    .select('slug title')
    .lean();
  if (parents.length === 0) return [];

  const byId = new Map(parents.map((p) => [p._id.toString(), p]));
  const ids = parents.map((p) => p._id);

  const proposals = await Proposal.find({
    parentId: trusted({ $in: ids }),
    ...(status === 'open' ? { status: 'open' } : {}),
    ...notExpired(),
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .select('parentId number title fromSlug createdAt')
    .lean();

  const out: MyProposal[] = [];
  for (const p of proposals) {
    const parent = byId.get(p.parentId.toString());
    if (!parent) continue;
    out.push({
      blueprintSlug: parent.slug,
      blueprintTitle: parent.title,
      number: p.number,
      title: p.title,
      fromSlug: p.fromSlug,
      createdAt: p.createdAt.toISOString(),
    });
  }
  return out;
}

export async function listMyActivity(userId: Types.ObjectId): Promise<ActivityEvent[]> {
  const parents = await Blueprint.find({ ownerUserId: userId, ...notExpired() })
    .select('slug title')
    .lean();
  if (parents.length === 0) return [];

  const byId = new Map(parents.map((p) => [p._id.toString(), p]));
  const bySlug = new Map(parents.map((p) => [p.slug, p]));
  const myIds = parents.map((p) => p._id);
  const mySlugs = parents.map((p) => p.slug);
  const now = new Date();

  const [revisions, forks, proposals] = await Promise.all([
    Revision.find({ blueprintId: trusted({ $in: myIds }), ...notExpired() })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('blueprintId rev message createdAt')
      .lean(),
    Blueprint.find({ 'forkedFrom.slug': trusted({ $in: mySlugs }), ...notExpired() })
      .sort({ createdAt: -1 })
      .limit(30)
      .select('forkedFrom.slug createdAt')
      .lean(),
    Proposal.aggregate<{
      number: number;
      title: string;
      status: 'open' | 'accepted' | 'declined';
      eventAt: Date;
      parentSlug: string;
      parentTitle: string;
    }>([
      {
        $match: {
          expiresAt: { $gt: now },
          $or: [{ parentId: { $in: myIds } }, { fromSlug: { $in: mySlugs } }],
        },
      },
      { $addFields: { eventAt: { $ifNull: ['$resolvedAt', '$createdAt'] } } },
      { $sort: { eventAt: -1 } },
      { $limit: 30 },
      {
        $lookup: {
          from: Blueprint.collection.name,
          localField: 'parentId',
          foreignField: '_id',
          as: 'parent',
        },
      },
      { $unwind: '$parent' },
      { $match: { 'parent.expiresAt': { $gt: now } } },
      {
        $project: {
          number: 1,
          title: 1,
          status: 1,
          eventAt: 1,
          parentSlug: '$parent.slug',
          parentTitle: '$parent.title',
        },
      },
    ]),
  ]);

  const events: ActivityEvent[] = [];

  for (const r of revisions) {
    const bp = byId.get(r.blueprintId.toString());
    if (!bp) continue;
    const ev: ActivityEvent = {
      type: 'revision',
      at: r.createdAt.toISOString(),
      blueprintSlug: bp.slug,
      blueprintTitle: bp.title,
      rev: r.rev,
    };
    if (r.message) ev.message = r.message;
    events.push(ev);
  }

  for (const f of forks) {
    const parentSlug = f.forkedFrom?.slug;
    if (!parentSlug) continue;
    const parent = bySlug.get(parentSlug);
    if (!parent) continue;
    events.push({
      type: 'fork',
      at: f.createdAt.toISOString(),
      blueprintSlug: parent.slug,
      blueprintTitle: parent.title,
    });
  }

  for (const p of proposals) {
    const type: ActivityEvent['type'] =
      p.status === 'accepted' ? 'proposal_accepted' : p.status === 'declined' ? 'proposal_declined' : 'proposal_opened';
    events.push({
      type,
      at: p.eventAt.toISOString(),
      blueprintSlug: p.parentSlug,
      blueprintTitle: p.parentTitle,
      proposalNumber: p.number,
      message: p.title,
    });
  }

  events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return events.slice(0, 30);
}
