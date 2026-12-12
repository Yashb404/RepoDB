import type { Expiry, FieldWarning } from '@repodb/contract';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../core/auth';
import type { ApiError } from '../core/errors';
import type { FieldFinding } from '../core/secrets';
import { Button, inputClasses } from '../ui';
import { ErrorBanner } from './ErrorBanner';
import { FindingList } from './Findings';

type Props = {
  open: boolean;
  defaultTitle: string;
  findings: FieldFinding[]; // from the client-side scan of the current SQL
  busy: boolean;
  error: ApiError | null;
  onCancel: () => void;
  onSave: (choice: { title: string; expiry: Expiry }) => void;
};

const BASE_EXPIRIES: { value: Expiry; label: string }[] = [
  { value: '1h', label: '1 hour' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

// Native <dialog>: focus trapping, Esc and the backdrop come from the browser.
export function SaveDialog({ open, defaultTitle, findings, busy, error, onCancel, onSave }: Props) {
  const { enabled, user } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(defaultTitle);
  const [expiry, setExpiry] = useState<Expiry>('7d');

  const expiries = user ? [...BASE_EXPIRIES, { value: '90d' as Expiry, label: '90 days' }] : BASE_EXPIRIES;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const blocking: FieldWarning[] = findings.filter((f) => f.severity === 'BLOCK');
  const warnings: FieldWarning[] = findings.filter((f) => f.severity === 'WARN');

  return (
    <dialog
      ref={dialog}
      onClose={onCancel}
      aria-labelledby="save-title"
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-fg shadow-card backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
    >
      <form
        className="space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ title: title.trim() || 'Untitled', expiry });
        }}
      >
        <div>
          <h2 id="save-title" className="text-[15px] font-semibold">
            Save &amp; share
          </h2>
          <p className="mt-0.5 text-[13px] text-fg-muted">Get a link anyone can open, run and fork.</p>
        </div>

        <label className="block">
          <span className="text-[13px] font-medium">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            className={`${inputClasses} mt-1.5 h-9`}
          />
        </label>

        <fieldset>
          <legend className="text-[13px] font-medium">Link expires after</legend>
          <div className={`mt-1.5 grid gap-2 ${user ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {expiries.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer rounded-md border px-2 py-1.5 text-center text-[12.5px] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand/40 ${
                  expiry === option.value ? 'border-brand/60 bg-brand/10 font-medium text-brand-fg' : 'border-border text-fg-muted hover:bg-surface-2 hover:text-fg'
                }`}
              >
                <input
                  type="radio"
                  name="expiry"
                  value={option.value}
                  checked={expiry === option.value}
                  onChange={() => setExpiry(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        {enabled && !user && (
          <p className="text-xs text-fg-subtle">Signed-in saves stay editable from any device and can last 90 days.</p>
        )}

        {blocking.length > 0 && (
          <div role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-[13px] text-fg">
            <p>This looks like a real secret. Remove it to save:</p>
            <FindingList findings={blocking} tone="fault" />
          </div>
        )}
        {warnings.length > 0 && (
          <div className="rounded-md border border-warn/40 bg-warn/10 px-3 py-2 text-[13px] text-fg">
            <p>These look like tokens. They will be saved; remove them if they are real:</p>
            <FindingList findings={warnings} tone="warn" />
          </div>
        )}

        <p className="rounded-md bg-surface-2 px-3 py-2 text-xs leading-relaxed text-fg-muted">
          Saving uploads the SQL text of all three panes. Anyone with the link can read it until it expires or you delete it.
          Your SQL still only ever runs in a browser, never on the server.
        </p>

        {error && <ErrorBanner error={error} />}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || blocking.length > 0}>
            {busy ? 'Saving…' : 'Save & get link'}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
