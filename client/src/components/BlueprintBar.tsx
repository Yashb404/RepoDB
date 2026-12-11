import { useState } from 'react';
import type { Blueprint } from '../api';
import { blueprintPath } from '../route';
import { timeUntil } from '../time';
import { FindingList } from './Findings';
import { Link } from './Link';

type Props = {
  blueprint: Blueprint;
  isOwner: boolean;
  dirty: boolean; // editors differ from the shown revision
  busy: null | 'revision' | 'fork' | 'delete';
  onSaveRevision: (message: string) => void;
  onFork: () => void;
  onDelete: () => void;
  onDiscard: () => void;
};

// Repo-style header for a saved blueprint: identity, revision navigation, and what you can do with it.
export function BlueprintBar({ blueprint: bp, isOwner, dirty, busy, onSaveRevision, onFork, onDelete, onDiscard }: Props) {
  const [message, setMessage] = useState('');
  const isLatest = bp.rev === bp.latestRev;

  return (
    <section aria-label="Blueprint" className="sheet reveal space-y-3 px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate font-display text-3xl leading-tight italic">{bp.title}</h2>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-chalk-dim">
            <span className="font-code text-chalk-faint">{bp.slug}</span>
            {bp.forkedFrom && (
              <span>
                forked from{' '}
                <Link to={blueprintPath(bp.forkedFrom.slug, bp.forkedFrom.rev)} className="text-chalk underline decoration-dotted underline-offset-4">
                  {bp.forkedFrom.slug.slice(0, 8)}… rev {bp.forkedFrom.rev}
                </Link>
              </span>
            )}
            <span>
              {bp.forkCount} fork{bp.forkCount === 1 ? '' : 's'}
            </span>
            <span>expires {timeUntil(bp.expiresAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onFork} disabled={busy !== null} className="label border border-rule px-3 py-2 hover:border-chalk-faint disabled:opacity-40">
            {busy === 'fork' ? 'Forking…' : dirty ? 'Fork with my edits' : 'Fork'}
          </button>
          {isOwner && (
            <button type="button" onClick={onDelete} disabled={busy !== null} className="label border border-fault/50 px-3 py-2 text-fault hover:bg-fault/10 disabled:opacity-40">
              {busy === 'delete' ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      </div>

      <nav aria-label="Revisions" className="flex flex-wrap items-center gap-3 border-t border-dashed border-rule pt-3 text-[12px]">
        <RevLink slug={bp.slug} rev={bp.rev - 1} disabled={bp.rev <= 1} label="‹ older" />
        <span className="label text-chalk">
          Revision {bp.rev} of {bp.latestRev}
        </span>
        <RevLink slug={bp.slug} rev={bp.rev + 1} disabled={isLatest} label="newer ›" />
        {bp.message && <span className="truncate text-chalk-dim italic">“{bp.message}”</span>}
        {!isLatest && (
          <Link to={blueprintPath(bp.slug)} className="label ml-auto text-signal-soft underline underline-offset-4">
            Go to latest
          </Link>
        )}
      </nav>

      {bp.warnings.length > 0 && (
        <div className="text-[11.5px] text-signal-soft">
          Scanner warnings on this revision (saved anyway):
          <FindingList findings={bp.warnings} tone="warn" />
        </div>
      )}

      {isOwner ? (
        <form
          className="flex flex-wrap items-center gap-2 border-t border-dashed border-rule pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveRevision(message.trim());
          }}
        >
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={200}
            placeholder="What changed? (optional)"
            aria-label="Revision message"
            className="min-w-48 flex-1 border border-rule bg-ink-950 px-3 py-1.5 font-code text-[12.5px] outline-none focus:border-signal-soft"
          />
          <button
            type="submit"
            disabled={!dirty || busy !== null}
            className="label bg-signal px-4 py-2 font-semibold text-ink-950 hover:bg-signal-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy === 'revision' ? 'Saving…' : 'Save revision'}
          </button>
          {dirty && (
            <button type="button" onClick={onDiscard} className="label px-2 py-2 text-chalk-dim hover:text-chalk">
              Discard edits
            </button>
          )}
          {!dirty && <span className="text-[11px] text-chalk-faint">Edit the SQL to save a new revision.</span>}
        </form>
      ) : (
        <p className="border-t border-dashed border-rule pt-3 text-[11.5px] text-chalk-dim">
          Read-only for you: run it, edit it locally, and <strong className="text-chalk">Fork</strong> to keep your own copy.
        </p>
      )}
    </section>
  );
}

function RevLink({ slug, rev, disabled, label }: { slug: string; rev: number; disabled: boolean; label: string }) {
  if (disabled) return <span className="label text-chalk-faint/60">{label}</span>;
  return (
    <Link to={blueprintPath(slug, rev)} className="label text-chalk-dim hover:text-chalk">
      {label}
    </Link>
  );
}
