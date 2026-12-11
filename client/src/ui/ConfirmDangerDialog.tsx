import { useState } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';

export interface ConfirmDangerDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmWord: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDangerDialog({
  open,
  onClose,
  title,
  description,
  confirmWord,
  confirmLabel,
  busy = false,
  onConfirm,
}: ConfirmDangerDialogProps) {
  const [typed, setTyped] = useState('');
  const matches = typed === confirmWord;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!matches || busy) return;
    await onConfirm();
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        setTyped('');
        onClose();
      }}
      title={title}
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs leading-relaxed text-chalk-dim">{description}</p>
        <label className="block space-y-1.5 text-xs">
          <span className="text-chalk-dim">
            Type <code className="rounded-sm bg-ink-950 px-1.5 py-0.5 font-code text-chalk">{confirmWord}</code> to confirm
          </span>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            className="w-full rounded-sm border border-rule bg-ink-950 px-3 py-2 font-code text-xs text-chalk"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              setTyped('');
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button type="submit" variant="danger" disabled={!matches || busy}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
