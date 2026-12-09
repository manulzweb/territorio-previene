import type { RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { cx } from './cx';

const STYLE: Record<RiskLevel, string> = {
  low: 'border-risk-low/40 bg-risk-low/10 text-emerald-200',
  medium: 'border-risk-medium/40 bg-risk-medium/10 text-yellow-100',
  high: 'border-risk-high/40 bg-risk-high/10 text-orange-200',
  critical: 'border-risk-critical/50 bg-risk-critical/15 text-rose-200',
};
const DOT: Record<RiskLevel, string> = {
  low: 'bg-risk-low',
  medium: 'bg-risk-medium',
  high: 'bg-risk-high',
  critical: 'bg-risk-critical',
};

/** Level shown with colour, a shape cue and text: colour is never the only signal. */
export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        STYLE[level],
        className,
      )}
    >
      <span
        className={cx('size-1.5', DOT[level], level === 'critical' ? 'rotate-45' : 'rounded-full')}
        aria-hidden
      />
      {LEVEL_LABEL[level]}
    </span>
  );
}

export const riskDotClass = (level: RiskLevel) => DOT[level];
