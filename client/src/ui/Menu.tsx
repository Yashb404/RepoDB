import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export function Menu({
  trigger,
  triggerAriaLabel,
  children,
  align = 'right',
  placement = 'below',
  triggerClassName = 'flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-fg hover:bg-surface-2',
}: {
  trigger: ReactNode;
  triggerAriaLabel?: string;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  placement?: 'below' | 'above';
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shouldRestoreFocus = useRef(false);
  const closeMenu = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (open) {
      shouldRestoreFocus.current = true;
      const onDocClick = (e: MouseEvent) => {
        if (ref.current && !ref.current.contains(e.target as Node)) {
          shouldRestoreFocus.current = false;
          setOpen(false);
        }
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') setOpen(false);
      };
      document.addEventListener('mousedown', onDocClick);
      document.addEventListener('keydown', onKey);
      return () => {
        document.removeEventListener('mousedown', onDocClick);
        document.removeEventListener('keydown', onKey);
      };
    }
    if (shouldRestoreFocus.current) {
      shouldRestoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerAriaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          shouldRestoreFocus.current = !open;
          setOpen((o) => !o);
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-50 min-w-48 rounded-lg border border-border bg-surface p-1 shadow-card ${align === 'right' ? 'right-0' : 'left-0'} ${placement === 'below' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}
        >
          {children(closeMenu)}
        </div>
      )}
    </div>
  );
}
