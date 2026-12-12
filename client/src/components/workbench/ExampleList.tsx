import type { Preset } from '../../core/presets';

type Props = { presets: Preset[]; activeId: string | null; onPick: (preset: Preset) => void };

/** The examples, as a list in the workbench's left pane (wide screens). Picking one replaces all three files. */
export function ExampleList({ presets, activeId, onPick }: Props) {
  return (
    <nav aria-label="Examples" className="px-2 py-3">
      <p className="px-1 pb-1.5 text-[11px] font-medium text-fg-subtle">Examples</p>
      <ul className="flex flex-col gap-0.5">
        {presets.map((preset) => {
          const active = preset.id === activeId;
          return (
            <li key={preset.id}>
              <button
                type="button"
                onClick={() => onPick(preset)}
                aria-pressed={active}
                title={preset.blurb}
                className={`w-full cursor-pointer rounded-md px-2.5 py-2 text-left transition-colors ${
                  active ? 'bg-brand/10' : 'hover:bg-surface-2'
                }`}
              >
                <span className={`block text-[13px] ${active ? 'font-medium text-brand-fg' : 'text-fg'}`}>{preset.title}</span>
                <span className="mt-0.5 line-clamp-2 block text-[11.5px] leading-snug text-fg-subtle">{preset.blurb}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same examples as a scrolling row of chips, for screens without the left pane. */
export function ExampleChips({ presets, activeId, onPick }: Props) {
  return (
    <nav aria-label="Examples" className="lg:hidden">
      <ul className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {presets.map((preset) => {
          const active = preset.id === activeId;
          return (
            <li key={preset.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onPick(preset)}
                aria-pressed={active}
                className={`h-8 cursor-pointer rounded-full border px-3 text-[13px] whitespace-nowrap ${
                  active ? 'border-brand/60 bg-brand/10 text-brand-fg' : 'border-border bg-surface text-fg-muted hover:text-fg'
                }`}
              >
                {preset.title}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
