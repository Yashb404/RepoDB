import type { RevisionList } from '@repodb/contract';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { ApiError } from '../errors';

export function useRevisions(slug: string, enabled = true) {
  const [revList, setRevList] = useState<RevisionList | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api.listRevisions(slug).then(
      (list) => {
        if (live) {
          setRevList(list);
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
  }, [slug, enabled]);

  return { revList, error };
}
