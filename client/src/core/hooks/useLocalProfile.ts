import { LOOKUP_MAX_SLUGS, type BlueprintSummary } from '@repodb/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { clearAllBrowserData, downloadKeysBackup, restoreKeysBackup } from '../keysBackup';
import { forgetOwner, listOwned, type OwnedEntry } from '../ownership';
import { removeRecent } from '../recent';
import { toast } from '../toast';

export interface LocalKeyEntry extends OwnedEntry {
  slug: string;
  status: 'loading' | 'live' | 'unavailable';
  expiresAt: string | null;
}

function chunk<T>(arr: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function useLocalProfile() {
  const [owned, setOwned] = useState(() => listOwned());
  const [lookupState, setLookupState] = useState<{ key: string; bySlug: Map<string, BlueprintSummary> } | null>(null);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const slugs = useMemo(() => owned.map((e) => e.slug), [owned]);
  const slugsKey = slugs.join(',');

  const refreshLookup = useCallback(async (targetSlugs: string[], key: string) => {
    const batches = chunk(targetSlugs, LOOKUP_MAX_SLUGS);
    const responses = await Promise.all(batches.map((b) => api.lookup(b)));
    const bySlug = new Map<string, BlueprintSummary>();
    for (const r of responses) {
      for (const b of r.blueprints) bySlug.set(b.slug, b);
    }
    return { key, bySlug };
  }, []);

  useEffect(() => {
    if (slugs.length === 0) return;
    let live = true;
    refreshLookup(slugs, slugsKey).then(
      (res) => {
        if (live) setLookupState(res);
      },
      () => {
        // Ignore transient lookup errors; rows remain viewable without expiry status.
      },
    );
    return () => {
      live = false;
    };
  }, [refreshLookup, slugs, slugsKey]);

  const entries: LocalKeyEntry[] = useMemo(() => {
    const ready = slugs.length === 0 || lookupState?.key === slugsKey;
    return owned.map((e) => {
      const summary = ready ? lookupState?.bySlug.get(e.slug) : undefined;
      return {
        ...e,
        status: !ready ? 'loading' : summary ? 'live' : 'unavailable',
        expiresAt: summary?.expiresAt ?? null,
      };
    });
  }, [owned, slugs.length, lookupState, slugsKey]);

  const firstSavedAt = useMemo(() => {
    if (owned.length === 0) return null;
    return owned.reduce((min, e) => (e.savedAt < min ? e.savedAt : min), owned[0]!.savedAt);
  }, [owned]);

  const forget = (slug: string) => {
    forgetOwner(slug);
    removeRecent(slug);
    setOwned(listOwned());
    toast('Owner key removed from this browser', { tone: 'info' });
  };

  const downloadBackup = () => {
    downloadKeysBackup();
    toast('Keys backup downloaded', { tone: 'ok' });
  };

  const restoreBackup = (raw: string): boolean => {
    const result = restoreKeysBackup(raw);
    if (!result.ok) {
      setRestoreMessage(null);
      setRestoreError(result.message);
      toast(result.message, { tone: 'error' });
      return false;
    }
    const msg = `Restored ${result.restored}, skipped ${result.skipped}`;
    setRestoreError(null);
    setRestoreMessage(msg);
    setOwned(listOwned());
    toast(msg, { tone: 'ok' });
    return true;
  };

  const clearAll = () => {
    clearAllBrowserData();
    setOwned(listOwned());
    setLookupState(null);
    setRestoreMessage(null);
    setRestoreError(null);
    toast('Browser data cleared', { tone: 'info' });
  };

  return {
    entries,
    firstSavedAt,
    restoreMessage,
    restoreError,
    forget,
    downloadBackup,
    restoreBackup,
    clearAll,
  };
}
