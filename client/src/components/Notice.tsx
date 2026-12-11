import type { ReactNode } from 'react';
type Props = { children: ReactNode; actionLabel: string; onAction: () => void; onDismiss: () => void };

// A one-line message with an action, e.g. "Replaced your SQL · Undo".
export function Notice({ children, actionLabel, onAction, onDismiss }: Props) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border border-signal/50 bg-signal/10 px-3.5 py-2 text-[12px]">
      <span className="text-chalk">{children}</span>
      <span className="flex gap-4">
        <button type="button" onClick={onAction} className="label text-signal-soft underline underline-offset-4 hover:text-signal">
          {actionLabel}
        </button>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-chalk-faint hover:text-chalk">
          ✕
        </button>
      </span>
    </div>
  );
}
