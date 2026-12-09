import type { ReactNode } from 'react';
import { cx } from './cx';

export function Stat({
  label,
  value,
  hint,
  tone = 'default',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'default' | 'accent' | 'critical' | 'good';
  className?: string;
}) {
  const color = {
    default: 'text-ink-100',
    accent: 'text-accent-300',
    critical: 'text-rose-300',
    good: 'text-emerald-300',
  }[tone];
  return (
    <div className={cx('rounded-lg border border-ink-700/70 bg-ink-850/70 px-4 py-3', className)}>
      <p className="eyebrow">{label}</p>
      <p className={cx('num mt-1 text-2xl font-semibold tracking-tight', color)}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-300">{hint}</p>}
    </div>
  );
}
