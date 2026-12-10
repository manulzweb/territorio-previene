import type { CSSProperties } from 'react';
import type { Provenance } from '@/lib/api/types';
import { PROVENANCE_LABEL } from '@/lib/labels';
import { provenanceColors } from '@/theme/tokens';
import { cx } from './cx';
import styles from './shared.module.css';

export function ProvenanceTag({
  provenance,
  methodId,
  className,
}: {
  provenance: Provenance;
  methodId?: string;
  className?: string;
}) {
  return (
    <span
      className={cx(styles.provenance, className)}
      style={{ '--provenance-color': provenanceColors[provenance] } as CSSProperties}
    >
      {PROVENANCE_LABEL[provenance]}
      {methodId && <span className={styles.method}>· {methodId}</span>}
    </span>
  );
}
