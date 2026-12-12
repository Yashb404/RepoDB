import type { KeyboardEvent, PointerEvent } from 'react';

/**
 * A splitter that supports pointer dragging and keyboard resizing.
 * The parent converts the pointer position into a size, keeping this layout-agnostic.
 */
export function ResizeHandle({
  label,
  value,
  min,
  max,
  onChange,
  fromPointer,
  orientation = 'horizontal',
  reverse = false,
  step = 32,
  className = '',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (next: number) => void;
  fromPointer: (clientPosition: number) => number;
  orientation?: 'horizontal' | 'vertical';
  reverse?: boolean;
  step?: number;
  className?: string;
}) {
  const vertical = orientation === 'vertical';
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(fromPointer(vertical ? e.clientX : e.clientY));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keyValues: Record<string, number> = vertical
      ? reverse
        ? { ArrowRight: value - step, ArrowLeft: value + step, Home: max, End: min }
        : { ArrowRight: value + step, ArrowLeft: value - step, Home: max, End: min }
      : { ArrowUp: value + step, ArrowDown: value - step, Home: max, End: min };
    const next = keyValues[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(next);
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      className={`group relative shrink-0 touch-none outline-none ${
        vertical ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize'
      } ${className}`}
    >
      <div
        className={`absolute bg-border transition-colors group-hover:bg-brand/60 group-focus-visible:bg-brand ${
          vertical ? 'inset-y-0 left-1/2 w-px -translate-x-1/2' : 'inset-x-0 top-1/2 h-px -translate-y-1/2'
        }`}
      />
      <div
        className={`absolute rounded-full bg-border-strong transition-colors group-hover:bg-brand/70 group-focus-visible:bg-brand ${
          vertical ? 'top-1/2 left-1/2 h-10 w-1 -translate-x-1/2 -translate-y-1/2' : 'top-1/2 left-1/2 h-1 w-10 -translate-x-1/2 -translate-y-1/2'
        }`}
      />
    </div>
  );
}
