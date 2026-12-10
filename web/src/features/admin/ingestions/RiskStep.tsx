import styles from '../Operations.module.css';
import { useQuery } from '@tanstack/react-query';
import { Alert } from 'antd';
import { formatInt, formatScore } from '@/config/format';
import { RISK_LEVELS } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { ingestionQueries, type IngestionRiskPreview } from './api';

function Delta({ value }: { value: number }) {
  if (value === 0) return <span className={styles.muted}>=</span>;
  return (
    <span className={cx(styles.numeric, value > 0 ? styles.warning : styles.positive)}>
      {value > 0 ? '+' : '−'}
      {formatInt(Math.abs(value))}
    </span>
  );
}

export function RiskPreviewView({ preview }: { preview: IngestionRiskPreview }) {
  const pub = preview.published;
  return (
    <div className={styles.stack}>
      <div className={styles.split}>
        <section aria-label="Riesgo con los datos nuevos" className={styles.stack}>
          <p className={styles.subheading}>
            Riesgo con los datos nuevos · {formatInt(preview.propertyCount)} viviendas
          </p>
          <LevelDistribution counts={preview.propertiesByLevel} />
        </section>
        <section aria-label="Cambio frente a los datos de hoy">
          <p className={styles.subheading}>Cambio frente a los datos que se usan hoy</p>
          {pub ? (
            <table className={table.root}>
              <thead>
                <tr>
                  <th className={table.th}>Nivel</th>
                  <th className={`${table.th} ${styles.count}`}>Hoy</th>
                  <th className={`${table.th} ${styles.count}`}>Con los nuevos</th>
                  <th className={`${table.th} ${styles.count}`}>Cambio</th>
                </tr>
              </thead>
              <tbody>
                {[...RISK_LEVELS].reverse().map((l) => (
                  <tr key={l} className={table.tr}>
                    <td className={table.td}>{LEVEL_LABEL[l]}</td>
                    <td className={`${table.td} ${styles.numeric} ${styles.count}`}>
                      {formatInt(pub.propertiesByLevel[l])}
                    </td>
                    <td className={`${table.td} ${styles.numeric} ${styles.count}`}>
                      {formatInt(preview.propertiesByLevel[l])}
                    </td>
                    <td className={`${table.td} ${styles.count}`}>
                      <Delta value={preview.propertiesByLevel[l] - pub.propertiesByLevel[l]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className={styles.muted}>
              Todavía no hay datos publicados: estos serán los primeros que vea el equipo.
            </p>
          )}
        </section>
      </div>
      <details className={styles.details} aria-label="Viviendas con más riesgo">
        <summary>Las {preview.topProperties.length} viviendas con más riesgo</summary>
        <div className={styles.overflow}>
          <table className={table.root}>
            <thead>
              <tr>
                <th className={table.th}>#</th>
                <th className={table.th}>Código</th>
                <th className={table.th}>Zona</th>
                <th className={table.th}>Barrio</th>
                <th className={`${table.th} ${styles.count}`}>Puntaje</th>
                <th className={table.th}>Nivel</th>
              </tr>
            </thead>
            <tbody>
              {preview.topProperties.map((p) => (
                <tr key={p.propertyId} className={table.tr}>
                  <td className={`${table.td} ${styles.numeric} ${styles.muted}`}>{p.rank}</td>
                  <td className={`${table.td} ${styles.numeric} ${styles.muted}`}>{p.propertyId}</td>
                  <td className={`${table.td} ${styles.muted}`}>{p.zoneId ?? '—'}</td>
                  <td className={`${table.td} ${styles.muted}`}>{p.neighborhood ?? '—'}</td>
                  <td className={`${table.td} ${styles.numeric} ${styles.count}`}>{formatScore(p.score)}</td>
                  <td className={table.td}>
                    <RiskBadge level={p.level} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p className={styles.muted}>
        Solo usted ve esta vista previa. El resto del equipo sigue viendo los datos de hoy hasta que publique.
      </p>
    </div>
  );
}

/** Risk preview computed on the edition in review (sample: 408/315/121/66), before publishing. */
export function RiskStep({ ingestionId }: { ingestionId: string }) {
  const q = useQuery(ingestionQueries.riskPreview(ingestionId));
  if (q.error)
    return (
      <Alert
        type="error"
        showIcon
        title="No pudimos calcular el riesgo con estos datos"
        description={q.error.message}
        action={
          <Button size="sm" onClick={() => void q.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  return (
    <QueryBoundary
      query={q}
      loading={
        <p role="status" className={styles.muted}>
          Calculando el riesgo…
        </p>
      }
    >
      {(preview) => <RiskPreviewView preview={preview} />}
    </QueryBoundary>
  );
}
