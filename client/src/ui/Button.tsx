import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-signal text-ink-950 font-semibold hover:bg-signal-soft disabled:opacity-45',
  secondary: 'border border-rule bg-ink-850 text-chalk hover:border-chalk-dim disabled:opacity-45',
  ghost: 'text-chalk-dim hover:bg-ink-850 hover:text-chalk disabled:opacity-45',
  danger: 'border border-fault/50 bg-fault/15 text-fault hover:bg-fault/25 disabled:opacity-45',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
}

export function Button({ variant = 'secondary', size = 'md', className = '', type = 'button', ...props }: ButtonProps) {
  const padding = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-2 text-xs';
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-sm transition-colors disabled:cursor-not-allowed ${padding} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
