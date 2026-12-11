import type { Expiry } from '@repodb/contract';
import { useState } from 'react';
import { BlueprintBar } from '../components/BlueprintBar';
import { CreatedDialog } from '../components/CreatedDialog';
import { DiffView } from '../components/DiffView';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../core/flash';
import { useAuth, useBlueprint, useCompare, useRevisions } from '../core/hooks';
import { blueprintPath, navigate, playgroundPath, type BlueprintTab } from '../core/route';
import type { EngineApi } from '../core/runner/useEngine';
import { timeUntil } from '../core/time';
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

type Props = {
  slug: string;
  tab: BlueprintTab;
  rev: number | null;
  base: number | null;
  head: number | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

export function BlueprintPage({ slug, tab, rev, base, head, engine, flash, onFlash }: Props) {
  const { user } = useAuth();
  const { load, input, edit, discard, dirty, isOwner, hasLocalKey, showAuthor, busy, error, actions } = useBlueprint(slug, rev);
  const { revList } = useRevisions(slug, tab === 'history');
  const compare = useCompare(slug, base, head);
  const [forkExpiry, setForkExpiry] = useState<Expiry>('7d');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [regenKey, setRegenKey] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  if (load.state === 'missing') return <NotFound />;
  if (tab === 'compare' && compare.state === 'missing') return <NotFound />;
  if (load.state === 'failed') return <ErrorBanner error={load.error} />;
  if (load.state === 'loading') return <p className="label px-1 py-6">Loading blueprint…</p>;

  const { blueprint } = load;
  const expiringSoon = new Date(blueprint.expiresAt).getTime() - now < 24 * 3600 * 1000;

  const handleSaveRevision = async (message: string) => {
    const saved = await actions.saveRevision(message);
    if (!saved) return;
    onFlash(null);
    navigate(blueprintPath(slug, saved.rev));
  };

  const handleFork = async () => {
    const created = await actions.fork(forkExpiry);
    if (!created) return;
    onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'forked' });
    navigate(blueprintPath(created.slug));
  };

  const handleDelete = async () => {
    const ok = await actions.remove();
    if (!ok) return;
    setDeleteOpen(false);
    onFlash({ kind: 'deleted', title: blueprint.title });
    navigate(playgroundPath());
  };

  const handleRegenerateKey = async () => {
    const nextKey = await actions.regenerateKey();
    if (nextKey) setRegenKey(nextKey);
  };

  const tabItems = [
    { id: 'sql', label: 'SQL', href: blueprintPath(slug, rev ?? undefined, 'sql'), active: tab === 'sql' },
    { id: 'history', label: `History (${blueprint.latestRev})`, href: blueprintPath(slug, undefined, 'history'), active: tab === 'history' },
    { id: 'compare', label: 'Compare', href: blueprintPath(slug, undefined, 'compare'), active: tab === 'compare' },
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
              <Button variant="secondary" disabled={busy !== null} onClick={() => void handleFork()}>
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
            onSaveRevision={(msg) => void handleSaveRevision(msg)}
            onDiscard={discard}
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
                  <div className="flex items-center gap-2">
                    {r.rev > 1 && (
                      <Link to={blueprintPath(slug, undefined, 'compare', { base: r.rev - 1, head: r.rev })}>
                        <Button size="sm" variant="ghost">
                          Compare with previous
                        </Button>
                      </Link>
                    )}
                    <Link to={blueprintPath(slug, r.rev)}>
                      <Button size="sm" variant="secondary">
                        View
                      </Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'compare' && (
        <section className="space-y-4">
          {compare.state === 'loading' && <p className="label py-4">Loading comparison…</p>}
          {compare.state === 'failed' && <ErrorBanner error={compare.error} />}
          {compare.state === 'single' && (
            <EmptyState
              title="Only one revision so far"
              description="Save another revision on the SQL tab to compare changes between revisions."
            />
          )}
          {compare.state === 'ready' && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-chalk-dim">
                  <span>Base</span>
                  <select
                    aria-label="Base revision"
                    value={compare.base}
                    onChange={(e) =>
                      navigate(blueprintPath(slug, undefined, 'compare', { base: Number(e.target.value), head: compare.head }))
                    }
                    className="rounded-sm border border-rule bg-ink-950 px-2.5 py-1.5 text-xs text-chalk"
                  >
                    {compare.revisions.map((r) => (
                      <option key={r.rev} value={r.rev}>
                        rev {r.rev}{r.message ? ` — ${r.message}` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2 text-xs text-chalk-dim">
                  <span>Head</span>
                  <select
                    aria-label="Head revision"
                    value={compare.head}
                    onChange={(e) =>
                      navigate(blueprintPath(slug, undefined, 'compare', { base: compare.base, head: Number(e.target.value) }))
                    }
                    className="rounded-sm border border-rule bg-ink-950 px-2.5 py-1.5 text-xs text-chalk"
                  >
                    {compare.revisions.map((r) => (
                      <option key={r.rev} value={r.rev}>
                        rev {r.rev}{r.message ? ` — ${r.message}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <DiffView diff={compare.diff} />
            </>
          )}
        </section>
      )}

      {tab === 'settings' && !isOwner && (
        <Card className="space-y-3">
          <p className="text-xs text-chalk-dim">Only the owner can change settings for this blueprint.</p>
          <Button variant="secondary" disabled={busy !== null} onClick={() => void handleFork()}>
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
              {hasLocalKey && <p>Owner key saved in this browser.</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {user && hasLocalKey && !blueprint.ownedByYou && (
                <Button variant="primary" size="sm" disabled={busy !== null} onClick={() => void actions.linkToAccount()}>
                  Link to my account
                </Button>
              )}
              <Button variant="secondary" size="sm" disabled={busy !== null} onClick={() => void handleRegenerateKey()}>
                Regenerate owner key
              </Button>
              {blueprint.ownedByYou && hasLocalKey && (
                <Button variant="ghost" size="sm" onClick={actions.forgetLocalKey}>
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
                  disabled={busy !== null}
                  onChange={() => void actions.setAttribution(!showAuthor)}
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
            busy={busy === 'delete'}
            onConfirm={handleDelete}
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
