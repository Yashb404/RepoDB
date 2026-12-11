import type { ReactNode } from 'react';

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-sm border border-dashed border-rule bg-ink-900/50 px-6 py-10 text-center">
      <p className="text-sm font-medium text-chalk">{title}</p>
      <p className="max-w-md text-xs text-chalk-dim">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
