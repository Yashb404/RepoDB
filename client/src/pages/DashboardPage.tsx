import type { MyBlueprint } from '@repodb/contract';
import { ArrowUpRight, CheckCircle2, Circle, Database, GitFork, GitPullRequest, History, MoreHorizontal, Pin, PinOff, Search, X } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { signInHref } from '../core/auth';
import { partitionPinned, sortBlueprints, type DashboardSort } from '../core/dashboard';
import { useMyBlueprints, useOnboarding, usePins } from '../core/hooks';
import { PRESETS } from '../core/presets';
import { blueprintPath, playgroundPath } from '../core/route';
import { preloadEngine } from '../core/runner/preload';
import { timeUntil } from '../core/time';
import { toast } from '../core/toast';
import {
  Badge,
  Button,
  buttonClasses,
  ConfirmDangerDialog,
  EmptyState,
  GitHubMark,
  inputClasses,
  Menu,
  menuItemClasses,
  RelativeTime,
  selectClasses,
  Skeleton,
  SkeletonRegion,
} from '../ui';

const DAY_MS = 24 * 3600 * 1000;

export function DashboardPage() {
  const { enabled, authLoading, user, serverList, localEntries, unlinked, openProposalTotal, error, claimStatus, claiming, deleting, linkAll, remove } =
    useMyBlueprints();
  const { pinned, toggle: togglePin } = usePins();
  const onboarding = useOnboarding({ serverList, localEntries });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<DashboardSort>('updated');
  const [pendingDelete, setPendingDelete] = useState<MyBlueprint | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    preloadEngine();
  }, []);

  const filtered = useMemo(() => {
    if (!serverList) return [];
    const q = search.trim().toLowerCase();
    const list = q ? serverList.filter((b) => b.title.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)) : serverList;
    return sortBlueprints(list, sort, pinned);
  }, [serverList, search, sort, pinned]);

  const sortedLocalEntries = useMemo(() => partitionPinned(localEntries, (e) => e.slug, pinned), [localEntries, pinned]);

  const needsReview = useMemo(() => {
    if (!serverList) return [];
    return serverList
      .filter((b) => b.openProposals > 0)
      .sort((a, b) => b.openProposals - a.openProposals)
      .slice(0, 5);
  }, [serverList]);

  if (authLoading) {
    return (
      <SkeletonRegion label="Loading dashboard" className="space-y-8">
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="space-y-3 rounded-xl border border-border bg-surface p-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </SkeletonRegion>
    );
  }

  const expiringSoon = (bp: MyBlueprint) => new Date(bp.expiresAt).getTime() - now < DAY_MS;

  const copyBlueprintLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${blueprintPath(slug)}`);
      toast('Link copied', { tone: 'ok' });
    } catch {
      // Clipboard unavailable
    }
  };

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
          <Stat icon={<GitPullRequest size={16} />} label="Open proposals" value={openProposalTotal} />
        </section>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-6">
          {onboarding.visible && (
            <section aria-label="Getting started" className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-fg">Getting started</h2>
                  <Badge>
                    {onboarding.doneCount} of {onboarding.totalCount}
                  </Badge>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss checklist"
                  onClick={onboarding.dismiss}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {onboarding.steps.map((step) => {
                  const content = (
                    <>
                      {step.done ? (
                        <CheckCircle2 size={15} aria-hidden="true" className="shrink-0 text-ok" />
                      ) : (
                        <Circle size={15} aria-hidden="true" className="shrink-0 text-fg-subtle" />
                      )}
                      <span className={step.done ? 'text-fg-muted line-through' : 'text-fg'}>{step.label}</span>
                    </>
                  );
                  return (
                    <li key={step.id}>
                      {step.external ? (
                        <a
                          href={step.to}
                          className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-[13px] hover:bg-surface-2"
                        >
                          {content}
                        </a>
                      ) : (
                        <Link
                          to={step.to}
                          className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-[13px] hover:bg-surface-2"
                        >
                          {content}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {user ? (
          <section aria-label="Your blueprints" className="rounded-xl border border-border bg-surface">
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
                  <select aria-label="Sort blueprints" value={sort} onChange={(e) => setSort(e.target.value as DashboardSort)} className={selectClasses}>
                    <option value="updated">Recently updated</option>
                    <option value="newest">Newest first</option>
                    <option value="expiring">Expiring soonest</option>
                  </select>
                </div>
              )}
            </div>

            {!serverList ? (
              <SkeletonRegion label="Loading blueprints" className="divide-y divide-border">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3.5 w-64" />
                    </div>
                    <Skeleton className="h-6 w-32" />
                  </div>
                ))}
              </SkeletonRegion>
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
                {filtered.map((bp, index) => {
                  const isPinned = pinned.has(bp.slug);
                  const showPinnedDivider = index > 0 && !isPinned && pinned.has(filtered[index - 1]!.slug);
                  return (
                    <Fragment key={bp.slug}>
                      {showPinnedDivider && (
                        <li
                          role="presentation"
                          className="bg-surface-2/60 px-4 py-1 text-[11px] font-medium text-fg-subtle"
                        >
                          Pinned
                        </li>
                      )}
                      <li className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-surface-2/50">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link to={blueprintPath(bp.slug)} className="truncate text-sm font-medium text-fg hover:text-brand-fg hover:underline">
                              {bp.title}
                            </Link>
                            {bp.showAuthor && <Badge tone="accent">Author shown</Badge>}
                            {bp.openProposals > 0 && (
                              <Link to={blueprintPath(bp.slug, undefined, 'proposals')} className="hover:opacity-90">
                                <Badge tone="accent">{bp.openProposals} open</Badge>
                              </Link>
                            )}
                          </div>
                          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-subtle">
                            <code className="font-code">{bp.slug}</code>
                            {bp.forkedFrom && <span>forked from {bp.forkedFrom.slug.slice(0, 8)}…@{bp.forkedFrom.rev}</span>}
                            <span>
                              {bp.updatedAt !== bp.createdAt ? (
                                <>
                                  updated <RelativeTime iso={bp.updatedAt} />
                                </>
                              ) : (
                                <>
                                  created <RelativeTime iso={bp.createdAt} />
                                </>
                              )}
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
                          <button
                            type="button"
                            aria-pressed={isPinned}
                            aria-label={isPinned ? `Unpin ${bp.title}` : `Pin ${bp.title}`}
                            onClick={() => togglePin(bp.slug)}
                            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent hover:border-border hover:bg-surface-2 ${
                              isPinned ? 'text-brand' : 'text-fg-muted hover:text-fg'
                            }`}
                          >
                            {isPinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                          </button>
                          <Menu
                            trigger={<MoreHorizontal size={15} />}
                            triggerAriaLabel={`Actions for ${bp.title}`}
                            triggerClassName="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent text-fg-muted hover:border-border hover:bg-surface-2 hover:text-fg"
                          >
                            {(close) => (
                              <>
                                <Link to={blueprintPath(bp.slug)} role="menuitem" className={menuItemClasses} onClick={close}>
                                  Open
                                </Link>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className={menuItemClasses}
                                  onClick={() => {
                                    void copyBlueprintLink(bp.slug);
                                    close();
                                  }}
                                >
                                  Copy link
                                </button>
                                <Link
                                  to={blueprintPath(bp.slug, undefined, 'history')}
                                  role="menuitem"
                                  className={menuItemClasses}
                                  onClick={close}
                                >
                                  Open history
                                </Link>
                                <button
                                  type="button"
                                  role="menuitem"
                                  className={`${menuItemClasses} text-danger hover:text-danger`}
                                  onClick={() => {
                                    setPendingDelete(bp);
                                    close();
                                  }}
                                >
                                  Delete…
                                </button>
                              </>
                            )}
                          </Menu>
                        </div>
                      </li>
                    </Fragment>
                  );
                })}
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
              <EntryList entries={sortedLocalEntries} pinned={pinned} onTogglePin={togglePin} />
            )}
          </section>
          )}
        </div>

        <aside className="space-y-4">
          {user && needsReview.length > 0 && (
            <Panel title="Needs your review">
              <ul className="-mx-2 space-y-0.5">
                {needsReview.map((bp) => (
                  <li key={bp.slug}>
                    <Link
                      to={blueprintPath(bp.slug, undefined, 'proposals')}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] text-fg hover:bg-surface-2"
                    >
                      <span className="min-w-0 truncate">{bp.title}</span>
                      <Badge tone="accent">{bp.openProposals} open</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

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

      {pendingDelete && (
        <ConfirmDangerDialog
          open
          onClose={() => setPendingDelete(null)}
          title={`Delete “${pendingDelete.title}”?`}
          description="This permanently deletes the blueprint, every revision, and all of its proposals."
          confirmWord={pendingDelete.title}
          confirmLabel="Delete blueprint"
          busy={deleting}
          onConfirm={async () => {
            const ok = await remove(pendingDelete.slug);
            if (ok) setPendingDelete(null);
          }}
        />
      )}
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
    <section aria-label={title} className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}

function EntryList({
  entries,
  compact = false,
  pinned,
  onTogglePin,
}: {
  entries: { slug: string; title: string; savedAt: string }[];
  compact?: boolean;
  pinned?: ReadonlySet<string>;
  onTogglePin?: (slug: string) => void;
}) {
  return (
    <ul className={compact ? 'space-y-1' : 'divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface'}>
      {entries.map((entry, index) => {
        const isPinned = pinned?.has(entry.slug) ?? false;
        const showPinnedDivider = !compact && pinned && index > 0 && !isPinned && pinned.has(entries[index - 1]!.slug);
        return (
          <Fragment key={entry.slug}>
            {showPinnedDivider && (
              <li role="presentation" className="bg-surface-2/60 px-4 py-1 text-[11px] font-medium text-fg-subtle">
                Pinned
              </li>
            )}
            <li className={compact ? '' : 'flex flex-wrap items-center justify-between gap-3 px-4 py-3'}>
              <div className="min-w-0">
                <Link to={blueprintPath(entry.slug)} className="text-sm font-medium text-fg hover:text-brand-fg hover:underline">
                  {entry.title}
                </Link>
                <p className="text-xs text-fg-subtle">
                  saved <RelativeTime iso={entry.savedAt} />
                </p>
              </div>
              {!compact && (
                <div className="flex items-center gap-3">
                  <code className="font-code text-xs text-fg-subtle">{entry.slug}</code>
                  {onTogglePin && (
                    <button
                      type="button"
                      aria-pressed={isPinned}
                      aria-label={isPinned ? `Unpin ${entry.title}` : `Pin ${entry.title}`}
                      onClick={() => onTogglePin(entry.slug)}
                      className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-transparent hover:border-border hover:bg-surface-2 ${
                        isPinned ? 'text-brand' : 'text-fg-muted hover:text-fg'
                      }`}
                    >
                      {isPinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                    </button>
                  )}
                </div>
              )}
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}
