import { X } from 'lucide-react';

export interface ToasterEntry {
  id: number;
  message: string;
  tone: 'ok' | 'error' | 'info';
}

const TONE_CLASS: Record<ToasterEntry['tone'], string> = {
  ok: 'border-ok/40 bg-surface text-fg',
  error: 'border-danger/50 bg-surface text-danger',
  info: 'border-border bg-surface text-fg',
};

export function Toaster({ toasts, onDismiss }: { toasts: readonly ToasterEntry[]; onDismiss: (id: number) => void }) {
  if (toasts.length === 0) return null;

  const polite = toasts.filter((t) => t.tone !== 'error');
  const alerts = toasts.filter((t) => t.tone === 'error');

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:items-end">
      <div role="status" aria-live="polite" className="flex w-full max-w-sm flex-col gap-2">
        {polite.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={onDismiss} />
        ))}
      </div>
      {alerts.map((item) => (
        <div key={item.id} role="alert" className="w-full max-w-sm">
          <ToastCard item={item} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}

function ToastCard({ item, onDismiss }: { item: ToasterEntry; onDismiss: (id: number) => void }) {
  return (
    <div
      className={`pointer-events-auto flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-[13px] shadow-card motion-safe:transition-opacity motion-reduce:transition-none ${TONE_CLASS[item.tone]}`}
    >
      <span className="min-w-0 flex-1">{item.message}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(item.id)}
        className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-fg-muted hover:bg-surface-2 hover:text-fg"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
