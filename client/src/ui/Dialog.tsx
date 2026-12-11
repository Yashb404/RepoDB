import { useEffect, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-auto w-full max-w-lg rounded-sm border border-rule bg-ink-900 p-0 text-chalk backdrop:bg-ink-950/80"
    >
      <div className="space-y-4 p-6">
        <div className="flex items-center justify-between gap-4 border-b border-rule pb-3">
          <h2 id="dialog-title" className="text-sm font-semibold text-chalk">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer px-1.5 py-0.5 text-xs text-chalk-dim hover:text-chalk"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
