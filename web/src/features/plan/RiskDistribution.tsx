import { lazy, Suspense } from 'react';
import { RiskGlyph } from '@/brand/RiskGlyph';
import { formatInt, formatPct } from '@/config/format';
import { RISK_LEVELS, type LevelCounts } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { RISK_HEX } from '@/lib/tokens';
import styles from './Planning.module.css';

const DistributionChart = lazy(() => import('./DistributionChart'));

export function RiskDistribution({
  counts,
  projected,
  unit,
}: {
  counts: LevelCounts;
  projected?: LevelCounts;
  unit: string;
}) {
  const total = RISK_LEVELS.reduce((sum, level) => sum + counts[level], 0);
  const rows = RISK_LEVELS.map((level) => ({
    level,
    label: LEVEL_LABEL[level],
    color: RISK_HEX[level],
    actual: counts[level],
    projected: projected?.[level],
  }));

  return (
    <>
      <Suspense>
        <DistributionChart rows={rows} />
      </Suspense>
      <table
        className={`${styles.table} ${styles.distributionTable}`}
        aria-label={`${unit} por nivel de riesgo`}
      >
        <thead>
          <tr>
            <th scope="col">Nivel</th>
            <th scope="col" className={styles.right}>
              {projected ? 'Antes' : unit}
            </th>
            <th scope="col" className={styles.right}>
              {projected ? 'Proyección' : 'Proporción'}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td className={styles.rowHeading}>
                <RiskGlyph level={row.level} size={11} />
                {row.label}
              </td>
              <td className={styles.right}>{formatInt(row.actual)}</td>
              <td className={styles.right}>
                {projected ? formatInt(row.projected) : formatPct(total ? row.actual / total : 0)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
