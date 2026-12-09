import { formatInt, formatPct } from '@/config/format';
import { RISK_LEVELS, type LevelCounts } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { cx } from './cx';
import { riskDotClass } from './RiskBadge';

/** Stacked bar of the four levels plus an accessible legend with counts and shares. */
export function LevelDistribution({
  counts,
  unit = 'inmuebles',
  compact,
}: {
  counts: LevelCounts;
  unit?: string;
  compact?: boolean;
}) {
  const total = RISK_LEVELS.reduce((s, l) => s + counts[l], 0);
  return (
    <div>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-ink-800" aria-hidden>
        {RISK_LEVELS.map((l) =>
          counts[l] > 0 ? (
            <div key={l} className={riskDotClass(l)} style={{ width: `${(counts[l] / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <dl className={cx('mt-3 grid gap-2', compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4')}>
        {RISK_LEVELS.map((l) => (
          <div key={l} className="flex items-baseline gap-2">
            <span
              className={cx(
                'size-2 shrink-0 translate-y-[-1px]',
                riskDotClass(l),
                l === 'critical' ? 'rotate-45' : 'rounded-full',
              )}
              aria-hidden
            />
            <dt className="text-xs text-ink-300">{LEVEL_LABEL[l]}</dt>
            <dd className="num ml-auto text-sm font-medium text-ink-100">
              {formatInt(counts[l])}
              <span className="ml-1 text-xs font-normal text-ink-400">
                {total ? formatPct(counts[l] / total) : ''}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="sr-only">
        Total: {formatInt(total)} {unit}
      </p>
    </div>
  );
}
