import { useEffect, useState } from 'react';
import { api, ApiError, type Blueprint } from '../api';
import { BlueprintBar } from '../components/BlueprintBar';
import { ErrorBanner } from '../components/ErrorBanner';
import { ShareCard } from '../components/ShareCard';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../flash';
import { EMPTY_INPUT, pickInput, sameInput } from '../input';
import { forgetOwner, ownerTokenFor, rememberOwner } from '../ownership';
import { blueprintPath, navigate } from '../route';
import type { RunInput } from '../runner/types';
import type { EngineApi } from '../runner/useEngine';
import { scanInput } from '../secrets';
import { NotFound } from './NotFound';

type Load = { state: 'loading' } | { state: 'missing' } | { state: 'failed'; error: ApiError } | { state: 'ready'; blueprint: Blueprint };
type Busy = null | 'revision' | 'fork' | 'delete';

type Props = { slug: string; rev: number | null; engine: EngineApi; flash: Flash | null; onFlash: (flash: Flash | null) => void };

const asApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));

// Blocks a save locally when the scanner finds a secret; the server would refuse it anyway (422).
function secretError(input: RunInput): ApiError | null {
  const blocking = scanInput(input).filter((f) => f.severity === 'BLOCK');
  return blocking.length
    ? new ApiError('SECRET_DETECTED', 422, 'The SQL contains what looks like a secret. Remove it and save again.', blocking)
    : null;
}

// "/b/:slug[?rev=N]". App remounts this page for every slug and revision, so it loads exactly once.
export function BlueprintPage({ slug, rev, engine, flash, onFlash }: Props) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [input, setInput] = useState<RunInput>(EMPTY_INPUT);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [ownerToken, setOwnerToken] = useState(() => ownerTokenFor(slug));

  useEffect(() => {
    let live = true; // ignore a response that arrives after the user has navigated away
    api.get(slug, rev).then(
      (blueprint) => {
        if (!live) return;
        setLoad({ state: 'ready', blueprint });
        setInput(pickInput(blueprint));
      },
      (err: unknown) => {
        if (!live) return;
        const apiError = asApiError(err);
        setLoad(apiError.code === 'NOT_FOUND' ? { state: 'missing' } : { state: 'failed', error: apiError });
      },
    );
    return () => {
      live = false;
    };
  }, [slug, rev]);

  if (load.state === 'missing') return <NotFound />;
  if (load.state === 'failed') return <ErrorBanner error={load.error} />;
  if (load.state === 'loading') return <p className="label px-1 py-6">Loading blueprint…</p>;

  const { blueprint } = load;
  const dirty = !sameInput(input, blueprint);
  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));

  const run = async (kind: Exclude<Busy, null>, action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(asApiError(err));
      setBusy(null);
    }
  };

  const saveRevision = (message: string) =>
    run('revision', async () => {
      if (!ownerToken) return;
      const blocked = secretError(input);
      if (blocked) throw blocked;
      const saved = await api.addRevision(slug, ownerToken, { ...input, message });
      onFlash(null);
      navigate(blueprintPath(slug, saved.rev)); // a stable link to exactly what was saved
    });

  const fork = () =>
    run('fork', async () => {
      if (dirty) {
        const blocked = secretError(input);
        if (blocked) throw blocked; // check before forking, so a refused edit doesn't leave a half-done fork
      }
      const created = await api.fork(slug, { rev: blueprint.rev, expiry: '7d' });
      rememberOwner(created.slug, created.ownerToken, blueprint.title);
      // Like a commit on a fresh fork: unsaved edits become revision 2 of the copy.
      if (dirty) await api.addRevision(created.slug, created.ownerToken, { ...input, message: 'Edits made before forking' });
      onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'forked' });
      navigate(blueprintPath(created.slug));
    });

  const remove = () => {
    const sure = window.confirm(
      `Delete “${blueprint.title}” and all ${blueprint.latestRev} revision(s)? The link will show “not found” for everyone. This cannot be undone.`,
    );
    if (!sure || !ownerToken) return;
    void run('delete', async () => {
      await api.remove(slug, ownerToken);
      forgetOwner(slug);
      setOwnerToken(null);
      onFlash({ kind: 'deleted', title: blueprint.title });
      navigate('/');
    });
  };

  return (
    <>
      {flash?.kind === 'created' && flash.slug === slug && (
        <ShareCard slug={slug} ownerToken={flash.ownerToken} how={flash.how} onDone={() => onFlash(null)} />
      )}
      <BlueprintBar
        blueprint={blueprint}
        isOwner={ownerToken !== null}
        dirty={dirty}
        busy={busy}
        onSaveRevision={saveRevision}
        onFork={fork}
        onDelete={remove}
        onDiscard={() => setInput(pickInput(blueprint))}
      />
      {error && <ErrorBanner error={error} />}
      <Workspace input={input} onEdit={edit} engine={engine} />
    </>
  );
}
