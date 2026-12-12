import { useState } from 'react';
import { Button } from './Button';

export function SecretField({
  value,
  label,
  defaultRevealed = false,
  onCopy,
}: {
  value: string;
  label: string;
  defaultRevealed?: boolean;
  onCopy?: () => void;
}) {
  const [revealed, setRevealed] = useState(defaultRevealed);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      onCopy?.();
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-fg-muted">{label}</span>
      <div className="flex items-center gap-2 rounded-md border border-border bg-bg px-3 py-2">
        <code className="min-w-0 flex-1 truncate font-code text-xs text-fg">
          {revealed ? value : '•••••••••••••••••••••••••••••••••••••••••••'}
        </code>
        <Button size="sm" variant="ghost" onClick={() => setRevealed((r) => !r)}>
          {revealed ? 'Hide' : 'Reveal'}
        </Button>
        <Button size="sm" variant="secondary" onClick={copy}>
          Copy
        </Button>
      </div>
    </div>
  );
}
