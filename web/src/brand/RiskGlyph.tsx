import type { RiskLevel } from '@/lib/api/types';

const FILL: Record<RiskLevel, string> = {
  low: 'var(--civic-risk-low)',
  medium: 'var(--civic-risk-medium)',
  high: 'var(--civic-risk-high)',
  critical: 'var(--civic-risk-critical)',
};

/**
 * Shape per risk level so colour is never the only signal:
 * circle (low), rounded square (medium), triangle (high), diamond (critical).
 */
export function RiskGlyph({ level, size = 10 }: { level: RiskLevel; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 10 10"
      aria-hidden
      focusable="false"
      style={{ flex: 'none' }}
    >
      {level === 'low' && <circle cx="5" cy="5" r="4.2" fill={FILL.low} />}
      {level === 'medium' && <rect x="1" y="1" width="8" height="8" rx="2" fill={FILL.medium} />}
      {level === 'high' && (
        <path d="M5 .8 9.4 9H.6z" fill={FILL.high} strokeLinejoin="round" stroke={FILL.high} />
      )}
      {level === 'critical' && <path d="M5 0 10 5 5 10 0 5z" fill={FILL.critical} />}
    </svg>
  );
}
