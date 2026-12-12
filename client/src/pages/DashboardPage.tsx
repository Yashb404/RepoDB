import type { ActivityEvent } from '@repodb/contract';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Database,
  FileUp,
  GitFork,
  GitPullRequest,
  History,
  Link2,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { signInHref } from '../core/auth';
import {
  expiryProgress,
  filterDashboardItems,
  parseBlueprintLinkInput,
  sortBlueprints,
  type DashboardFilter,
  type DashboardItem,
  type DashboardSort,
} from '../core/dashboard';
import { useDashboard, useOnboarding, usePins, useRecent } from '../core/hooks';
import { PRESETS } from '../core/presets';
import { accountPath, blueprintPath, navigate, playgroundPath } from '../core/route';
import { preloadEngine } from '../core/runner/preload';
import { fromSqlFile, stagePendingSqlImport } from '../core/sqlFile';
import { timeUntil } from '../core/time';
import { toast } from '../core/toast';
import {
  Avatar,
  Badge,
  Button,
  buttonClasses,
  ConfirmDangerDialog,
  Dialog,
  EmptyState,
  GitHubMark,
  inputClasses,
  Menu,
  menuItemClasses,
  RelativeTime,
  SegmentedControl,
  selectClasses,
  Skeleton,
  SkeletonRegion,
} from '../ui';

const SOURCE_LABELS: Record<DashboardItem['source'], string> = {
  account: 'Account',
  browser: 'Guest',
  both: 'Account & Guest',
};

const FILTER_OPTIONS: { value: DashboardFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'forks', label: 'Forks' },
  { value: 'proposals', label: 'Has proposals' },
  { value: 'expiring', label: 'Expiring' },
];

export function DashboardPage() {
  const {
    enabled,
    authLoading,
    user,
    items,
    staleEntries,
    localEntries,
    unlinked,
    stats,
    needsReview,
    expiringSoon,
    activity,
    loadingList,
    error,
    claimStatus,
    claiming,
    deleting,
    now,
    linkAll,
    remove,
    forkItem,
    forgetStale,
  } = useDashboard();
  const { pinned, toggle: togglePin } = usePins();
  const recent = useRecent(5);
  const onboarding = useOnboarding({ serverList: items, localEntries });
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<DashboardSort>('updated');
  const [filter, setFilter] = useState<DashboardFilter>('all');
  const [linkOpen, setLinkOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DashboardItem | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    preloadEngine();
  }, []);

  const visibleItems = useMemo(() => {
    const filtered = filterDashboardItems(items, { filter, search, now });
    return sortBlueprints(filtered, sort, pinned);
  }, [items, filter, search, now, sort, pinned]);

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
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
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

  const handleImportFile = async (file: File) => {
    const parsed = fromSqlFile(await file.text());
    if (!parsed.ok) {
      toast(parsed.message, { tone: 'error' });
      return;
    }
    stagePendingSqlImport({ input: parsed.input, note: parsed.note, findings: parsed.findings });
    navigate(playgroundPath());
  };

  const copyBlueprintLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${blueprintPath(slug)}`);
      toast('Link copied', { tone: 'ok' });
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {user && <Avatar login={user.login} avatarUrl={user.avatarUrl} size={36} />}
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{user ? `Welcome back, @${user.login}` : 'Your workspace'}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={playgroundPath()} className={buttonClasses('primary')}>
            <Plus size={14} aria-hidden="true" />
            New blueprint
          </Link>
          <Button onClick={() => fileRef.current?.click()}>
            <FileUp size={14} aria-hidden="true" />
            Import .sql
          </Button>
          <Button onClick={() => setLinkOpen(true)}>
            <Link2 size={14} aria-hidden="true" />
            Open a link…
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".sql,.txt,text/plain"
            className="sr-only"
            aria-label="Import SQL file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleImportFile(file);
            }}
          />
        </div>
      </div>

      {!user && enabled && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-[13px]">
          <p className="text-fg-muted">Sign in with GitHub to sync across devices.</p>
          <a href={signInHref('/me')} className={`${buttonClasses('primary', 'sm')} gap-2`}>
            <GitHubMark size={14} />
            Sign in with GitHub
          </a>
        </div>
      )}

      {error && <ErrorBanner error={error} />}

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          icon={<Database size={16} />}
          label="Blueprints"
          value={stats.blueprints}
          subline={stats.blueprintsThisWeek > 0 ? `+${stats.blueprintsThisWeek} this week` : undefined}
        />
        <Stat
          icon={<History size={16} />}
          label="Revisions"
          value={stats.revisions}
          subline={stats.updatedThisWeek > 0 ? `+${stats.updatedThisWeek} this week` : undefined}
        />
        <Stat icon={<GitFork size={16} />} label="Forks by others" value={stats.forks} />
        {user ? (
          <Stat icon={<GitPullRequest size={16} />} label="Open proposals" value={stats.openProposals} />
        ) : (
          <Stat
            icon={<Clock size={16} />}
            label="Expiring this week"
            value={stats.expiringThisWeek}
            warn={stats.expiringThisWeek > 0}
          />
        )}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          {onboarding.visible && items.length > 0 && <OnboardingCard onboarding={onboarding} />}

          <section aria-label="Your blueprints" className="rounded-xl border border-border bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-fg">Your blueprints</h2>
              {items.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl label="Filter category" value={filter} onChange={setFilter} options={FILTER_OPTIONS} />
                  <div className="relative">
                    <Search size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-subtle" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter by title or slug"
                      aria-label="Filter blueprints"
                      className={`${inputClasses} h-8 w-48 pl-8`}
                    />
                  </div>
                  <select aria-label="Sort blueprints" value={sort} onChange={(e) => setSort(e.target.value as DashboardSort)} className={selectClasses}>
                    <option value="updated">Recently updated</option>
                    <option value="newest">Newest first</option>
                    <option value="title">Title</option>
                    <option value="expiring">Expiring soonest</option>
                  </select>
                </div>
              )}
            </div>

            {loadingList ? (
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
            ) : items.length === 0 ? (
              <div className="space-y-6 p-4">
                {onboarding.visible ? (
                  <OnboardingCard onboarding={onboarding} />
                ) : (
                  <EmptyState
                    title="No blueprints yet"
                    description="Save a blueprint in the playground or start from an example below."
                    action={
                      <Link to={playgroundPath()} className={buttonClasses('primary')}>
                        Create your first blueprint
                      </Link>
                    }
                  />
                )}
                <div className="grid gap-3 sm:grid-cols-3">
                  {PRESETS.map((preset) => (
                    <Link
                      key={preset.id}
                      to={playgroundPath(preset.id)}
                      className="group flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface-2/40 p-3.5 hover:border-border-strong hover:bg-surface-2"
                    >
                      <div>
                        <p className="text-[13px] font-medium text-fg">{preset.title}</p>
                        <p className="mt-1 text-xs text-fg-subtle">{preset.blurb}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-fg">
                        Try example
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : visibleItems.length === 0 ? (
              <div className="p-4">
                <EmptyState title="No matching blueprints" description="Try clearing your search or category filter." />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {visibleItems.map((bp, index) => {
                  const isPinned = pinned.has(bp.slug);
                  const showPinnedDivider = index > 0 && !isPinned && pinned.has(visibleItems[index - 1]!.slug);
                  return (
                    <Fragment key={bp.slug}>
                      {showPinnedDivider && (
                        <li role="presentation" className="bg-surface-2/60 px-4 py-1 text-[11px] font-medium text-fg-subtle">
                          Pinned
                        </li>
                      )}
                      <BlueprintRow
                        bp={bp}
                        now={now}
                        isPinned={isPinned}
                        onTogglePin={() => togglePin(bp.slug)}
                        onCopy={() => void copyBlueprintLink(bp.slug)}
                        onFork={() => void forkItem(bp).then((slug) => slug && navigate(blueprintPath(slug)))}
                        onDelete={() => setPendingDelete(bp)}
                      />
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </section>

          {staleEntries.length > 0 && (
            <details className="rounded-xl border border-border bg-surface p-4">
              <summary className="flex cursor-pointer items-center justify-between gap-2 text-[13px] font-medium text-fg-muted select-none">
                <span className="inline-flex items-center gap-1.5">
                  <ChevronRight size={14} aria-hidden="true" />
                  No longer available ({staleEntries.length})
                </span>
                <Button
                  size="sm"
                  onClick={(e) => {
                    e.preventDefault();
                    forgetStale();
                  }}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  Forget these
                </Button>
              </summary>
              <ul className="mt-3 divide-y divide-border rounded-lg border border-border">
                {staleEntries.map((entry) => (
                  <li key={entry.slug} className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-fg-subtle">
                    <span className="min-w-0 truncate text-fg-muted">{entry.title}</span>
                    <span className="shrink-0 font-code">{entry.slug}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {user && activity.length > 0 && <ActivityFeedCard events={activity} />}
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

          {expiringSoon.length > 0 && (
            <Panel title="Expiring soon">
              <ul className="-mx-2 space-y-0.5">
                {expiringSoon.map((bp) => (
                  <li key={bp.slug}>
                    <Link
                      to={blueprintPath(bp.slug)}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] text-fg hover:bg-surface-2"
                    >
                      <span className="min-w-0 truncate">{bp.title}</span>
                      <span className="shrink-0 text-xs text-fg-subtle">{timeUntil(bp.expiresAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {recent.length > 0 && (
            <Panel title="Recently opened">
              <ul className="-mx-2 space-y-0.5">
                {recent.map((entry) => (
                  <li key={entry.slug}>
                    <Link
                      to={blueprintPath(entry.slug)}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-[13px] text-fg hover:bg-surface-2"
                    >
                      <span className="min-w-0 truncate">{entry.title}</span>
                      <Badge>rev {entry.rev}</Badge>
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
                  <ul className="space-y-1">
                    {unlinked.map((entry) => (
                      <li key={entry.slug} className="text-[13px]">
                        <Link to={blueprintPath(entry.slug)} className="truncate text-fg hover:text-brand-fg hover:underline">
                          {entry.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Button variant="primary" className="w-full" disabled={claiming} onClick={() => void linkAll()}>
                    {claiming ? 'Linking…' : 'Link all to my account'}
                  </Button>
                </>
              )}
            </Panel>
          )}

          <Panel title="Start from an example">
            <ul className="-mx-2 space-y-0.5">
              {PRESETS.map((preset) => (
                <li key={preset.id}>
                  <Link to={playgroundPath(preset.id)} className="group flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-surface-2">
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

          <Panel title="Guest session">
            <p className="text-xs text-fg-muted">
              {localEntries.length} key{localEntries.length === 1 ? '' : 's'}
            </p>
            <Link to={accountPath} className={`${buttonClasses('secondary', 'sm')} w-full`}>
              Manage keys & backup
            </Link>
          </Panel>
        </aside>
      </div>

      <OpenLinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} />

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

function BlueprintRow({
  bp,
  now,
  isPinned,
  onTogglePin,
  onCopy,
  onFork,
  onDelete,
}: {
  bp: DashboardItem;
  now: number;
  isPinned: boolean;
  onTogglePin: () => void;
  onCopy: () => void;
  onFork: () => void;
  onDelete: () => void;
}) {
  const progress = expiryProgress(bp.createdAt, bp.expiresAt, now);
  const barColor = progress.tone === 'danger' ? 'bg-danger' : progress.tone === 'warn' ? 'bg-warn' : 'bg-brand';
  const showAuthor = 'showAuthor' in bp && Boolean(bp.showAuthor);

  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3.5 hover:bg-surface-2/50">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={blueprintPath(bp.slug)} className="truncate text-sm font-medium text-fg hover:text-brand-fg hover:underline">
            {bp.title}
          </Link>
          <Badge>{SOURCE_LABELS[bp.source]}</Badge>
          {showAuthor && <Badge tone="accent">Author shown</Badge>}
          {(bp.openProposals ?? 0) > 0 && (
            <Link to={blueprintPath(bp.slug, undefined, 'proposals')} className="hover:opacity-90">
              <Badge tone="accent">{bp.openProposals} open</Badge>
            </Link>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-subtle">
          <span className="font-code text-fg-muted">rev {bp.latestRev}</span>
          {bp.lastMessage && (
            <>
              <span aria-hidden="true">·</span>
              <span className="max-w-xs truncate text-fg-muted">“{bp.lastMessage}”</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <RelativeTime iso={bp.updatedAt} />
          {bp.forkedFrom && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                forked from {bp.forkedFrom.slug.slice(0, 8)}…@{bp.forkedFrom.rev}
              </span>
            </>
          )}
        </p>
      </div>
      <div className="flex items-center gap-3 text-xs text-fg-muted tabular-nums">
        <span className="inline-flex items-center gap-1" title="Revisions">
          <History size={13} aria-hidden="true" />
          {bp.latestRev} rev{bp.latestRev === 1 ? '' : 's'}
        </span>
        <span className="inline-flex items-center gap-1" title="Forks">
          <GitFork size={13} aria-hidden="true" />
          {bp.forkCount} fork{bp.forkCount === 1 ? '' : 's'}
        </span>
        <div className="flex items-center gap-2" title={progress.tooltip} aria-label={progress.tooltip}>
          <Badge tone={progress.tone}>expires {timeUntil(bp.expiresAt)}</Badge>
          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-surface-2 sm:block" aria-hidden="true">
            <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.round(progress.usedFraction * 100)}%` }} />
          </div>
        </div>
        <button
          type="button"
          aria-pressed={isPinned}
          aria-label={isPinned ? `Unpin ${bp.title}` : `Pin ${bp.title}`}
          onClick={onTogglePin}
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
                  onCopy();
                  close();
                }}
              >
                Copy link
              </button>
              <Link to={blueprintPath(bp.slug, undefined, 'history')} role="menuitem" className={menuItemClasses} onClick={close}>
                Open history
              </Link>
              <button
                type="button"
                role="menuitem"
                className={menuItemClasses}
                onClick={() => {
                  onFork();
                  close();
                }}
              >
                Fork
              </button>
              {bp.hasKey || bp.source !== 'browser' ? (
                <button
                  type="button"
                  role="menuitem"
                  className={`${menuItemClasses} text-danger hover:text-danger`}
                  onClick={() => {
                    onDelete();
                    close();
                  }}
                >
                  Delete…
                </button>
              ) : null}
            </>
          )}
        </Menu>
      </div>
    </li>
  );
}

function OpenLinkDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [raw, setRaw] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const submit = () => {
    const slug = parseBlueprintLinkInput(raw);
    if (!slug) {
      setErr("That isn't a RepoDB link");
      return;
    }
    setRaw('');
    setErr(null);
    onClose();
    navigate(blueprintPath(slug));
  };

  return (
    <Dialog open={open} onClose={onClose} title="Open a blueprint link">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <p className="text-[13px] text-fg-muted">Paste a RepoDB URL or 21-character slug.</p>
        <div className="space-y-1.5">
          <label htmlFor="open-link-input" className="block text-xs font-medium text-fg-muted">
            Link or slug
          </label>
          <input
            id="open-link-input"
            type="text"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              if (err) setErr(null);
            }}
            placeholder="https://…/b/… or 21-character slug"
            className={`${inputClasses} w-full`}
          />
          {err && <p className="text-xs text-danger">{err}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Open blueprint
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function OnboardingCard({ onboarding }: { onboarding: ReturnType<typeof useOnboarding> }) {
  return (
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
                <a href={step.to} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-[13px] hover:bg-surface-2">
                  {content}
                </a>
              ) : (
                <Link to={step.to} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-[13px] hover:bg-surface-2">
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Stat({ icon, label, value, subline, warn = false }: { icon: ReactNode; label: string; value: number; subline?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="flex items-center gap-2 text-xs text-fg-muted">
        <span aria-hidden="true" className={warn && value > 0 ? 'text-warn' : 'text-brand'}>
          {icon}
        </span>
        {label}
      </p>
      <div className="mt-2 flex items-baseline gap-2">
        <p className={`text-3xl font-semibold tracking-tight tabular-nums ${warn && value > 0 ? 'text-warn' : 'text-fg'}`}>{value}</p>
        {subline && <span className="text-xs text-fg-subtle">{subline}</span>}
      </div>
    </div>
  );
}

function ActivityFeedCard({ events }: { events: ActivityEvent[] }) {
  return (
    <section aria-label="Recent activity" className="rounded-xl border border-border bg-surface">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-fg">Recent activity</h2>
      </div>
      <ul className="divide-y divide-border">
        {events.map((ev, i) => {
          const { icon, text, to } = formatActivity(ev);
          return (
            <li key={`${ev.type}-${ev.blueprintSlug}-${ev.at}-${i}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-surface-2/50">
              <Link to={to} className="flex min-w-0 flex-1 items-center gap-2.5 text-fg hover:text-brand-fg hover:underline">
                <span aria-hidden="true" className="shrink-0 text-fg-subtle">
                  {icon}
                </span>
                <span className="min-w-0 truncate">{text}</span>
              </Link>
              <span className="shrink-0 text-xs text-fg-subtle">
                <RelativeTime iso={ev.at} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function formatActivity(ev: ActivityEvent): { icon: ReactNode; text: string; to: string } {
  switch (ev.type) {
    case 'revision':
      return {
        icon: <History size={14} />,
        text: `Saved rev ${ev.rev ?? 1} of ${ev.blueprintTitle}${ev.message ? `: ${ev.message}` : ''}`,
        to: blueprintPath(ev.blueprintSlug, ev.rev),
      };
    case 'fork':
      return {
        icon: <GitFork size={14} />,
        text: `${ev.blueprintTitle} was forked`,
        to: blueprintPath(ev.blueprintSlug),
      };
    case 'proposal_opened':
      return {
        icon: <GitPullRequest size={14} className="text-brand" />,
        text: `Opened proposal #${ev.proposalNumber} on ${ev.blueprintTitle}${ev.message ? `: ${ev.message}` : ''}`,
        to: blueprintPath(ev.blueprintSlug, undefined, 'proposals', { proposalNumber: ev.proposalNumber }),
      };
    case 'proposal_accepted':
      return {
        icon: <CheckCircle2 size={14} className="text-ok" />,
        text: `Accepted proposal #${ev.proposalNumber} on ${ev.blueprintTitle}${ev.message ? `: ${ev.message}` : ''}`,
        to: blueprintPath(ev.blueprintSlug, undefined, 'proposals', { proposalNumber: ev.proposalNumber }),
      };
    case 'proposal_declined':
      return {
        icon: <XCircle size={14} className="text-fg-subtle" />,
        text: `Declined proposal #${ev.proposalNumber} on ${ev.blueprintTitle}${ev.message ? `: ${ev.message}` : ''}`,
        to: blueprintPath(ev.blueprintSlug, undefined, 'proposals', { proposalNumber: ev.proposalNumber }),
      };
  }
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {children}
    </section>
  );
}
