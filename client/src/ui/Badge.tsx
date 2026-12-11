import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-rule bg-ink-850 text-chalk-dim',
  accent: 'border-signal/40 bg-signal/15 text-signal-soft',
  ok: 'border-ok/40 bg-ok/15 text-ok',
  warn: 'border-signal-soft/50 bg-signal/20 text-signal-soft',
  danger: 'border-fault/50 bg-fault/15 text-fault',
};

export function Badge({ tone = 'neutral', children, className = '' }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[11px] ${TONE_CLASSES[tone]} ${className}`}>
      {children}
    </span>
  );
}
