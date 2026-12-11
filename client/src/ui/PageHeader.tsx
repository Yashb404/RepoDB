import type { ReactNode } from 'react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  meta?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, meta, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
      <div className="min-w-0 space-y-1.5">
        {meta && <div className="flex flex-wrap items-center gap-2 text-xs text-chalk-dim">{meta}</div>}
        <h1 className="truncate font-display text-2xl font-normal tracking-tight text-chalk sm:text-3xl">{title}</h1>
        {subtitle && <p className="text-xs text-chalk-dim">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
