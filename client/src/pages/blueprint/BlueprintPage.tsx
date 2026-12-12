import type { Expiry } from '@repodb/contract';
import { Code2, GitCompare, GitPullRequest, History, Settings } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CreatedDialog } from '../../components/CreatedDialog';
import { ErrorBanner } from '../../components/ErrorBanner';
import { LocalLinkDialog } from '../../components/LocalLinkDialog';
import type { Flash } from '../../core/flash';
import { useAuth, useBlueprint, useOutgoingProposals, useProposals, useRevisions } from '../../core/hooks';
import { pickInput } from '../../core/input';
import { blueprintPath, navigate, playgroundPath, type BlueprintTab } from '../../core/route';
import type { EngineApi } from '../../core/runner/useEngine';
import { downloadSqlFile } from '../../core/sqlFile';
import { toast } from '../../core/toast';
import { Button, EmptyState, Skeleton, SkeletonRegion, Tabs, WorkspaceSkeleton } from '../../ui';
import { NotFound } from '../NotFound';
import { BlueprintHeader } from './BlueprintHeader';
import { CodeTab } from './CodeTab';
import { CompareTab } from './CompareTab';
import { HistoryTab } from './HistoryTab';
import { ProposalDetailView, ProposalList } from './ProposalsTab';
import { ProposeDialog } from './ProposeDialog';
import { SettingsTab } from './SettingsTab';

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

/** One blueprint, GitHub-repo style: a header, then tabs (SQL, History, Compare, Proposals, Settings). */
export function BlueprintPage({ slug, tab, rev, base, head, proposalNumber, engine, flash, onFlash }: Props) {
  const { user } = useAuth();
  const { load, input, edit, discard, dirty, isOwner, hasLocalKey, showAuthor, busy, error, actions } = useBlueprint(slug, rev);
  const { revList } = useRevisions(slug, tab === 'history' || tab === 'sql');

  const blueprint = load.state === 'ready' ? load.blueprint : null;
  const ownedByYou = blueprint?.ownedByYou ?? false;
  const parentHead = useMemo(() => (blueprint ? pickInput(blueprint) : null), [blueprint]);
  const proposals = useProposals(slug, isOwner, ownedByYou);
  const outgoing = useOutgoingProposals(slug, blueprint?.forkedFrom?.slug ?? null, isOwner, ownedByYou);

  const [forkExpiry, setForkExpiry] = useState<Expiry>('7d');
  const [localLinkOpen, setLocalLinkOpen] = useState(false);
  const [proposeOpen, setProposeOpen] = useState(false);
  const [now] = useState(() => Date.now());

  if (load.state === 'missing') return <NotFound />;
  if (load.state === 'failed') return <ErrorBanner error={load.error} />;
  if (load.state === 'loading' || !blueprint || !parentHead) {
    return (
      <SkeletonRegion label="Loading blueprint" className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-5 w-72" />
          </div>
          <Skeleton className="h-9 w-56" />
        </div>
        <Skeleton className="h-10 w-80" />
        <WorkspaceSkeleton />
      </SkeletonRegion>
    );
  }

  const fork = async () => {
    const created = await actions.fork(forkExpiry);
    if (!created) return;
    onFlash({ kind: 'created', slug: created.slug, ownerToken: created.ownerToken, how: 'forked' });
    navigate(blueprintPath(created.slug));
  };

  const saveRevision = async (message: string) => {
    const saved = await actions.saveRevision(message);
    if (!saved) return;
    onFlash(null);
    toast(`Revision ${saved.rev} saved`, { tone: 'ok' });
    navigate(blueprintPath(slug, saved.rev));
  };

  const remove = async () => {
    if (!(await actions.remove())) return;
    onFlash({ kind: 'deleted', title: blueprint.title });
    navigate(playgroundPath());
  };

  const tabs = [
    { id: 'sql', label: 'SQL', icon: <Code2 size={15} aria-hidden="true" />, href: blueprintPath(slug, rev ?? undefined, 'sql'), active: tab === 'sql' },
    {
      id: 'history',
      label: 'History',
      icon: <History size={15} aria-hidden="true" />,
      count: blueprint.latestRev,
      href: blueprintPath(slug, undefined, 'history'),
      active: tab === 'history',
    },
    { id: 'compare', label: 'Compare', icon: <GitCompare size={15} aria-hidden="true" />, href: blueprintPath(slug, undefined, 'compare'), active: tab === 'compare' },
    ...(isOwner
      ? [
          {
            id: 'proposals',
            label: 'Proposals',
            icon: <GitPullRequest size={15} aria-hidden="true" />,
            count: proposals.openCount > 0 ? proposals.openCount : undefined,
            href: blueprintPath(slug, undefined, 'proposals'),
            active: tab === 'proposals',
          },
          { id: 'settings', label: 'Settings', icon: <Settings size={15} aria-hidden="true" />, href: blueprintPath(slug, undefined, 'settings'), active: tab === 'settings' },
        ]
      : []),
  ];

  return (
    <div className="flex flex-1 flex-col gap-4">
      {flash?.kind === 'created' && flash.slug === slug && (
        <CreatedDialog slug={slug} ownerToken={flash.ownerToken} how={flash.how} onDone={() => onFlash(null)} />
      )}

      <BlueprintHeader
        blueprint={blueprint}
        signedIn={user !== null}
        canPropose={blueprint.forkedFrom !== null && isOwner}
        forking={busy === 'fork'}
        disabled={busy !== null}
        dirty={dirty}
        expiringSoon={new Date(blueprint.expiresAt).getTime() - now < 24 * 3600 * 1000}
        forkExpiry={forkExpiry}
        onForkExpiry={setForkExpiry}
        onFork={() => void fork()}
        onPropose={() => setProposeOpen(true)}
        onLocalLink={() => setLocalLinkOpen(true)}
        onDownloadSql={() => downloadSqlFile(input, blueprint.title)}
      />

      <Tabs items={tabs} />

      {error && <ErrorBanner error={error} />}

      {tab === 'sql' && (
        <CodeTab
          blueprint={blueprint}
          input={input}
          baseline={parentHead}
          onEdit={edit}
          engine={engine}
          isOwner={isOwner}
          dirty={dirty}
          busy={busy}
          outgoing={blueprint.forkedFrom && isOwner ? outgoing.proposals : null}
          onSaveRevision={(message) => void saveRevision(message)}
          onDiscard={discard}
        />
      )}
      {tab === 'history' && <HistoryTab slug={slug} revList={revList} currentRev={blueprint.rev} />}
      {tab === 'compare' && <CompareTab slug={slug} base={base} head={head} />}
      {tab === 'proposals' && !isOwner && <EmptyState title="Owner only" description="Only the owner of this blueprint can view incoming proposals." />}
      {tab === 'proposals' && isOwner && proposalNumber === null && (
        <ProposalList slug={slug} proposals={proposals.proposals} error={proposals.error} />
      )}
      {tab === 'proposals' && isOwner && proposalNumber !== null && (
        <ProposalDetailView blueprint={blueprint} proposalNumber={proposalNumber} parentHead={parentHead} isOwner={isOwner} />
      )}
      {tab === 'settings' && !isOwner && (
        <EmptyState
          title="Owner only"
          description="Only the owner can change settings for this blueprint. Fork it to get your own copy."
          action={
            <Button variant="secondary" disabled={busy !== null} onClick={() => void fork()}>
              Fork
            </Button>
          }
        />
      )}
      {tab === 'settings' && isOwner && (
        <SettingsTab
          blueprint={blueprint}
          login={user?.login ?? null}
          hasLocalKey={hasLocalKey}
          showAuthor={showAuthor}
          busy={busy}
          onLinkToAccount={() => void actions.linkToAccount()}
          onRegenerateKey={actions.regenerateKey}
          onForgetKey={actions.forgetLocalKey}
          onAttribution={(next) => void actions.setAttribution(next)}
          onDelete={remove}
        />
      )}

      <ProposeDialog
        open={proposeOpen}
        latestRev={blueprint.latestRev}
        revisions={revList?.revisions ?? null}
        busy={outgoing.busy}
        error={outgoing.error}
        onClose={() => setProposeOpen(false)}
        onSubmit={async (proposal) => {
          const ok = Boolean(await outgoing.propose(proposal));
          if (ok) {
            setProposeOpen(false);
            toast('Proposal submitted', { tone: 'ok' });
          }
          return ok;
        }}
      />

      <LocalLinkDialog open={localLinkOpen} onClose={() => setLocalLinkOpen(false)} input={input} title={blueprint.title} />
    </div>
  );
}
