import type { CSSProperties } from 'react';
import type { Provenance } from '@/lib/api/types';
import { PROVENANCE_LABEL } from '@/lib/labels';
import { provenanceColors } from '@/theme/tokens';
import { cx } from './cx';
import styles from './shared.module.css';

/** Plain-language overrides: staff and citizens don't need to know which engine produced a number. */
const PLAIN_LABEL: Partial<Record<Provenance, string>> = {
  synthetic_challenge: 'Datos de prueba',
  projected_scenario: 'Proyección',
};

/**
 * Marks where a figure comes from when it matters to the reader (projections, test data, simulated sends).
 * Regular calculated results need no tag, and the method id is never shown: it is technical detail.
 */
export function ProvenanceTag({
  provenance,
  className,
}: {
  provenance: Provenance;
  /** Kept for callers; no longer rendered. */
  methodId?: string;
  className?: string;
}) {
  if (provenance === 'calculated') return null;
  return (
    <span
      className={cx(styles.provenance, className)}
      style={{ '--provenance-color': provenanceColors[provenance] } as CSSProperties}
    >
      {PLAIN_LABEL[provenance] ?? PROVENANCE_LABEL[provenance]}
    </span>
  );
}
