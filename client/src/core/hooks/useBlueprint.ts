import type { AddRevisionResult, BlueprintView, Created, Expiry } from '@repodb/contract';
import { useCallback, useEffect, useState } from 'react';
import {
  deleteBlueprint as deleteAction,
  forkBlueprint as forkAction,
  linkToAccount as linkAction,
  regenerateKey as regenAction,
  saveRevision as reviseAction,
  setAttribution as attributionAction,
} from '../actions';
import { api, ApiError } from '../api';
import { isBlueprintOwner } from '../auth';
import { EMPTY_INPUT, pickInput, sameInput } from '../input';
import { forgetOwner, ownerTokenFor } from '../ownership';
import { recordRecent, removeRecent } from '../recent';
import type { RunInput } from '../runner/types';

export type BlueprintLoad =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'failed'; error: ApiError }
  | { state: 'ready'; blueprint: BlueprintView };

export type BlueprintBusy = null | 'revision' | 'fork' | 'delete' | 'settings';

const asApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));

export function useBlueprint(slug: string, rev: number | null) {
  const [load, setLoad] = useState<BlueprintLoad>({ state: 'loading' });
  const [input, setInput] = useState<RunInput>(EMPTY_INPUT);
  const [busy, setBusy] = useState<BlueprintBusy>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [hasLocalKey, setHasLocalKey] = useState(() => ownerTokenFor(slug) !== null);
  const [showAuthor, setShowAuthor] = useState(false);

  const reload = useCallback(async () => {
    const blueprint = await api.get(slug, rev);
    setLoad({ state: 'ready', blueprint });
    setShowAuthor(blueprint.author !== null);
  }, [slug, rev]);

  useEffect(() => {
    let live = true;
    api.get(slug, rev).then(
      (blueprint) => {
        if (!live) return;
        setLoad({ state: 'ready', blueprint });
        setInput(pickInput(blueprint));
        setShowAuthor(blueprint.author !== null);
        recordRecent({ slug: blueprint.slug, title: blueprint.title, rev: blueprint.rev });
      },
      (err: unknown) => {
        if (!live) return;
        const apiError = asApiError(err);
        if (apiError.code === 'NOT_FOUND') removeRecent(slug);
        setLoad(apiError.code === 'NOT_FOUND' ? { state: 'missing' } : { state: 'failed', error: apiError });
      },
    );
    return () => {
      live = false;
    };
  }, [slug, rev]);

  const blueprint = load.state === 'ready' ? load.blueprint : null;
  const dirty = blueprint ? !sameInput(input, blueprint) : false;
  const isOwner = blueprint ? isBlueprintOwner(hasLocalKey ? 'present' : null, blueprint.ownedByYou) : false;

  const edit = useCallback((field: keyof RunInput, value: string) => {
    setInput((prev) => ({ ...prev, [field]: value }));
  }, []);

  const discard = useCallback(() => {
    if (blueprint) setInput(pickInput(blueprint));
  }, [blueprint]);

  const runAction = async <T>(kind: Exclude<BlueprintBusy, null>, fn: () => Promise<T>): Promise<T | null> => {
    setBusy(kind);
    setError(null);
    try {
      const res = await fn();
      setBusy(null);
      return res;
    } catch (err) {
      setError(asApiError(err));
      setBusy(null);
      return null;
    }
  };

  const saveRevision = (message: string): Promise<AddRevisionResult | null> =>
    runAction('revision', async () => {
      if (!blueprint || !isOwner) throw new ApiError('FORBIDDEN', 403, 'Not owner');
      return reviseAction({ api }, slug, input, message, blueprint.ownedByYou);
    });

  const fork = (expiry: Expiry): Promise<Created | null> =>
    runAction('fork', async () => {
      if (!blueprint) throw new ApiError('NOT_FOUND', 404, 'Not found');
      return forkAction({ api }, slug, blueprint.rev, expiry, blueprint.title, dirty ? input : undefined);
    });

  const remove = (): Promise<boolean> =>
    runAction('delete', async () => {
      if (!blueprint || !isOwner) throw new ApiError('FORBIDDEN', 403, 'Not owner');
      await deleteAction({ api }, slug, blueprint.ownedByYou);
      setHasLocalKey(false);
      return true;
    }).then((ok) => ok === true);

  const linkToAccount = (): Promise<boolean> =>
    runAction('settings', async () => {
      await linkAction({ api }, slug);
      await reload();
      return true;
    }).then((ok) => ok === true);

  const regenerateKey = (): Promise<string | null> =>
    runAction('settings', async () => {
      if (!blueprint) throw new ApiError('NOT_FOUND', 404, 'Not found');
      const key = await regenAction({ api }, slug, blueprint.title, blueprint.ownedByYou);
      setHasLocalKey(true);
      return key;
    });

  const forgetLocalKey = useCallback(() => {
    forgetOwner(slug);
    setHasLocalKey(false);
  }, [slug]);

  const setAttribution = async (next: boolean): Promise<void> => {
    setShowAuthor(next);
    const ok = await runAction('settings', async () => {
      await attributionAction({ api }, slug, next);
      await reload();
      return true;
    });
    if (!ok) setShowAuthor(!next);
  };

  return {
    load,
    input,
    edit,
    discard,
    dirty,
    isOwner,
    hasLocalKey,
    showAuthor,
    busy,
    error,
    actions: { saveRevision, fork, remove, linkToAccount, regenerateKey, forgetLocalKey, setAttribution },
  };
}
