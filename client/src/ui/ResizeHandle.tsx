import type { KeyboardEvent, PointerEvent } from 'react';

/**
 * A horizontal splitter. Drag it, or focus it and use the arrow keys.
 * The parent turns the pointer's Y position into a size, so this stays layout-agnostic.
 */
export function ResizeHandle({
  label,
  value,
  min,
  max,
  onChange,
  fromPointer,
  step = 32,
  className = '',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  fromPointer: (clientY: number) => number;
  step?: number;
  className?: string;
}) {
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(fromPointer(e.clientY));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = { ArrowUp: value + step, ArrowDown: value - step, Home: max, End: min }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(next);
  };

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className={`group relative h-2 shrink-0 cursor-row-resize touch-none outline-none ${className}`}
    >
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border transition-colors group-hover:bg-brand/60 group-focus-visible:bg-brand" />
      <div className="absolute top-1/2 left-1/2 h-1 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-border-strong transition-colors group-hover:bg-brand/70 group-focus-visible:bg-brand" />
    </div>
  );
}
