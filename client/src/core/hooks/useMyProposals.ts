import type { MyProposal } from '@repodb/contract';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';

export interface ProposalBlueprintGroup {
  slug: string;
  title: string;
  proposals: MyProposal[];
}

export function groupProposalsByBlueprint(items: readonly MyProposal[]): ProposalBlueprintGroup[] {
  const bySlug = new Map<string, ProposalBlueprintGroup>();
  for (const item of items) {
    let group = bySlug.get(item.blueprintSlug);
    if (!group) {
      group = { slug: item.blueprintSlug, title: item.blueprintTitle, proposals: [] };
      bySlug.set(item.blueprintSlug, group);
    }
    group.proposals.push(item);
  }
  return [...bySlug.values()];
}

export function useMyProposals() {
  const { enabled, loading: authLoading, user } = useAuth();
  const [items, setItems] = useState<MyProposal[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const list = await api.myProposals('open');
      setItems(list);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let live = true;
    api.myProposals('open').then(
      (list) => {
        if (live) {
          setItems(list);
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

  const groups = useMemo(() => groupProposalsByBlueprint(items ?? []), [items]);

  return {
    enabled,
    authLoading,
    user,
    loading: authLoading || (Boolean(user) && items === null && error === null),
    items: items ?? [],
    groups,
    error,
    reload,
  };
}
