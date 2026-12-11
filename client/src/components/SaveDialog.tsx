import type { Expiry, FieldWarning } from '@repodb/contract';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../core/auth';
import type { ApiError } from '../core/errors';
import type { FieldFinding } from '../core/secrets';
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
      className="sheet m-auto w-[min(34rem,92vw)] p-0 text-chalk backdrop:bg-ink-950/75 backdrop:backdrop-blur-sm"
    >
      <form
        className="space-y-4 p-5"
        onSubmit={(event) => {
          event.preventDefault();
          onSave({ title: title.trim() || 'Untitled', expiry });
        }}
      >
        <h2 id="save-title" className="font-display text-3xl italic">
          Save &amp; share
        </h2>

        <label className="block">
          <span className="label">Title</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            className="mt-1 w-full border border-rule bg-ink-950 px-3 py-2 font-code text-[13px] outline-none focus:border-signal-soft"
          />
        </label>

        <fieldset>
          <legend className="label">Link expires after</legend>
          <div className={`mt-1.5 grid gap-2 ${user ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {expiries.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer border px-2 py-1.5 text-center text-[12px] ${
                  expiry === option.value ? 'border-signal bg-signal/15 text-chalk' : 'border-rule text-chalk-dim hover:border-chalk-faint'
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
          <p className="text-[11px] text-chalk-faint">Signed-in saves stay editable from any device and can last 90 days.</p>
        )}

        {blocking.length > 0 && (
          <div role="alert" className="border-l-2 border-fault bg-fault/8 px-3 py-2 text-[12px]">
            <p>This looks like a real secret. Remove it to save:</p>
            <FindingList findings={blocking} tone="fault" />
          </div>
        )}
        {warnings.length > 0 && (
          <div className="border-l-2 border-signal-soft bg-signal/8 px-3 py-2 text-[12px]">
            <p>These look like tokens. They will be saved; remove them if they are real:</p>
            <FindingList findings={warnings} tone="warn" />
          </div>
        )}

        <p className="text-[11.5px] leading-relaxed text-chalk-dim">
          Saving uploads the SQL text of all three panes. Anyone with the link can read it until it expires or you delete it.
          Your SQL still only ever runs in a browser, never on the server.
        </p>

        {error && <ErrorBanner error={error} />}

        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancel} className="label px-3 py-2 text-chalk-dim hover:text-chalk">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || blocking.length > 0}
            className="label bg-signal px-4 py-2 font-semibold text-ink-950 hover:bg-signal-soft disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? 'Saving…' : 'Save & get link'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
