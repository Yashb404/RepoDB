import type { MyBlueprint } from '@repodb/contract';
import { ArrowUpRight, Clock, Database, GitFork, History, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { signInHref } from '../core/auth';
import { useMyBlueprints } from '../core/hooks';
import { PRESETS } from '../core/presets';
import { blueprintPath, playgroundPath } from '../core/route';
import { timeUntil } from '../core/time';
import { Badge, Button, buttonClasses, EmptyState, GitHubMark, inputClasses, RelativeTime, selectClasses } from '../ui';

const DAY_MS = 24 * 3600 * 1000;

export function DashboardPage() {
  const { enabled, authLoading, user, serverList, localEntries, unlinked, error, claimStatus, claiming, linkAll } = useMyBlueprints();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'newest' | 'expiring'>('newest');
  const [now] = useState(() => Date.now());

  const filtered = useMemo(() => {
    if (!serverList) return [];
    const q = search.trim().toLowerCase();
    const list = q ? serverList.filter((b) => b.title.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)) : [...serverList];
    if (sort === 'expiring') list.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    return list;
  }, [serverList, search, sort]);

  if (authLoading) return <p className="py-6 text-[13px] text-fg-muted">Loading dashboard…</p>;

  const expiringSoon = (bp: MyBlueprint) => new Date(bp.expiresAt).getTime() - now < DAY_MS;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-fg">{user ? `Welcome back, @${user.login}` : 'Dashboard'}</h1>
        <p className="mt-1 text-[13px] text-fg-muted">
          {user ? 'Blueprints linked to your account, on every device.' : 'Blueprints saved in this browser. Sign in to keep them on every device.'}
        </p>
      </div>

      {error && <ErrorBanner error={error} />}

      {user && serverList && (
        <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={<Database size={16} />} label="Blueprints" value={serverList.length} />
          <Stat icon={<History size={16} />} label="Revisions saved" value={serverList.reduce((n, b) => n + b.latestRev, 0)} />
          <Stat icon={<GitFork size={16} />} label="Forks by others" value={serverList.reduce((n, b) => n + b.forkCount, 0)} />
          <Stat icon={<Clock size={16} />} label="Expire within a day" value={serverList.filter(expiringSoon).length} warn />
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {user ? (
          <section aria-label="Your blueprints" className="overflow-hidden rounded-xl border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-fg">Your blueprints</h2>
              {serverList && serverList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-subtle" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter by title or slug"
                      aria-label="Filter blueprints"
                      className={`${inputClasses} h-8 w-56 pl-8`}
                    />
                  </div>
                  <select aria-label="Sort blueprints" value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'expiring')} className={selectClasses}>
                    <option value="newest">Newest first</option>
                    <option value="expiring">Expiring soonest</option>
                  </select>
                </div>
              )}
            </div>

            {!serverList ? (
              <p className="px-4 py-6 text-[13px] text-fg-muted">Loading…</p>
            ) : filtered.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title={serverList.length === 0 ? 'No blueprints yet' : 'No matching blueprints'}
                  description={
                    serverList.length === 0
                      ? 'Save a blueprint in the playground and it will appear here on every device.'
                      : 'Try clearing your filter.'
                  }
                  action={
                    serverList.length === 0 ? (
                      <Link to={playgroundPath()} className={buttonClasses('primary')}>
                        Create your first blueprint
                      </Link>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filtered.map((bp) => (
                  <li key={bp.slug} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-surface-2/50">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={blueprintPath(bp.slug)} className="truncate text-sm font-medium text-fg hover:text-brand-fg hover:underline">
                          {bp.title}
                        </Link>
                        {bp.showAuthor && <Badge tone="accent">Author shown</Badge>}
                      </div>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-subtle">
                        <code className="font-code">{bp.slug}</code>
                        {bp.forkedFrom && <span>forked from {bp.forkedFrom.slug.slice(0, 8)}…@{bp.forkedFrom.rev}</span>}
                        <span>
                          created <RelativeTime iso={bp.createdAt} />
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-fg-muted tabular-nums">
                      <span className="inline-flex items-center gap-1" title="Revisions">
                        <History size={13} aria-hidden="true" />
                        {bp.latestRev} rev{bp.latestRev === 1 ? '' : 's'}
                      </span>
                      <span className="inline-flex items-center gap-1" title="Forks">
                        <GitFork size={13} aria-hidden="true" />
                        {bp.forkCount} fork{bp.forkCount === 1 ? '' : 's'}
                      </span>
                      <Badge tone={expiringSoon(bp) ? 'warn' : 'neutral'}>expires {timeUntil(bp.expiresAt)}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-fg">Saved in this browser</h2>
            {localEntries.length === 0 ? (
              <EmptyState
                title="No blueprints saved in this browser"
                description="Save a blueprint in the playground to keep its link and owner key here."
                action={
                  <Link to={playgroundPath()} className={buttonClasses('primary')}>
                    Open playground
                  </Link>
                }
              />
            ) : (
              <EntryList entries={localEntries} />
            )}
          </section>
        )}

        <aside className="space-y-4">
          {user && (claimStatus || unlinked.length > 0) && (
            <Panel title="In this browser, not linked">
              {claimStatus && <p className="text-xs text-ok">{claimStatus}</p>}
              {unlinked.length > 0 && (
                <>
                  <p className="text-xs text-fg-muted">
                    Saved anonymously here. Link them so you can edit from any device without the owner key.
                  </p>
                  <EntryList entries={unlinked} compact />
                  <Button variant="primary" className="w-full" disabled={claiming} onClick={() => void linkAll()}>
                    {claiming ? 'Linking…' : 'Link all to my account'}
                  </Button>
                </>
              )}
            </Panel>
          )}

          {!user && enabled && (
            <Panel title="Sign in with GitHub">
              <ul className="space-y-1.5 text-[13px] text-fg-muted">
                <li>Edit your blueprints from any device</li>
                <li>No owner keys to keep track of</li>
                <li>Links that last up to 90 days</li>
                <li>Optional GitHub name on what you share</li>
              </ul>
              <a href={signInHref('/me')} className={`${buttonClasses('primary')} w-full gap-2`}>
                <GitHubMark size={15} />
                Sign in with GitHub
              </a>
            </Panel>
          )}

          <Panel title="Start from an example">
            <ul className="-mx-2 space-y-0.5">
              {PRESETS.map((preset) => (
                <li key={preset.id}>
                  <Link to={playgroundPath(preset.id)} className="group flex items-start gap-2 rounded-md px-2 py-2 hover:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] text-fg">{preset.title}</span>
                      <span className="line-clamp-1 block text-xs text-fg-subtle">{preset.blurb}</span>
                    </span>
                    <ArrowUpRight size={14} aria-hidden="true" className="mt-0.5 text-fg-subtle group-hover:text-brand" />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, warn = false }: { icon: ReactNode; label: string; value: number; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="flex items-center gap-2 text-xs text-fg-muted">
        <span aria-hidden="true" className={warn && value > 0 ? 'text-warn' : 'text-brand'}>
          {icon}
        </span>
        {label}
      </p>
      <p className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${warn && value > 0 ? 'text-warn' : 'text-fg'}`}>{value}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function EntryList({ entries, compact = false }: { entries: { slug: string; title: string; savedAt: string }[]; compact?: boolean }) {
  return (
    <ul className={compact ? 'space-y-1' : 'divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface'}>
      {entries.map((entry) => (
        <li key={entry.slug} className={compact ? '' : 'flex flex-wrap items-center justify-between gap-3 px-4 py-3'}>
          <div className="min-w-0">
            <Link to={blueprintPath(entry.slug)} className="text-sm font-medium text-fg hover:text-brand-fg hover:underline">
              {entry.title}
            </Link>
            <p className="text-xs text-fg-subtle">
              saved <RelativeTime iso={entry.savedAt} />
            </p>
          </div>
          {!compact && <code className="font-code text-xs text-fg-subtle">{entry.slug}</code>}
        </li>
      ))}
    </ul>
  );
}
