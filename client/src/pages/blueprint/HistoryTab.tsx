import type { RevisionList, RevisionSummary } from '@repodb/contract';
import { GitCommitHorizontal } from 'lucide-react';
import { Link } from '../../components/Link';
import { blueprintPath } from '../../core/route';
import { Badge, buttonClasses, RelativeTime, Skeleton, SkeletonRegion } from '../../ui';

/** Revisions as a commit list, newest first, grouped by the day they were saved. */
export function HistoryTab({ slug, revList, currentRev }: { slug: string; revList: RevisionList | null; currentRev: number }) {
  if (!revList) {
    return (
      <SkeletonRegion label="Loading history" className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </SkeletonRegion>
    );
  }

  const groups = new Map<string, RevisionSummary[]>();
  for (const r of revList.revisions) {
    const day = new Date(r.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    groups.set(day, [...(groups.get(day) ?? []), r]);
  }

  return (
    <section aria-label="History" className="space-y-6">
      {[...groups].map(([day, revisions]) => (
        <div key={day} className="relative pl-6">
          <span aria-hidden="true" className="absolute top-1 bottom-0 left-[7px] w-px bg-border" />
          <h2 className="relative -ml-6 flex items-center gap-2 pb-2.5 text-[13px] text-fg-muted">
            <GitCommitHorizontal size={15} aria-hidden="true" className="bg-bg text-fg-subtle" />
            Revisions on {day}
          </h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {revisions.map((r) => (
              <li key={r.rev} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={blueprintPath(slug, r.rev)} className="truncate text-sm font-medium text-fg hover:text-brand-fg hover:underline">
                      {r.message || 'No message'}
                    </Link>
                    {r.rev === revList.latestRev && <Badge tone="ok">Latest</Badge>}
                    {r.rev === currentRev && r.rev !== revList.latestRev && <Badge tone="accent">Viewing</Badge>}
                  </div>
                  <p className="text-xs text-fg-subtle">
                    <span className="font-code">rev {r.rev}</span> · saved <RelativeTime iso={r.createdAt} />
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {r.rev > 1 && (
                    <Link to={blueprintPath(slug, undefined, 'compare', { base: r.rev - 1, head: r.rev })} className={buttonClasses('ghost', 'sm')}>
                      Compare with previous
                    </Link>
                  )}
                  <Link to={blueprintPath(slug, r.rev)} className={buttonClasses('secondary', 'sm')}>
                    View
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
