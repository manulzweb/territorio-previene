import { useId, type CSSProperties } from 'react';
import type { RiskLevel } from '@/lib/api/types';

/**
 * Brand illustrations share one visual language with the logo: a roof line (the household), an arroyo wave
 * (the water we anticipate) and a guayacan-gold sun. All colours come from CSS tokens.
 */

type ArtKind = 'empty' | 'error' | 'loading';

const wave = (y: number, amp: number, w = 240) =>
  `M0 ${y}c${w / 8} ${-amp} ${w / 4} ${-amp} ${w / 2.667} 0s${w / 4} ${amp} ${w / 2.667} 0 ${w / 4} ${-amp} ${w / 2.667} 0V120H0z`;

/** Used by EmptyState / ErrorState. A dry creek bed with a lone roof: nothing published yet. */
export function StateArt({
  kind = "empty",
  className,
  style,
}: {
  kind?: ArtKind;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 240 120"
      className={className}
      style={style}
      aria-hidden
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="176" cy="30" r="12" fill="var(--civic-gold)" opacity={kind === 'error' ? 0.45 : 1} />
      <path d={wave(86, 8)} fill="color-mix(in srgb, var(--civic-arroyo) 14%, var(--civic-surface))" />
      <path d={wave(98, 6)} fill="color-mix(in srgb, var(--civic-arroyo) 26%, var(--civic-surface))" />
      <path
        d="M66 78V54l26-22 26 22v24"
        stroke="var(--civic-ink)"
        strokeWidth="4"
        fill="var(--civic-surface)"
      />
      <path d="M86 78V62h12v16" stroke="var(--civic-ink)" strokeWidth="3" />
      {kind === 'error' && (
        <path d="M150 62l16 16m0-16-16 16" stroke="var(--civic-risk-critical)" strokeWidth="4" />
      )}
      {kind === 'loading' && <circle cx="158" cy="70" r="5" fill="var(--civic-arroyo-glow)" />}
      <path d="M20 100h200" stroke="var(--civic-ink)" strokeWidth="2.5" opacity=".85" />
    </svg>
  );
}

/** Water height rises with the risk level; shape language matches RiskGlyph. */
const WATER: Record<RiskLevel, number> = { low: 0.16, medium: 0.3, high: 0.46, critical: 0.62 };
const HOUSES = [40, 120, 214, 318, 420, 520, 610, 684];

/**
 * Hero strip for the family card and public header: a neighbourhood of roofs on an arroyo whose water level
 * mirrors the risk level. Decorative; the level is always stated in text next to it.
 */
export function RiskLandscape({ level, className }: { level: RiskLevel; className?: string }) {
  const id = useId().replace(/:/g, '');
  const top = 140 - 78 * (WATER[level] ?? WATER.low);
  const crest = (dy: number) =>
    `M0 ${top + dy}c30-9 60-9 90 0s60 9 90 0 60-9 90 0 60 9 90 0 60-9 90 0 60 9 90 0 60-9 90 0 60 9 90 0V140H0z`;
  return (
    <svg
      viewBox="0 0 720 140"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--civic-ink)" />
          <stop offset="1" stopColor="var(--civic-ink-raised)" />
        </linearGradient>
        <linearGradient id={`${id}-water`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--civic-arroyo-glow)" stopOpacity=".95" />
          <stop offset="1" stopColor="var(--civic-arroyo)" stopOpacity=".92" />
        </linearGradient>
      </defs>
      <rect width="720" height="140" fill={`url(#${id}-sky)`} />
      <circle cx="610" cy="34" r="14" fill="var(--civic-gold)" />
      <path
        d="M0 92 70 62l60 26 70-36 80 40 70-30 90 34 80-28 90 30 80-22V140H0z"
        fill="var(--civic-ink-line)"
        opacity=".65"
      />
      {HOUSES.map((x, i) => {
        const h = 20 + (i % 3) * 7;
        return (
          <g key={x} fill="var(--civic-paper)" opacity={i % 2 ? 0.8 : 1}>
            <path d={`M${x - 16} ${140 - h}l16-15 16 15v${h}h-32z`} />
            <rect x={x - 3} y={140 - 13} width="6" height="13" fill="var(--civic-ink)" opacity=".5" />
          </g>
        );
      })}
      <path d={crest(0)} fill={`url(#${id}-water)`} />
      <path
        d={crest(10).replace(/V140H0z$/, '')}
        fill="none"
        stroke="var(--civic-paper)"
        strokeOpacity=".4"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
