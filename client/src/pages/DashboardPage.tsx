import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError, type MyBlueprint } from '../api';
import { signInHref, useAuth } from '../auth';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { forgetOwner, listOwned } from '../ownership';
import { blueprintPath } from '../route';
import { timeUntil } from '../time';
import { Badge, Button, Card, EmptyState, PageHeader, RelativeTime } from '../ui';

export function DashboardPage() {
  const { enabled, loading: authLoading, user } = useAuth();
  const [serverList, setServerList] = useState<MyBlueprint[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'newest' | 'expiring'>('newest');
  const [localEntries, setLocalEntries] = useState(() => listOwned());
  const [claimStatus, setClaimStatus] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [now] = useState(() => Date.now());

  const loadServer = useCallback(async () => {
    if (!user) return;
    try {
      const list = await api.myBlueprints();
      setServerList(list);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api.myBlueprints().then(
      (list) => {
        if (live) {
          setServerList(list);
          setError(null);
        }
      },
      (err: unknown) => {
        if (live) setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
      },
    );
    return () => {
      live = false;
    };
  }, [user]);

  const unlinked = useMemo(() => {
    if (!user || !serverList) return [];
    const serverSlugs = new Set(serverList.map((b) => b.slug));
    return localEntries.filter((e) => !serverSlugs.has(e.slug));
  }, [user, serverList, localEntries]);

  const filtered = useMemo(() => {
    if (!serverList) return [];
    const q = search.trim().toLowerCase();
    const list = q
      ? serverList.filter((b) => b.title.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q))
      : [...serverList];
    if (sort === 'expiring') {
      list.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
    }
    return list;
  }, [serverList, search, sort]);

  async function linkAll() {
    setClaiming(true);
    setClaimStatus(null);
    let linked = 0;
    let skipped = 0;
    for (const entry of unlinked) {
      try {
        await api.claim(entry.slug, entry.token);
        linked++;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          forgetOwner(entry.slug);
        }
        skipped++;
      }
    }
    setLocalEntries(listOwned());
    await loadServer();
    setClaimStatus(`Linked ${linked}, skipped ${skipped}`);
    setClaiming(false);
  }

  if (authLoading) {
    return <p className="label px-1 py-6">Loading dashboard…</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle={user ? `Blueprints linked to @${user.login}` : 'Blueprints saved in this browser'}
        actions={
          <Link to="/new">
            <Button variant="primary">New blueprint</Button>
          </Link>
        }
      />

      {error && <ErrorBanner error={error} />}

      {user ? (
        <>
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">Your blueprints</h2>
              {serverList && serverList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by title or slug…"
                    aria-label="Filter blueprints"
                    className="rounded-sm border border-rule bg-ink-950 px-3 py-1.5 text-xs text-chalk"
                  />
                  <select
                    aria-label="Sort blueprints"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as 'newest' | 'expiring')}
                    className="rounded-sm border border-rule bg-ink-950 px-2.5 py-1.5 text-xs text-chalk"
                  >
                    <option value="newest">Newest first</option>
                    <option value="expiring">Expiring soonest</option>
                  </select>
                </div>
              )}
            </div>

            {!serverList ? (
              <p className="label py-4">Loading…</p>
            ) : filtered.length === 0 ? (
              <EmptyState
                title={serverList.length === 0 ? 'No blueprints yet' : 'No matching blueprints'}
                description={
                  serverList.length === 0
                    ? 'Save a blueprint in the playground and it will appear here across all your devices.'
                    : 'Try clearing your search filter.'
                }
                action={
                  serverList.length === 0 ? (
                    <Link to="/new">
                      <Button variant="primary">Create your first blueprint</Button>
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((bp) => {
                  const expiringSoon = new Date(bp.expiresAt).getTime() - now < 24 * 3600 * 1000;
                  return (
                    <Card key={bp.slug} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={blueprintPath(bp.slug)} className="truncate text-sm font-medium text-chalk hover:text-signal-soft">
                            {bp.title}
                          </Link>
                          <code className="font-code text-[11px] text-chalk-faint">{bp.slug}</code>
                          {bp.showAuthor && <Badge tone="accent">Author shown</Badge>}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-chalk-dim">
                          <span>
                            {bp.latestRev} rev{bp.latestRev === 1 ? '' : 's'}
                          </span>
                          <span>
                            {bp.forkCount} fork{bp.forkCount === 1 ? '' : 's'}
                          </span>
                          {bp.forkedFrom && (
                            <span>
                              forked from {bp.forkedFrom.slug.slice(0, 8)}…@{bp.forkedFrom.rev}
                            </span>
                          )}
                          <span>
                            created <RelativeTime iso={bp.createdAt} />
                          </span>
                        </div>
                      </div>
                      <Badge tone={expiringSoon ? 'warn' : 'neutral'}>expires {timeUntil(bp.expiresAt)}</Badge>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {claimStatus && <p className="text-xs text-ok">{claimStatus}</p>}

          {unlinked.length > 0 && (
            <section className="space-y-3 border-t border-rule pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">In this browser, not linked</h2>
                  <p className="text-xs text-chalk-dim">These blueprints were saved anonymously in this browser.</p>
                </div>
                <Button variant="primary" size="sm" disabled={claiming} onClick={() => void linkAll()}>
                  {claiming ? 'Linking…' : 'Link all to my account'}
                </Button>
              </div>
              <div className="space-y-2">
                {unlinked.map((entry) => (
                  <Card key={entry.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link to={blueprintPath(entry.slug)} className="text-sm font-medium text-chalk hover:text-signal-soft">
                        {entry.title}
                      </Link>
                      <p className="text-[11px] text-chalk-dim">
                        saved <RelativeTime iso={entry.savedAt} />
                      </p>
                    </div>
                    <code className="font-code text-[11px] text-chalk-faint">{entry.slug}</code>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <section className="space-y-3">
            <h2 className="text-xs font-semibold tracking-wider text-chalk-dim uppercase">Saved in this browser</h2>
            {localEntries.length === 0 ? (
              <EmptyState
                title="No blueprints saved in this browser"
                description="Save a blueprint in the playground to keep a link and owner key here."
                action={
                  <Link to="/new">
                    <Button variant="primary">Open playground</Button>
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2">
                {localEntries.map((entry) => (
                  <Card key={entry.slug} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link to={blueprintPath(entry.slug)} className="text-sm font-medium text-chalk hover:text-signal-soft">
                        {entry.title}
                      </Link>
                      <p className="text-[11px] text-chalk-dim">
                        saved <RelativeTime iso={entry.savedAt} />
                      </p>
                    </div>
                    <code className="font-code text-[11px] text-chalk-faint">{entry.slug}</code>
                  </Card>
                ))}
              </div>
            )}
          </section>

          {enabled && (
            <Card className="h-fit space-y-3">
              <h2 className="text-sm font-semibold text-chalk">Sign in with GitHub</h2>
              <ul className="space-y-1.5 text-xs text-chalk-dim">
                <li>• Edit your blueprints from any device</li>
                <li>• No owner keys to keep track of</li>
                <li>• 90-day expiring links</li>
                <li>• Optional GitHub attribution</li>
              </ul>
              <a
                href={signInHref('/me')}
                className="inline-flex w-full items-center justify-center rounded-sm bg-signal px-3.5 py-2 text-xs font-semibold text-ink-950 hover:bg-signal-soft"
              >
                Sign in with GitHub
              </a>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
