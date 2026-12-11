import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ children, className = '', ...props }: CardProps) {
  return (
    <div className={`rounded-sm border border-rule bg-ink-900/90 p-5 ${className}`} {...props}>
      {children}
    </div>
  );
}
