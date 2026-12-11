import type { RevisionSummary } from '@repodb/contract';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { diffInputs, type InputDiff } from '../diff';
import { ApiError } from '../errors';
import { useRevisions } from './useRevisions';

export type CompareState =
  | { state: 'loading' }
  | { state: 'single'; revisions: RevisionSummary[] }
  | { state: 'missing' }
  | { state: 'failed'; error: ApiError }
  | { state: 'ready'; base: number; head: number; diff: InputDiff; revisions: RevisionSummary[] };

const asApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));

export function useCompare(slug: string, baseParam: number | null, headParam: number | null): CompareState {
  const { revList, error: revError } = useRevisions(slug, true);
  const [result, setResult] = useState<CompareState>({ state: 'loading' });

  useEffect(() => {
    if (revError) {
      return;
    }
    if (!revList) return;
    if (revList.latestRev <= 1) {
      return;
    }

    const head = headParam ?? revList.latestRev;
    const base = baseParam ?? Math.max(1, head - 1);

    if (base < 1 || head < 1 || base > revList.latestRev || head > revList.latestRev) {
      return;
    }

    let live = true;
    Promise.all([api.get(slug, base), api.get(slug, head)]).then(
      ([baseBp, headBp]) => {
        if (!live) return;
        setResult({
          state: 'ready',
          base,
          head,
          diff: diffInputs(baseBp, headBp),
          revisions: revList.revisions,
        });
      },
      (err: unknown) => {
        if (!live) return;
        const apiError = asApiError(err);
        setResult(apiError.code === 'NOT_FOUND' ? { state: 'missing' } : { state: 'failed', error: apiError });
      },
    );

    return () => {
      live = false;
    };
  }, [slug, baseParam, headParam, revList, revError]);

  if (revError) {
    return revError.code === 'NOT_FOUND' ? { state: 'missing' } : { state: 'failed', error: revError };
  }
  if (!revList) return { state: 'loading' };
  if (revList.latestRev <= 1) return { state: 'single', revisions: revList.revisions };

  const head = headParam ?? revList.latestRev;
  const base = baseParam ?? Math.max(1, head - 1);
  if (base < 1 || head < 1 || base > revList.latestRev || head > revList.latestRev) {
    return { state: 'missing' };
  }
  // The stored diff belongs to the previous base/head until the new fetch lands: never show it under new selects.
  if (result.state === 'ready' && (result.base !== base || result.head !== head)) return { state: 'loading' };

  return result;
}
