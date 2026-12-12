import { useState } from 'react';
import { Button } from './Button';

export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in some headless contexts
    }
  }

  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-fg-muted">{label}</span>
      <div className="flex items-center gap-2 rounded-md border border-border bg-bg px-3 py-2">
        <code className="min-w-0 flex-1 truncate font-code text-xs text-fg">{value}</code>
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}
