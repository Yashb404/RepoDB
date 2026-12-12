import type { BlueprintView, ProposalSummary } from '@repodb/contract';
import { ArrowLeft, GitMerge, GitPullRequest, GitPullRequestClosed, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { DiffView } from '../../components/DiffView';
import { ErrorBanner } from '../../components/ErrorBanner';
import { Link } from '../../components/Link';
import type { ApiError } from '../../core/errors';
import { useProposal } from '../../core/hooks';
import { blueprintPath, navigate } from '../../core/route';
import type { RunInput } from '../../core/runner/types';
import { Badge, Button, Dialog, EmptyState, RelativeTime, Skeleton, SkeletonRegion } from '../../ui';
import { toast } from '../../core/toast';
import { PROPOSAL_TONE } from './proposalTone';

const STATUS_ICON = { open: GitPullRequest, accepted: GitMerge, declined: GitPullRequestClosed } as const;
const STATUS_COLOR = { open: 'text-brand', accepted: 'text-ok', declined: 'text-danger' } as const;

type ListProps = { slug: string; proposals: ProposalSummary[] | null; error: ApiError | null };

/** Incoming proposals, open first, like a pull-request list. */
export function ProposalList({ slug, proposals, error }: ListProps) {
  const [filter, setFilter] = useState<'open' | 'closed'>('open');
  if (error) return <ErrorBanner error={error} />;
  if (!proposals) {
    return (
      <SkeletonRegion label="Loading proposals" className="space-y-3 rounded-lg border border-border bg-surface p-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </SkeletonRegion>
    );
  }
  if (proposals.length === 0) {
    return <EmptyState title="No proposals yet" description="When someone forks this blueprint and proposes changes, their proposals appear here." />;
  }

  const open = proposals.filter((p) => p.status === 'open');
  const closed = proposals.filter((p) => p.status !== 'open');
  const shown = filter === 'open' ? open : closed;

  return (
    <section aria-label="Proposals" className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex items-center gap-4 border-b border-border bg-surface-2 px-4 py-2.5 text-[13px]">
        {(['open', 'closed'] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`flex cursor-pointer items-center gap-1.5 ${filter === f ? 'font-medium text-fg' : 'text-fg-muted hover:text-fg'}`}
          >
            {f === 'open' ? <GitPullRequest size={15} aria-hidden="true" /> : <GitPullRequestClosed size={15} aria-hidden="true" />}
            {f === 'open' ? open.length : closed.length} {f === 'open' ? 'Open' : 'Closed'}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-fg-muted">No {filter} proposals.</p>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map((p) => {
            const Icon = STATUS_ICON[p.status];
            return (
              <li key={p.number} className="flex items-start gap-3 px-4 py-3">
                <Icon size={16} aria-hidden="true" className={`mt-0.5 shrink-0 ${STATUS_COLOR[p.status]}`} />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={blueprintPath(slug, undefined, 'proposals', { proposalNumber: p.number })}
                      className="text-sm font-medium text-fg hover:text-brand-fg hover:underline"
                    >
                      {p.title}
                    </Link>
                    <Badge tone={PROPOSAL_TONE[p.status]}>{p.status}</Badge>
                  </div>
                  <p className="text-xs text-fg-subtle">
                    #{p.number} opened <RelativeTime iso={p.createdAt} /> from <code className="font-code">{p.fromSlug.slice(0, 8)}…</code> rev {p.fromRev}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type DetailProps = { blueprint: BlueprintView; proposalNumber: number; parentHead: RunInput; isOwner: boolean };

/** One proposal: what it says, the files it changes against the current head, and the merge box. */
export function ProposalDetailView({ blueprint, proposalNumber, parentHead, isOwner }: DetailProps) {
  const proposal = useProposal(blueprint.slug, proposalNumber, isOwner, blueprint.ownedByYou, parentHead);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const detail = proposal.detail;

  const accept = async () => {
    const res = await proposal.accept();
    if (!res) return;
    setConfirmOpen(false);
    toast(`Proposal #${res.number} accepted`, { tone: 'ok' });
    navigate(blueprintPath(blueprint.slug, res.rev));
  };

  const decline = async () => {
    const ok = await proposal.decline();
    if (ok) toast('Proposal declined', { tone: 'info' });
  };

  return (
    <section aria-label="Proposal" className="space-y-5">
      <Link to={blueprintPath(blueprint.slug, undefined, 'proposals')} className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden="true" />
        All proposals
      </Link>
      {proposal.error && <ErrorBanner error={proposal.error} />}
      {!detail ? (
        <SkeletonRegion label="Loading proposal" className="space-y-4">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </SkeletonRegion>
      ) : (
        <>
          <div className="space-y-2 border-b border-border pb-4">
            <h2 className="text-xl font-semibold tracking-tight text-fg">
              {detail.title} <span className="font-normal text-fg-subtle">#{detail.number}</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
              <Badge tone={PROPOSAL_TONE[detail.status]}>{detail.status}</Badge>
              <span>
                from <code className="font-code text-xs">{detail.fromSlug}</code> rev {detail.fromRev} · opened <RelativeTime iso={detail.createdAt} />
              </span>
            </div>
          </div>

          {detail.body && (
            <div className="rounded-lg border border-border bg-surface px-4 py-3 text-[13px] leading-relaxed whitespace-pre-wrap text-fg">{detail.body}</div>
          )}

          {detail.revisionsSinceBase > 0 && detail.status === 'open' && (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-[13px] text-warn">
              <TriangleAlert size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                The blueprint has {detail.revisionsSinceBase} new revision{detail.revisionsSinceBase === 1 ? '' : 's'} since this fork. Accepting replaces the
                current head with this proposal&apos;s SQL.
              </span>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-medium text-fg">Files changed against the current head</h3>
            {proposal.diff && <DiffView diff={proposal.diff} />}
          </div>

          {detail.status === 'open' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/40 bg-brand/5 px-4 py-3.5">
              <div className="flex items-center gap-3">
                <GitMerge size={18} aria-hidden="true" className="text-brand" />
                <div>
                  <p className="text-sm font-medium text-fg">Accept this proposal</p>
                  <p className="text-xs text-fg-muted">Adds a new revision with the proposal&apos;s SQL. Nothing is merged line by line.</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="secondary" disabled={proposal.busy !== null} onClick={() => void decline()}>
                  {proposal.busy === 'decline' ? 'Declining…' : 'Decline'}
                </Button>
                <Button variant="primary" disabled={proposal.busy !== null} onClick={() => setConfirmOpen(true)}>
                  Accept
                </Button>
              </div>
            </div>
          )}

          <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} title={`Accept proposal #${detail.number}?`}>
            <div className="space-y-4">
              <p className="text-[13px] text-fg-muted">
                This appends a new revision to <strong className="font-medium text-fg">{blueprint.title}</strong> with this proposal&apos;s SQL.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" disabled={proposal.busy !== null} onClick={() => void accept()}>
                  {proposal.busy === 'accept' ? 'Accepting…' : 'Confirm accept'}
                </Button>
              </div>
            </div>
          </Dialog>
        </>
      )}
    </section>
  );
}
