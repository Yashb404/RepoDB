import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { navigate } from '../core/route';

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  children: ReactNode;
}

// An ordinary <a> (so open-in-new-tab works) that navigates in-app on a plain click.
export function Link({ to, className = '', children, onClick, ...rest }: LinkProps) {
  return (
    <a
      href={to}
      className={className}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
