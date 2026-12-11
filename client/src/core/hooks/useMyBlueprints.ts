import type { MyBlueprint } from '@repodb/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { linkAll as linkAllAction } from '../actions';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { listOwned } from '../ownership';

export function useMyBlueprints() {
  const { enabled, loading: authLoading, user } = useAuth();
  const [serverList, setServerList] = useState<MyBlueprint[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [localEntries, setLocalEntries] = useState(() => listOwned());
  const [claimStatus, setClaimStatus] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);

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

  const unlinked = useMemo(() => {
    if (!user || !serverList) return [];
    const serverSlugs = new Set(serverList.map((b) => b.slug));
    return localEntries.filter((e) => !serverSlugs.has(e.slug));
  }, [user, serverList, localEntries]);

  const linkAll = async () => {
    setClaiming(true);
    setClaimStatus(null);
    const { linked, skipped } = await linkAllAction({ api }, unlinked);
    setLocalEntries(listOwned());
    await reload();
    setClaimStatus(`Linked ${linked}, skipped ${skipped}`);
    setClaiming(false);
  };

  return { enabled, authLoading, user, serverList, localEntries, unlinked, error, claimStatus, claiming, linkAll, reload };
}
