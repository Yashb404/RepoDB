import type { MyBlueprint } from '@repodb/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { deleteBlueprint, linkAll as linkAllAction } from '../actions';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { listOwned } from '../ownership';
import { toast } from '../toast';

const BLUEPRINTS_CHANGED_EVENT = 'repodb:blueprints-changed';

export function useMyBlueprints() {
  const { enabled, loading: authLoading, user } = useAuth();
  const [serverList, setServerList] = useState<MyBlueprint[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [localEntries, setLocalEntries] = useState(() => listOwned());
  const [claimStatus, setClaimStatus] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const reload = useCallback(async () => {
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

  useEffect(() => {
    if (!user) return;
    const refresh = () => void reload();
    window.addEventListener(BLUEPRINTS_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(BLUEPRINTS_CHANGED_EVENT, refresh);
  }, [user, reload]);

  const unlinked = useMemo(() => {
    if (!user || !serverList) return [];
    const serverSlugs = new Set(serverList.map((b) => b.slug));
    return localEntries.filter((e) => !serverSlugs.has(e.slug));
  }, [user, serverList, localEntries]);

  const openProposalTotal = useMemo(
    () => (serverList ? serverList.reduce((n, b) => n + b.openProposals, 0) : 0),
    [serverList],
  );

  const linkAll = async () => {
    setClaiming(true);
    setClaimStatus(null);
    const { linked, skipped } = await linkAllAction({ api }, unlinked);
    setLocalEntries(listOwned());
    await reload();
    setClaimStatus(`Linked ${linked}, skipped ${skipped}`);
    toast(linked > 0 ? `Linked ${linked} blueprint${linked === 1 ? '' : 's'}` : 'Nothing to link', { tone: 'ok' });
    setClaiming(false);
  };

  const remove = async (slug: string): Promise<boolean> => {
    setDeleting(true);
    try {
      await deleteBlueprint({ api }, slug, true);
      setServerList((prev) => (prev ? prev.filter((b) => b.slug !== slug) : prev));
      setLocalEntries(listOwned());
      window.dispatchEvent(new Event(BLUEPRINTS_CHANGED_EVENT));
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
      return false;
    } finally {
      setDeleting(false);
    }
  };

  return {
    enabled,
    authLoading,
    user,
    serverList,
    localEntries,
    unlinked,
    openProposalTotal,
    error,
    claimStatus,
    claiming,
    deleting,
    linkAll,
    remove,
    reload,
  };
}
