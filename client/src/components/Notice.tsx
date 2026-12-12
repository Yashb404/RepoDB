import { X } from 'lucide-react';
import type { ReactNode } from 'react';
type Props = { children: ReactNode; actionLabel: string; onAction: () => void; onDismiss: () => void };

// A one-line message with an action, e.g. "Replaced your SQL · Undo".
export function Notice({ children, actionLabel, onAction, onDismiss }: Props) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand/40 bg-brand/10 px-3.5 py-2 text-[13px]">
      <span className="text-fg">{children}</span>
      <span className="flex items-center gap-3">
        <button type="button" onClick={onAction} className="cursor-pointer text-xs font-medium text-brand-fg underline underline-offset-4 hover:text-fg">
          {actionLabel}
        </button>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="cursor-pointer rounded p-0.5 text-fg-subtle hover:text-fg">
          <X size={14} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
