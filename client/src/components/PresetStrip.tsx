import type { Preset } from '../core/presets';
import { stagger } from '../stagger';

type Props = { presets: Preset[]; activeId: string | null; onPick: (preset: Preset) => void };

// The three example drawings. Picking one replaces all three editors.
export function PresetStrip({ presets, activeId, onPick }: Props) {
  return (
    <nav aria-label="Examples" className="reveal" style={stagger(1)}>
      <p className="label mb-2">Start from an example</p>
      <ul className="flex snap-x gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
        {presets.map((preset, index) => {
          const active = preset.id === activeId;
          return (
            <li key={preset.id} className="w-72 shrink-0 snap-start sm:w-auto">
              <button
                type="button"
                onClick={() => onPick(preset)}
                aria-pressed={active}
                className={`group sheet h-full w-full px-3.5 py-3 text-left transition-colors hover:bg-ink-850 ${
                  active ? 'border-signal/70 bg-ink-850' : ''
                }`}
              >
                <span className="label flex items-center justify-between">
                  <span>
                    <span className="text-signal">A-{index + 1}</span> {preset.title}
                  </span>
                  <span className={active ? 'text-signal-soft' : 'text-chalk-faint group-hover:text-chalk-dim'}>
                    {active ? 'loaded' : 'load →'}
                  </span>
                </span>
                <span className="mt-1.5 block text-[11.5px] leading-snug text-chalk-dim">{preset.blurb}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
