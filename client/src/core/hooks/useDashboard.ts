import { LOOKUP_MAX_SLUGS, type ActivityEvent, type BlueprintSummary } from '@repodb/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { forkBlueprint } from '../actions';
import { api, ApiError } from '../api';
import {
  computeDashboardStats,
  mergeDashboardItems,
  type DashboardItem,
} from '../dashboard';
import { forgetOwner, listOwned } from '../ownership';
import { removeRecent } from '../recent';
import { toast } from '../toast';
import { useMyBlueprints } from './useMyBlueprints';

function chunk<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function useDashboard(options: { includeActivity?: boolean; refreshKey?: unknown } = {}) {
  const { includeActivity = true, refreshKey } = options;
  const mine = useMyBlueprints();
  const [localEntries, setLocalEntries] = useState(() => listOwned());
  const [lookupResult, setLookupResult] = useState<{ key: string; items: BlueprintSummary[] } | null>(null);
  const [lookupError, setLookupError] = useState<ApiError | null>(null);
  const [activity, setActivity] = useState<ActivityEvent[]>([]);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    const sync = () => setLocalEntries(listOwned());
    const id = window.setTimeout(sync, 0);
    return () => window.clearTimeout(id);
  }, [refreshKey]);

  const localSlugs = useMemo(() => localEntries.map((e) => e.slug), [localEntries]);
  const slugsKey = localSlugs.join(',');

  const fetchLookup = useCallback(async (slugs: string[], key: string) => {
    const batches = chunk(slugs, LOOKUP_MAX_SLUGS);
    const responses = await Promise.all(batches.map((batch) => api.lookup(batch)));
    const items = responses.flatMap((r) => r.blueprints);
    return { key, items };
  }, []);

  useEffect(() => {
    if (localSlugs.length === 0) return;
    let live = true;
    fetchLookup(localSlugs, slugsKey).then(
      (res) => {
        if (live) {
          setLookupResult(res);
          setLookupError(null);
        }
      },
      (err: unknown) => {
        if (live) {
          setLookupError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
        }
      },
    );
    return () => {
      live = false;
    };
  }, [fetchLookup, localSlugs, slugsKey]);

  useEffect(() => {
    if (!includeActivity || !mine.user) return;
    let live = true;
    api.myActivity().then(
      (events) => {
        if (live) setActivity(events);
      },
      () => {
        // Ignore background activity feed failure so main dashboard list stays usable
      },
    );
    return () => {
      live = false;
    };
  }, [includeActivity, mine.user, mine.serverList]);

  const lookupReady = localSlugs.length === 0 || (lookupResult?.key === slugsKey && (!mine.user || mine.serverList !== null));

  const { items, staleEntries } = useMemo(() => {
    const effectiveLookup = localSlugs.length === 0 ? [] : lookupResult?.key === slugsKey ? lookupResult.items : [];
    return mergeDashboardItems(mine.serverList, effectiveLookup, localEntries, lookupReady && lookupError === null);
  }, [mine.serverList, localSlugs.length, lookupResult, slugsKey, localEntries, lookupReady, lookupError]);

  const stats = useMemo(() => computeDashboardStats(items, now), [items, now]);

  const needsReview = useMemo(
    () =>
      items
        .filter((b): b is DashboardItem & { openProposals: number } => (b.openProposals ?? 0) > 0)
        .sort((a, b) => b.openProposals - a.openProposals)
        .slice(0, 5),
    [items],
  );

  const expiringSoon = useMemo(
    () =>
      [...items]
        .filter((b) => Date.parse(b.expiresAt) > now)
        .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
        .slice(0, 3),
    [items, now],
  );

  const loadingList = mine.authLoading || (mine.user ? mine.serverList === null : localSlugs.length > 0 && lookupResult?.key !== slugsKey && lookupError === null);

  const linkAll = async () => {
    await mine.linkAll();
    setLocalEntries(listOwned());
  };

  const remove = async (slug: string) => {
    const ok = await mine.remove(slug);
    if (ok) {
      setLocalEntries(listOwned());
      setLookupResult((prev) => (prev ? { ...prev, items: prev.items.filter((i) => i.slug !== slug) } : prev));
    }
    return ok;
  };

  const forgetStale = () => {
    if (staleEntries.length === 0) return;
    const count = staleEntries.length;
    for (const entry of staleEntries) {
      forgetOwner(entry.slug);
      removeRecent(entry.slug);
    }
    setLocalEntries(listOwned());
    toast(`Forgot ${count} unavailable key${count === 1 ? '' : 's'}`, { tone: 'info' });
  };

  const forkItem = async (bp: DashboardItem): Promise<string | null> => {
    try {
      const created = await forkBlueprint({ api }, bp.slug, bp.latestRev, '7d', bp.title);
      setLocalEntries(listOwned());
      toast('Forked blueprint', { tone: 'ok' });
      return created.slug;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not fork blueprint', { tone: 'error' });
      return null;
    }
  };

  return {
    enabled: mine.enabled,
    authLoading: mine.authLoading,
    user: mine.user,
    items,
    staleEntries,
    localEntries,
    unlinked: mine.unlinked,
    stats,
    needsReview,
    expiringSoon,
    activity: mine.user ? activity : [],
    loadingList,
    error: mine.error ?? lookupError,
    claimStatus: mine.claimStatus,
    claiming: mine.claiming,
    deleting: mine.deleting,
    now,
    linkAll,
    remove,
    forkItem,
    forgetStale,
    reload: mine.reload,
  };
}
