import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-accent-400 text-ink-950 hover:bg-accent-300 disabled:bg-ink-600 disabled:text-ink-400 shadow-[0_0_0_1px_rgb(79_209_234/0.4),0_8px_24px_-12px_rgb(79_209_234/0.6)]',
  secondary:
    'border border-ink-600 bg-ink-850 text-ink-100 hover:border-ink-500 hover:bg-ink-800 disabled:text-ink-400',
  ghost: 'text-ink-200 hover:bg-ink-800 hover:text-ink-100 disabled:text-ink-500',
  danger: 'border border-risk-critical/50 bg-risk-critical/10 text-rose-200 hover:bg-risk-critical/20',
};
const SIZE: Record<Size, string> = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
    >
      {loading && (
        <span
          className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-hidden
        />
      )}
      {children}
    </button>
  );
}
