import type { ReactNode } from 'react';
import { navigate } from '../route';

// An ordinary <a> (so open-in-new-tab works) that navigates in-app on a plain click.
export function Link({ to, className = '', children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}
