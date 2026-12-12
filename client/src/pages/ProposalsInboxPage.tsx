import { GitPullRequest } from 'lucide-react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { signInHref } from '../core/auth';
import { useMyProposals } from '../core/hooks';
import { blueprintPath, myProposalsPath } from '../core/route';
import { Badge, buttonClasses, EmptyState, GitHubMark, RelativeTime, Skeleton, SkeletonRegion } from '../ui';

export function ProposalsInboxPage() {
  const { enabled, authLoading, user, loading, items, groups, error } = useMyProposals();

  if (authLoading || loading) {
    return (
      <SkeletonRegion label="Loading proposals" className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </SkeletonRegion>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto mt-10 max-w-md">
        <EmptyState
          title="Sign in to view open proposals"
          description="Proposals sent to your blueprints appear here once you sign in with GitHub."
          action={
            enabled ? (
              <a href={signInHref(myProposalsPath)} className={`${buttonClasses('primary')} gap-2`}>
                <GitHubMark size={15} />
                Sign in with GitHub
              </a>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg">Proposals</h1>
          <p className="mt-1 text-[13px] text-fg-muted">Open change proposals waiting on your blueprints.</p>
        </div>
        <Badge tone={items.length > 0 ? 'accent' : 'neutral'}>{items.length} open</Badge>
      </div>

      {error && <ErrorBanner error={error} />}

      {groups.length === 0 ? (
        <EmptyState
          title="No open proposals"
          description="When someone forks one of your blueprints and submits changes, their proposal will appear here."
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.slug} aria-label={group.title} className="rounded-xl border border-border bg-surface">
              <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                <Link to={blueprintPath(group.slug, undefined, 'proposals')} className="text-sm font-semibold text-fg hover:text-brand-fg hover:underline">
                  {group.title}
                </Link>
                <Badge tone="accent">{group.proposals.length} open</Badge>
              </div>
              <ul className="divide-y divide-border">
                {group.proposals.map((p) => (
                  <li key={`${p.blueprintSlug}-${p.number}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2/50">
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        to={blueprintPath(p.blueprintSlug, undefined, 'proposals', { proposalNumber: p.number })}
                        className="inline-flex items-center gap-2 text-sm font-medium text-fg hover:text-brand-fg hover:underline"
                      >
                        <GitPullRequest size={14} aria-hidden="true" className="text-brand" />
                        <span>{p.title}</span>
                      </Link>
                      <p className="text-xs text-fg-subtle">
                        #{p.number} · from <code className="font-code">{p.fromSlug.slice(0, 8)}…</code> · opened <RelativeTime iso={p.createdAt} />
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
