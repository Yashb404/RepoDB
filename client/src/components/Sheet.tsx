import type { ReactNode } from 'react';
import { stagger } from '../stagger';

type Props = {
  number: string; // drawing-sheet number shown in the corner, e.g. "01"
  title: string;
  aside?: ReactNode; // right side of the title bar
  footer?: ReactNode;
  className?: string;
  reveal: number; // position in the page-load stagger
  children: ReactNode;
};

// One numbered panel of the workspace, styled as a sheet on a drafting table.
export function Sheet({ number, title, aside, footer, className = '', reveal, children }: Props) {
  return (
    <section className={`sheet reveal flex min-h-0 min-w-0 flex-col ${className}`} style={stagger(reveal)}>
      <header className="flex items-center justify-between gap-3 border-b border-dashed border-rule px-3.5 py-2">
        <h2 className="label flex items-baseline gap-2.5">
          <span className="text-signal">{number}</span>
          <span className="text-chalk">{title}</span>
        </h2>
        {aside && <div className="text-[11px] text-chalk-faint">{aside}</div>}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
      {footer && <footer className="border-t border-dashed border-rule">{footer}</footer>}
    </section>
  );
}
