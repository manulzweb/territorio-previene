import type { RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { cx } from './cx';
import styles from './shared.module.css';

const DOT: Record<RiskLevel, string | undefined> = {
  low: styles.lowFill,
  medium: styles.mediumFill,
  high: styles.highFill,
  critical: styles.criticalFill,
};

/** The level is always readable as text. Critical also has a diamond marker. */
export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <span className={cx(styles.riskBadge, className)} data-level={level}>
      <span className={cx(styles.riskMarker, DOT[level])} aria-hidden />
      {LEVEL_LABEL[level]}
    </span>
  );
}

export const riskDotClass = (level: RiskLevel) => DOT[level];
