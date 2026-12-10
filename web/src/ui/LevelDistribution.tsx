import { formatInt, formatPct } from '@/config/format';
import { RISK_LEVELS, type LevelCounts } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { cx } from './cx';
import { riskDotClass } from './RiskBadge';
import styles from './shared.module.css';

/** Stacked bar paired with counts and shares in a text legend. */
export function LevelDistribution({
  counts,
  unit = 'inmuebles',
  compact,
}: {
  counts: LevelCounts;
  unit?: string;
  compact?: boolean;
}) {
  const total = RISK_LEVELS.reduce((sum, level) => sum + counts[level], 0);
  return (
    <div>
      <div className={styles.distributionBar} aria-hidden>
        {RISK_LEVELS.filter((level) => counts[level] > 0).map((level) => (
          <div
            key={level}
            className={riskDotClass(level)}
            style={{ width: `${(counts[level] / total) * 100}%` }}
          />
        ))}
      </div>
      <dl className={styles.distributionLegend} data-compact={compact || undefined}>
        {RISK_LEVELS.map((level) => (
          <div key={level} className={styles.distributionLevel}>
            <dt>
              <span
                className={cx(styles.distributionMarker, riskDotClass(level))}
                data-critical={level === 'critical' || undefined}
                aria-hidden
              />
              {LEVEL_LABEL[level]}
            </dt>
            <dd>
              {formatInt(counts[level])}
              {total > 0 && <span>{formatPct(counts[level] / total)}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className={styles.visuallyHidden}>
        Total: {formatInt(total)} {unit}
      </p>
    </div>
  );
}
