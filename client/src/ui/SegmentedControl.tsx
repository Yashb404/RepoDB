import type { ReactNode } from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string; // the accessible name; shown when no icon is given
  icon?: ReactNode;
}

/** A row of mutually exclusive choices (radio semantics), e.g. the theme switch. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={option.icon ? option.label : undefined}
            title={option.icon ? option.label : undefined}
            onClick={() => onChange(option.value)}
            className={`inline-flex h-6 cursor-pointer items-center justify-center rounded px-2 text-xs transition-colors ${
              active ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg'
            }`}
          >
            {option.icon ?? option.label}
          </button>
        );
      })}
    </div>
  );
}
