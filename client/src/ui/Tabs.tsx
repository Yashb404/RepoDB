import type { ReactNode } from 'react';
import { Link } from '../components/Link';

export interface TabItem {
  id: string;
  label: string;
  href: string;
  active: boolean;
  icon?: ReactNode;
  count?: number;
}

/** Page-level tabs (links), GitHub style: icon, label, optional count pill, green underline when active. */
export function Tabs({ items }: { items: TabItem[] }) {
  return (
    <nav aria-label="Tabs" className="flex gap-1 overflow-x-auto border-b border-border">
      {items.map((item) => (
        <Link
          key={item.id}
          to={item.href}
          aria-current={item.active ? 'page' : undefined}
          className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] whitespace-nowrap transition-colors ${
            item.active ? 'border-brand font-medium text-fg' : 'border-transparent text-fg-muted hover:border-border-strong hover:text-fg'
          }`}
        >
          {item.icon}
          {item.label}
          {item.count !== undefined && (
            <span className="rounded-full bg-surface-3 px-1.5 py-px text-[11px] font-medium text-fg-muted tabular-nums">{item.count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
