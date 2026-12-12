import type { Expiry } from '@repodb/contract';
import { useMemo, useState } from 'react';
import { BlueprintBar } from '../components/BlueprintBar';
import { CreatedDialog } from '../components/CreatedDialog';
import { DiffView } from '../components/DiffView';
import { ErrorBanner } from '../components/ErrorBanner';
import { Link } from '../components/Link';
import { LocalLinkDialog } from '../components/LocalLinkDialog';
import { Workspace } from '../components/Workspace';
import type { Flash } from '../core/flash';
import {
  useAuth,
  useBlueprint,
  useCompare,
  useOutgoingProposals,
  useProposal,
  useProposals,
  useRevisions,
} from '../core/hooks';
import { pickInput } from '../core/input';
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
  proposalNumber: number | null;
  engine: EngineApi;
  flash: Flash | null;
  onFlash: (flash: Flash | null) => void;
};

const STATUS_TONE = { open: 'accent', accepted: 'ok', declined: 'danger' } as const;

export function BlueprintPage({ slug, tab, rev, base, head, proposalNumber, engine, flash, onFlash }: Props) {
  const { user } = useAuth();
  const { load, input, edit, discard, dirty, isOwner, hasLocalKey, showAuthor, busy, error, actions } = useBlueprint(slug, rev);
  const { revList } = useRevisions(slug, tab === 'history' || tab === 'sql');
  const compare = useCompare(slug, base, head);

  const blueprint = load.state === 'ready' ? load.blueprint : null;
  const parentHead = useMemo(() => (blueprint ? pickInput(blueprint) : null), [blueprint]);

  const proposalsList = useProposals(slug, isOwner, blueprint?.ownedByYou ?? false);
  const proposalDetail = useProposal(slug, tab === 'proposals' ? proposalNumber : null, isOwner, blueprint?.ownedByYou ?? false, parentHead);
  const outgoing = useOutgoingProposals(slug, blueprint?.forkedFrom?.slug ?? null, isOwner, blueprint?.ownedByYou ?? false);

  const [forkExpiry, setForkExpiry] = useState<Expiry>('7d');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [localLinkOpen, setLocalLinkOpen] = useState(false);
  const [regenKey, setRegenKey] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  // Propose dialog state
  const [proposeOpen, setProposeOpen] = useState(false);
  const [propTitle, setPropTitle] = useState('');
  const [propBody, setPropBody] = useState('');
  const [propRev, setPropRev] = useState<number | null>(null);
  const [acceptConfirmOpen, setAcceptConfirmOpen] = useState(false);

  if (load.state === 'missing') return <NotFound />;
  if (tab === 'compare' && compare.state === 'missing') return <NotFound />;
  if (load.state === 'failed') return <ErrorBanner error={load.error} />;
  if (load.state === 'loading' || !blueprint) return <p className="label px-1 py-6">Loading blueprint…</p>;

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

  const handlePropose = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await outgoing.propose({
      title: propTitle.trim(),
      body: propBody.trim(),
      fromRev: propRev ?? blueprint.latestRev,
    });
    if (!res) return;
    setProposeOpen(false);
    setPropTitle('');
    setPropBody('');
  };

  const handleAcceptProposal = async () => {
    const res = await proposalDetail.accept();
    if (!res) return;
    setAcceptConfirmOpen(false);
    navigate(blueprintPath(slug, res.rev));
  };

  const tabItems = [
    { id: 'sql', label: 'SQL', href: blueprintPath(slug, rev ?? undefined, 'sql'), active: tab === 'sql' },
    { id: 'history', label: `History (${blueprint.latestRev})`, href: blueprintPath(slug, undefined, 'history'), active: tab === 'history' },
    { id: 'compare', label: 'Compare', href: blueprintPath(slug, undefined, 'compare'), active: tab === 'compare' },
    ...(isOwner
      ? [
          {
            id: 'proposals',
            label: proposalsList.openCount > 0 ? `Proposals (${proposalsList.openCount})` : 'Proposals',
            href: blueprintPath(slug, undefined, 'proposals'),
            active: tab === 'proposals',
          },
          { id: 'settings', label: 'Settings', href: blueprintPath(slug, undefined, 'settings'), active: tab === 'settings' },
        ]
      : []),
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
              {blueprint.forkedFrom && isOwner && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setPropRev(blueprint.latestRev);
                    setProposeOpen(true);
                  }}
                >
                  Propose changes to parent
                </Button>
              )}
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
              <Button variant="ghost" size="sm" onClick={() => setLocalLinkOpen(true)}>
                Copy local-only link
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
          {blueprint.forkedFrom && isOwner && outgoing.proposals && outgoing.proposals.length > 0 && (
            <Card className="space-y-2 py-3">
              <h3 className="text-xs font-semibold text-chalk">Your proposals to this parent</h3>
              <div className="flex flex-wrap gap-3 text-xs">
                {outgoing.proposals.map((p) => (
                  <div key={p.number} className="flex items-center gap-2">
                    <span className="font-code text-chalk-dim">#{p.number}</span>
                    <span>{p.title}</span>
                    <Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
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

      {tab === 'proposals' && !isOwner && (
        <EmptyState title="Owner only" description="Only the owner of this blueprint can view incoming proposals." />
      )}

      {tab === 'proposals' && isOwner && proposalNumber === null && (
        <section className="space-y-3">
          {proposalsList.error && <ErrorBanner error={proposalsList.error} />}
          {!proposalsList.proposals ? (
            <p className="label py-4">Loading proposals…</p>
          ) : proposalsList.proposals.length === 0 ? (
            <EmptyState
              title="No proposals yet"
              description="When someone forks this blueprint and proposes changes, their proposals appear here."
            />
          ) : (
            <div className="space-y-2">
              {proposalsList.proposals.map((p) => (
                <Card key={p.number} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-code text-xs text-chalk-dim">#{p.number}</span>
                      <Link
                        to={blueprintPath(slug, undefined, 'proposals', { proposalNumber: p.number })}
                        className="text-sm font-medium text-chalk hover:text-signal-soft"
                      >
                        {p.title}
                      </Link>
                      <Badge tone={STATUS_TONE[p.status]}>{p.status}</Badge>
                    </div>
                    <p className="text-[11px] text-chalk-dim">
                      from <code className="font-code">{p.fromSlug.slice(0, 8)}…</code> rev {p.fromRev} ·{' '}
                      <RelativeTime iso={p.createdAt} />
                    </p>
                  </div>
                  <Link to={blueprintPath(slug, undefined, 'proposals', { proposalNumber: p.number })}>
                    <Button size="sm" variant="secondary">
                      Review
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'proposals' && isOwner && proposalNumber !== null && (
        <section className="space-y-4">
          <Link to={blueprintPath(slug, undefined, 'proposals')} className="inline-block text-xs text-chalk-dim hover:text-chalk">
            ← All proposals
          </Link>
          {proposalDetail.error && <ErrorBanner error={proposalDetail.error} />}
          {!proposalDetail.detail ? (
            <p className="label py-4">Loading proposal…</p>
          ) : (
            <>
              <Card className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-chalk">
                        #{proposalDetail.detail.number} {proposalDetail.detail.title}
                      </h2>
                      <Badge tone={STATUS_TONE[proposalDetail.detail.status]}>{proposalDetail.detail.status}</Badge>
                    </div>
                    <p className="text-xs text-chalk-dim">
                      from <code className="font-code">{proposalDetail.detail.fromSlug}</code> rev {proposalDetail.detail.fromRev}
                    </p>
                  </div>
                  {proposalDetail.detail.status === 'open' && (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={proposalDetail.busy !== null}
                        onClick={() => void proposalDetail.decline()}
                      >
                        {proposalDetail.busy === 'decline' ? 'Declining…' : 'Decline'}
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={proposalDetail.busy !== null}
                        onClick={() => setAcceptConfirmOpen(true)}
                      >
                        Accept
                      </Button>
                    </div>
                  )}
                </div>

                {proposalDetail.detail.body && <p className="text-xs leading-relaxed text-chalk">{proposalDetail.detail.body}</p>}

                {proposalDetail.detail.revisionsSinceBase > 0 && proposalDetail.detail.status === 'open' && (
                  <div role="alert" className="rounded-sm border border-signal-soft/40 bg-signal/10 px-3 py-2 text-xs text-signal-soft">
                    The blueprint has {proposalDetail.detail.revisionsSinceBase} new revision
                    {proposalDetail.detail.revisionsSinceBase === 1 ? '' : 's'} since this fork. Accepting replaces the current head with this proposal&apos;s SQL.
                  </div>
                )}
              </Card>

              {proposalDetail.diff && <DiffView diff={proposalDetail.diff} />}

              <Dialog open={acceptConfirmOpen} onClose={() => setAcceptConfirmOpen(false)} title={`Accept proposal #${proposalDetail.detail.number}?`}>
                <div className="space-y-4">
                  <p className="text-xs text-chalk-dim">
                    This appends a new revision to <strong>{blueprint.title}</strong> with this proposal&apos;s SQL.
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setAcceptConfirmOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      disabled={proposalDetail.busy !== null}
                      onClick={() => void handleAcceptProposal()}
                    >
                      {proposalDetail.busy === 'accept' ? 'Accepting…' : 'Confirm accept'}
                    </Button>
                  </div>
                </div>
              </Dialog>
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

      <Dialog open={proposeOpen} onClose={() => setProposeOpen(false)} title="Propose changes to parent">
        <form onSubmit={(e) => void handlePropose(e)} className="space-y-4">
          <label className="block space-y-1 text-xs">
            <span className="text-chalk-dim">Title</span>
            <input
              required
              maxLength={100}
              value={propTitle}
              onChange={(e) => setPropTitle(e.target.value)}
              className="w-full rounded-sm border border-rule bg-ink-950 px-3 py-2 text-xs text-chalk"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="text-chalk-dim">Description (optional)</span>
            <textarea
              maxLength={2000}
              rows={3}
              value={propBody}
              onChange={(e) => setPropBody(e.target.value)}
              className="w-full rounded-sm border border-rule bg-ink-950 px-3 py-2 text-xs text-chalk"
            />
          </label>
          {revList && (
            <label className="block space-y-1 text-xs">
              <span className="text-chalk-dim">Fork revision</span>
              <select
                value={propRev ?? blueprint.latestRev}
                onChange={(e) => setPropRev(Number(e.target.value))}
                className="w-full rounded-sm border border-rule bg-ink-950 px-2.5 py-1.5 text-xs text-chalk"
              >
                {revList.revisions.map((r) => (
                  <option key={r.rev} value={r.rev}>
                    rev {r.rev}{r.message ? ` — ${r.message}` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {outgoing.error && <ErrorBanner error={outgoing.error} />}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setProposeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={outgoing.busy || !propTitle.trim()}>
              {outgoing.busy ? 'Submitting…' : 'Submit proposal'}
            </Button>
          </div>
        </form>
      </Dialog>

      <LocalLinkDialog
        open={localLinkOpen}
        onClose={() => setLocalLinkOpen(false)}
        input={input}
        title={blueprint.title}
      />
    </div>
  );
}
