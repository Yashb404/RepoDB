import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemeChoice } from '../core/theme';
import { useTheme } from '../core/hooks';
import { SegmentedControl } from '../ui';

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'System theme', icon: Monitor },
];

/** Full switch (system / light / dark), or one button that cycles them when space is tight. */
export function ThemeSwitch({ compact = false }: { compact?: boolean }) {
  const { choice, setChoice } = useTheme();

  if (compact) {
    const index = OPTIONS.findIndex((o) => o.value === choice);
    const current = OPTIONS[index] ?? OPTIONS[0]!;
    const next = OPTIONS[(index + 1) % OPTIONS.length]!;
    const Icon = current.icon;
    return (
      <button
        type="button"
        onClick={() => setChoice(next.value)}
        aria-label={`${current.label}. Switch to ${next.label.toLowerCase()}`}
        title={current.label}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg"
      >
        <Icon size={16} aria-hidden="true" />
      </button>
    );
  }

  return (
    <SegmentedControl
      label="Theme"
      value={choice}
      onChange={setChoice}
      options={OPTIONS.map(({ value, label, icon: Icon }) => ({ value, label, icon: <Icon size={14} aria-hidden="true" /> }))}
    />
  );
}
