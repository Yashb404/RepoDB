import { useState } from 'react';
import { Button } from './Button';

export function SecretField({
  value,
  label,
  defaultRevealed = false,
}: {
  value: string;
  label: string;
  defaultRevealed?: boolean;
}) {
  const [revealed, setRevealed] = useState(defaultRevealed);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-chalk-dim">{label}</span>
      <div className="flex items-center gap-2 rounded-sm border border-rule bg-ink-950 px-3 py-2">
        <code className="min-w-0 flex-1 truncate font-code text-xs text-chalk">
          {revealed ? value : '•••••••••••••••••••••••••••••••••••••••••••'}
        </code>
        <Button size="sm" variant="ghost" onClick={() => setRevealed((r) => !r)}>
          {revealed ? 'Hide' : 'Reveal'}
        </Button>
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}
