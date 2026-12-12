import { ArrowLeft } from 'lucide-react';
import { DiffView } from '../../components/DiffView';
import { ErrorBanner } from '../../components/ErrorBanner';
import { useCompare } from '../../core/hooks';
import { blueprintPath, navigate } from '../../core/route';
import { EmptyState, selectClasses, Skeleton, SkeletonRegion } from '../../ui';
import { NotFound } from '../NotFound';

/** Any two revisions side by side: pick base and head, see the files changed. */
export function CompareTab({ slug, base, head }: { slug: string; base: number | null; head: number | null }) {
  const compare = useCompare(slug, base, head);

  if (compare.state === 'missing') return <NotFound />;
  if (compare.state === 'loading') {
    return (
      <SkeletonRegion label="Loading comparison" className="space-y-3">
        <Skeleton className="h-10 w-96" />
        <Skeleton className="h-44 w-full rounded-lg" />
      </SkeletonRegion>
    );
  }
  if (compare.state === 'failed') return <ErrorBanner error={compare.error} />;
  if (compare.state === 'single') {
    return <EmptyState title="Only one revision so far" description="Save another revision on the SQL tab to compare changes between revisions." />;
  }

  const go = (next: { base: number; head: number }) => navigate(blueprintPath(slug, undefined, 'compare', next));
  const options = compare.revisions.map((r) => (
    <option key={r.rev} value={r.rev}>
      rev {r.rev}
      {r.message ? ` — ${r.message}` : ''}
    </option>
  ));

  return (
    <section aria-label="Compare" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-[13px]">
        <label className="flex items-center gap-2 text-fg-muted">
          base
          <select aria-label="Base revision" value={compare.base} onChange={(e) => go({ base: Number(e.target.value), head: compare.head })} className={selectClasses}>
            {options}
          </select>
        </label>
        <ArrowLeft size={15} aria-hidden="true" className="text-fg-subtle" />
        <label className="flex items-center gap-2 text-fg-muted">
          compare
          <select aria-label="Head revision" value={compare.head} onChange={(e) => go({ base: compare.base, head: Number(e.target.value) })} className={selectClasses}>
            {options}
          </select>
        </label>
      </div>
      <DiffView diff={compare.diff} />
    </section>
  );
}
