import { useId } from 'react';

/**
 * PrevIA mark: a roof (the household we protect) over an arroyo wave (the
 * water we anticipate), with a guayacan-gold sun. Colours come from CSS tokens
 * so the mark works on ink, sand and paper surfaces.
 */
export function LogoMark({ size = 36, title }: { size?: number; title?: string }) {
  const id = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <clipPath id={id}>
          <rect width="48" height="48" rx="13" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect width="48" height="48" fill="var(--civic-ink)" />
        <path d="M0 35c6-4 12-4 18 0s12 4 18 0 9-3 12-1.5V48H0z" fill="var(--civic-ink-raised)" />
      </g>
      <circle cx="35" cy="14" r="3.4" fill="var(--civic-gold)" />
      <path
        d="M9.5 25 24 11.5 38.5 25"
        fill="none"
        stroke="#fffdf8"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 34.5c3.8-4.2 7.5-4.2 11.3 0s7.5 4.2 11.3 0 5.4-3.2 7.4-1.4"
        fill="none"
        stroke="var(--civic-arroyo-glow)"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Mark + wordmark. `tone="light"` is for ink backgrounds. */
export function Logo({ tone = 'dark', size = 36 }: { tone?: 'dark' | 'light'; size?: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: size * 0.3,
        color: tone === 'light' ? 'var(--civic-paper)' : 'var(--civic-ink)',
      }}
    >
      <LogoMark size={size} />
      <span style={{ display: 'grid', lineHeight: 1 }}>
        <span
          style={{
            fontFamily: 'var(--civic-font-display)',
            fontWeight: 800,
            fontSize: size * 0.58,
            letterSpacing: '-0.03em',
          }}
        >
          Prev
          <span style={{ color: tone === 'light' ? 'var(--civic-arroyo-glow)' : 'var(--civic-arroyo)' }}>
            IA
          </span>
        </span>
      </span>
    </span>
  );
}
