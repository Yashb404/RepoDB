import type { RevisionSummary } from '@repodb/contract';
import { useState, type FormEvent } from 'react';
import { ErrorBanner } from '../../components/ErrorBanner';
import type { ApiError } from '../../core/errors';
import { Button, Dialog, inputClasses, selectClasses } from '../../ui';

type Props = {
  open: boolean;
  latestRev: number;
  revisions: RevisionSummary[] | null;
  busy: boolean;
  error: ApiError | null;
  onClose: () => void;
  onSubmit: (proposal: { title: string; body: string; fromRev: number }) => Promise<boolean>;
};

/** A fork owner asks the parent's owner to take this fork's SQL. */
export function ProposeDialog({ open, latestRev, revisions, busy, error, onClose, onSubmit }: Props) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [fromRev, setFromRev] = useState<number | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await onSubmit({ title: title.trim(), body: body.trim(), fromRev: fromRev ?? latestRev });
    if (!ok) return;
    setTitle('');
    setBody('');
    setFromRev(null);
  };

  return (
    <Dialog open={open} onClose={onClose} title="Propose changes to parent">
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <label className="block space-y-1.5 text-[13px]">
          <span className="font-medium text-fg">Title</span>
          <input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClasses} />
        </label>
        <label className="block space-y-1.5 text-[13px]">
          <span className="font-medium text-fg">
            Description <span className="font-normal text-fg-subtle">(optional)</span>
          </span>
          <textarea maxLength={2000} rows={4} value={body} onChange={(e) => setBody(e.target.value)} className={inputClasses} />
        </label>
        {revisions && (
          <label className="block space-y-1.5 text-[13px]">
            <span className="font-medium text-fg">Fork revision</span>
            <select value={fromRev ?? latestRev} onChange={(e) => setFromRev(Number(e.target.value))} className={`${selectClasses} w-full`}>
              {revisions.map((r) => (
                <option key={r.rev} value={r.rev}>
                  rev {r.rev}
                  {r.message ? ` — ${r.message}` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {error && <ErrorBanner error={error} />}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !title.trim()}>
            {busy ? 'Submitting…' : 'Submit proposal'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
