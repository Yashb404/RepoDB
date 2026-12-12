import type { BlueprintView, ProposalSummary } from '@repodb/contract';
import { ChevronLeft, ChevronRight, GitPullRequest } from 'lucide-react';
import { useState } from 'react';
import { FindingList } from '../../components/Findings';
import { Link } from '../../components/Link';
import { Workbench } from '../../components/workbench/Workbench';
import type { BlueprintBusy } from '../../core/hooks';
import { blueprintPath } from '../../core/route';
import type { RunInput } from '../../core/runner/types';
import type { EngineApi } from '../../core/runner/useEngine';
import { Badge, Button, inputClasses } from '../../ui';
import { PROPOSAL_TONE } from './proposalTone';

type Props = {
  blueprint: BlueprintView;
  input: RunInput;
  baseline: RunInput;
  onEdit: (field: keyof RunInput, value: string) => void;
  engine: EngineApi;
  isOwner: boolean;
  dirty: boolean;
  busy: BlueprintBusy;
  outgoing: ProposalSummary[] | null;
  onSaveRevision: (message: string) => void;
  onDiscard: () => void;
};

/** The SQL tab: which revision you're on, the owner's commit bar, then the workbench. */
export function CodeTab({ blueprint: bp, input, baseline, onEdit, engine, isOwner, dirty, busy, outgoing, onSaveRevision, onDiscard }: Props) {
  const [message, setMessage] = useState('');
  const isLatest = bp.rev === bp.latestRev;

  return (
    <div className="flex flex-1 flex-col gap-3">
      <section aria-label="Revisions" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface px-3 py-2">
        <nav aria-label="Revision navigation" className="flex items-center gap-1 text-[13px]">
          <RevLink slug={bp.slug} rev={bp.rev - 1} disabled={bp.rev <= 1} label="‹ older" icon="left" />
          <span className="px-1.5 font-medium text-fg">
            Revision {bp.rev} of {bp.latestRev}
          </span>
          <RevLink slug={bp.slug} rev={bp.rev + 1} disabled={isLatest} label="newer ›" icon="right" />
        </nav>
        {bp.message && <span className="min-w-0 truncate text-[13px] text-fg-muted italic">“{bp.message}”</span>}
        {!isLatest && (
          <Link to={blueprintPath(bp.slug)} className="text-[13px] font-medium text-brand-fg underline underline-offset-4">
            Go to latest
          </Link>
        )}

        {isOwner ? (
          <form
            className="ml-auto flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none"
            onSubmit={(event) => {
              event.preventDefault();
              onSaveRevision(message.trim());
            }}
          >
            {dirty && (
              <Button variant="ghost" size="sm" onClick={onDiscard}>
                Discard edits
              </Button>
            )}
            <input
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={200}
              placeholder={dirty ? 'What changed? (optional)' : 'No edits to save yet'}
              aria-label="Revision message"
              className={`${inputClasses} h-7 min-w-0 flex-1 py-0 font-code text-[12.5px] sm:w-72 sm:flex-none`}
            />
            <Button type="submit" variant="primary" size="sm" disabled={!dirty || busy !== null}>
              {busy === 'revision' ? 'Saving…' : 'Save revision'}
            </Button>
          </form>
        ) : (
          <p className="ml-auto text-[13px] text-fg-muted">
            Read-only for you: run it, edit it here, and <strong className="font-medium text-fg">Fork</strong> to keep your own copy.
          </p>
        )}
      </section>

      {bp.warnings.length > 0 && (
        <div className="rounded-lg border border-warn/40 bg-warn/10 px-3.5 py-2.5 text-[13px] text-warn">
          Scanner warnings on this revision (saved anyway):
          <FindingList findings={bp.warnings} tone="warn" />
        </div>
      )}

      {outgoing && outgoing.length > 0 && (
        <section className="rounded-lg border border-border bg-surface px-3.5 py-2.5">
          <h3 className="text-xs font-medium text-fg-muted">Your proposals to this parent</h3>
          <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            {outgoing.map((p) => (
              <li key={p.number} className="flex items-center gap-2">
                <GitPullRequest size={14} aria-hidden="true" className="text-fg-subtle" />
                <span className="font-code text-xs text-fg-subtle">#{p.number}</span>
                <span className="text-fg">{p.title}</span>
                <Badge tone={PROPOSAL_TONE[p.status]}>{p.status}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Workbench input={input} onEdit={onEdit} engine={engine} baseline={baseline} />
    </div>
  );
}

function RevLink({ slug, rev, disabled, label, icon }: { slug: string; rev: number; disabled: boolean; label: string; icon: 'left' | 'right' }) {
  const Icon = icon === 'left' ? ChevronLeft : ChevronRight;
  const base = 'inline-flex h-7 items-center rounded-md px-1.5';
  if (disabled) {
    return (
      <span className={`${base} text-fg-subtle/60`} aria-disabled="true">
        <Icon size={15} aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <Link to={blueprintPath(slug, rev)} title={label} className={`${base} text-fg-muted hover:bg-surface-2 hover:text-fg`}>
      <Icon size={15} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </Link>
  );
}
