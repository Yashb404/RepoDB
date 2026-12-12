import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'border-brand/60 bg-brand text-on-brand hover:bg-brand-hover',
  secondary: 'border-border-strong bg-surface-2 text-fg hover:bg-surface-3',
  ghost: 'border-transparent text-fg-muted hover:bg-surface-2 hover:text-fg',
  danger: 'border-danger/40 bg-danger/10 text-danger hover:bg-danger/20',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-8 px-3 text-[13px]',
};

/** Shared by <Button> and link-styled buttons so both look identical. */
export function buttonClasses(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md'): string {
  return `inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]}`;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = 'secondary', size = 'md', className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${buttonClasses(variant, size)} ${className}`} {...props} />;
}
