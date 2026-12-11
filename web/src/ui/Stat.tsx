import type { ReactNode } from 'react';
import { cx } from './cx';
import styles from './shared.module.css';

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
  return (
    <div className={cx(styles.statistic, className)} data-tone={tone}>
      <p className={styles.metadata}>{label}</p>
      <p className={styles.statValue}>{value}</p>
      {hint && <p className={styles.metadata}>{hint}</p>}
    </div>
  );
}
