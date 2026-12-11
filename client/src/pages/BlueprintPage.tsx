import { useEffect, useState } from 'react';
import { api, ApiError, type Blueprint, type Expiry, type RevisionList } from '../api';
import { isBlueprintOwner, useAuth } from '../auth';
import { BlueprintBar } from '../components/BlueprintBar';
import { CreatedDialog } from '../components/CreatedDialog';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../flash';
import { EMPTY_INPUT, pickInput, sameInput } from '../input';
import { forgetOwner, ownerTokenFor, rememberOwner } from '../ownership';
import { blueprintPath, navigate, type BlueprintTab } from '../route';
import type { RunInput } from '../runner/types';
import type { EngineApi } from '../runner/useEngine';
import { scanInput } from '../secrets';
import { timeUntil } from '../time';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmDangerDialog,
  CopyField,
  Dialog,
  EmptyState,
  PageHeader,
  RelativeTime,
  SecretField,
  Tabs,
} from '../ui';
import { NotFound } from './NotFound';

type Load = { state: 'loading' } | { state: 'missing' } | { state: 'failed'; error: ApiError } | { state: 'ready'; blueprint: Blueprint };
type Busy = null | 'revision' | 'fork' | 'delete';

type Props = {
  slug: string;
  tab: BlueprintTab;
  rev: number | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

const asApiError = (err: unknown) => (err instanceof ApiError ? err : new ApiError('INTERNAL', 0, String(err)));

function secretError(input: RunInput): ApiError | null {
  const blocking = scanInput(input).filter((f) => f.severity === 'BLOCK');
  return blocking.length
    ? new ApiError('SECRET_DETECTED', 422, 'The SQL contains what looks like a secret. Remove it and save again.', blocking)
    : null;
}

export function BlueprintPage({ slug, tab, rev, engine, flash, onFlash }: Props) {
  const { user } = useAuth();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [input, setInput] = useState<RunInput>(EMPTY_INPUT);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [ownerToken, setOwnerToken] = useState(() => ownerTokenFor(slug));
  const [forkExpiry, setForkExpiry] = useState<Expiry>('7d');
  const [now] = useState(() => Date.now());

  // History state
  const [revList, setRevList] = useState<RevisionList | null>(null);

  // Settings state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenKey, setRegenKey] = useState<string | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [showAuthor, setShowAuthor] = useState(false);

  const reloadBlueprint = async () => {
    const bp = await api.get(slug, rev);
    setLoad({ state: 'ready', blueprint: bp });
    setShowAuthor(bp.author !== null);
  };

  useEffect(() => {
    let live = true;
    api.get(slug, rev).then(
      (blueprint) => {
        if (!live) return;
        setLoad({ state: 'ready', blueprint });
        setInput(pickInput(blueprint));
        setShowAuthor(blueprint.author !== null);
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

  useEffect(() => {
    if (tab !== 'history') return;
    let live = true;
    api.listRevisions(slug).then(
      (list) => {
        if (live) setRevList(list);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [slug, tab]);

  if (load.state === 'missing') return <NotFound />;
  if (load.state === 'failed') return <ErrorBanner error={load.error} />;
  if (load.state === 'loading') return <p className="label px-1 py-6">Loading blueprint…</p>;

  const { blueprint } = load;
  const isOwner = isBlueprintOwner(ownerToken, blueprint.ownedByYou);
  const dirty = !sameInput(input, blueprint);
  const edit = (field: keyof RunInput, value: string) => setInput((prev) => ({ ...prev, [field]: value }));
  const expiringSoon = new Date(blueprint.expiresAt).getTime() - now < 24 * 3600 * 1000;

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
      if (!isOwner) return;
      const blocked = secretError(input);
      if (blocked) throw blocked;
      const saved = await api.addRevision(slug, blueprint.ownedByYou ? null : ownerToken, { ...input, message });
      onFlash(null);
      navigate(blueprintPath(slug, saved.rev));
    });

  const fork = () =>
    run('fork', async () => {
      if (dirty) {
        const blocked = secretError(input);
        if (blocked) throw blocked;
      }
      const created = await api.fork(slug, { rev: blueprint.rev, expiry: forkExpiry });
      rememberOwner(created.slug, created.ownerToken, blueprint.title);
      if (dirty) await api.addRevision(created.slug, created.ownerToken, { ...input, message: 'Edits made before forking' });
      onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'forked' });
      navigate(blueprintPath(created.slug));
    });

  const deleteBlueprint = async () => {
    if (!isOwner) return;
    setSettingsBusy(true);
    setError(null);
    try {
      await api.remove(slug, blueprint.ownedByYou ? null : ownerToken);
      forgetOwner(slug);
      setOwnerToken(null);
      setDeleteOpen(false);
      onFlash({ kind: 'deleted', title: blueprint.title });
      navigate('/new');
    } catch (err) {
      setError(asApiError(err));
      setSettingsBusy(false);
    }
  };

  const claimToAccount = async () => {
    if (!ownerToken) return;
    setSettingsBusy(true);
    setError(null);
    try {
      await api.claim(slug, ownerToken);
      await reloadBlueprint();
    } catch (err) {
      setError(asApiError(err));
    } finally {
      setSettingsBusy(false);
    }
  };

  const regenerateKey = async () => {
    setSettingsBusy(true);
    setError(null);
    try {
      const { ownerToken: nextKey } = await api.regenerateKey(slug, blueprint.ownedByYou ? null : ownerToken);
      rememberOwner(slug, nextKey, blueprint.title);
      setOwnerToken(nextKey);
      setRegenKey(nextKey);
    } catch (err) {
      setError(asApiError(err));
    } finally {
      setSettingsBusy(false);
    }
  };

  const toggleAttribution = async () => {
    const next = !showAuthor;
    setShowAuthor(next);
    setSettingsBusy(true);
    setError(null);
    try {
      await api.setShowAuthor(slug, next);
      await reloadBlueprint();
    } catch (err) {
      setShowAuthor(!next);
      setError(asApiError(err));
    } finally {
      setSettingsBusy(false);
    }
  };

  const tabItems = [
    { id: 'sql', label: 'SQL', href: blueprintPath(slug, rev ?? undefined, 'sql'), active: tab === 'sql' },
    { id: 'history', label: `History (${blueprint.latestRev})`, href: blueprintPath(slug, undefined, 'history'), active: tab === 'history' },
    ...(isOwner ? [{ id: 'settings', label: 'Settings', href: blueprintPath(slug, undefined, 'settings'), active: tab === 'settings' }] : []),
  ];

  return (
    <div className="space-y-4">
      {flash?.kind === 'created' && flash.slug === slug && (
        <CreatedDialog slug={slug} ownerToken={flash.ownerToken} how={flash.how} onDone={() => onFlash(null)} />
      )}

      <section aria-label="Blueprint">
        <PageHeader
          title={blueprint.title}
          meta={
            <>
              {blueprint.author ? (
                <span className="inline-flex items-center gap-1.5 text-chalk">
                  <Avatar login={blueprint.author.login} avatarUrl={blueprint.author.avatarUrl} size={18} />
                  <span>@{blueprint.author.login}</span>
                </span>
              ) : (
                <span>Anonymous</span>
              )}
              <span>·</span>
              <code className="font-code text-chalk-faint">{blueprint.slug}</code>
              <Badge>
                Rev {blueprint.rev} of {blueprint.latestRev}
              </Badge>
            <Badge tone={expiringSoon ? 'warn' : 'neutral'}>expires {timeUntil(blueprint.expiresAt)}</Badge>
            <Badge>
              {blueprint.forkCount} fork{blueprint.forkCount === 1 ? '' : 's'}
            </Badge>
            {blueprint.forkedFrom && (
              <Link
                to={blueprintPath(blueprint.forkedFrom.slug, blueprint.forkedFrom.rev)}
                className="text-chalk-dim underline decoration-dotted underline-offset-4 hover:text-chalk"
              >
                forked from {blueprint.forkedFrom.slug.slice(0, 8)}…@{blueprint.forkedFrom.rev}
              </Link>
            )}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {user && (
              <select
                aria-label="Fork expiry"
                value={forkExpiry}
                onChange={(e) => setForkExpiry(e.target.value as Expiry)}
                className="rounded-sm border border-rule bg-ink-950 px-2 py-1.5 text-xs text-chalk"
              >
                <option value="1h">1 hour</option>
                <option value="24h">24 hours</option>
                <option value="7d">7 days</option>
                <option value="30d">30 days</option>
                <option value="90d">90 days</option>
              </select>
            )}
            <Button variant="secondary" disabled={busy !== null} onClick={fork}>
              {busy === 'fork' ? 'Forking…' : dirty ? 'Fork with my edits' : 'Fork'}
            </Button>
          </div>
        }
        />
      </section>

      <Tabs items={tabItems} />

      {error && <ErrorBanner error={error} />}

      {tab === 'sql' && (
        <>
          <BlueprintBar
            blueprint={blueprint}
            isOwner={isOwner}
            dirty={dirty}
            busy={busy}
            onSaveRevision={saveRevision}
            onDiscard={() => setInput(pickInput(blueprint))}
          />
          <Workspace input={input} onEdit={edit} engine={engine} />
        </>
      )}

      {tab === 'history' && (
        <section className="space-y-3">
          {!revList ? (
            <p className="label py-4">Loading history…</p>
          ) : revList.revisions.length <= 1 ? (
            <EmptyState
              title="Single-revision blueprint"
              description="Only revision 1 exists so far. Owners can save new revisions from the SQL tab."
            />
          ) : (
            <div className="space-y-2">
              {revList.revisions.map((r) => (
                <Card key={r.rev} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-code text-xs font-semibold text-chalk">rev {r.rev}</span>
                      {r.rev === revList.latestRev && <Badge tone="ok">Latest</Badge>}
                      <span className="text-xs text-chalk-dim">{r.message || 'No message'}</span>
                    </div>
                    <p className="text-[11px] text-chalk-faint">
                      <RelativeTime iso={r.createdAt} />
                    </p>
                  </div>
                  <Link to={blueprintPath(slug, r.rev)}>
                    <Button size="sm" variant="secondary">
                      View
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'settings' && !isOwner && (
        <Card className="space-y-3">
          <p className="text-xs text-chalk-dim">Only the owner can change settings for this blueprint.</p>
          <Button variant="secondary" disabled={busy !== null} onClick={fork}>
            Fork
          </Button>
        </Card>
      )}

      {tab === 'settings' && isOwner && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-chalk">Sharing</h2>
            <CopyField value={`${window.location.origin}${blueprintPath(slug)}`} label="Share link" />
            <p className="text-xs text-chalk-dim">Anyone with this link can view and fork. There is no public listing or search.</p>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-chalk">Ownership</h2>
            <div className="space-y-1 text-xs text-chalk-dim">
              {blueprint.ownedByYou && user && <p className="text-ok">✓ Linked to your account (@{user.login})</p>}
              {ownerToken && <p>Owner key saved in this browser.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {user && ownerToken && !blueprint.ownedByYou && (
                <Button variant="primary" size="sm" disabled={settingsBusy} onClick={() => void claimToAccount()}>
                  Link to my account
                </Button>
              )}
              <Button variant="secondary" size="sm" disabled={settingsBusy} onClick={() => void regenerateKey()}>
                Regenerate owner key
              </Button>
              {blueprint.ownedByYou && ownerToken && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    forgetOwner(slug);
                    setOwnerToken(null);
                  }}
                >
                  Forget key in this browser
                </Button>
              )}
            </div>
          </Card>

          {blueprint.ownedByYou && (
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold text-chalk">Attribution</h2>
              <label className="flex cursor-pointer items-center gap-2.5 text-xs text-chalk">
                <input
                  type="checkbox"
                  checked={showAuthor}
                  disabled={settingsBusy}
                  onChange={() => void toggleAttribution()}
                  className="h-4 w-4 accent-signal"
                />
                Show my GitHub name on this blueprint
              </label>
              <p className="text-[11px] text-chalk-dim">
                Off by default for privacy. When enabled, visitors see your GitHub handle and avatar on this blueprint.
              </p>
            </Card>
          )}

          <Card className="space-y-3 border-fault/40">
            <h2 className="text-sm font-semibold text-fault">Danger zone</h2>
            <p className="text-xs text-chalk-dim">
              Permanently delete this blueprint and all {blueprint.latestRev} revision(s). Its link will immediately return not found.
            </p>
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              Delete blueprint
            </Button>
          </Card>

          <ConfirmDangerDialog
            open={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            title="Delete blueprint?"
            description={`This permanently deletes "${blueprint.title}" and all ${blueprint.latestRev} revision(s).`}
            confirmWord={blueprint.title}
            confirmLabel="Delete blueprint"
            busy={settingsBusy}
            onConfirm={deleteBlueprint}
          />

          <Dialog open={regenKey !== null} onClose={() => setRegenKey(null)} title="New owner key">
            <div className="space-y-3">
              <p className="text-xs text-chalk-dim">
                Your previous owner key stopped working immediately. Save this new key—it is shown once.
              </p>
              {regenKey && <SecretField value={regenKey} label="New owner key" defaultRevealed />}
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => setRegenKey(null)}>
                  Done
                </Button>
              </div>
            </div>
          </Dialog>
        </div>
      )}
    </div>
  );
}
