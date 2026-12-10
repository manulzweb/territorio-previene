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
        <section aria-label="Distribución por nivel de la nueva edición" className={styles.stack}>
          <p className={styles.subheading}>
            Nueva edición · {preview.methodId} · {formatInt(preview.propertyCount)} inmuebles
          </p>
          <LevelDistribution counts={preview.propertiesByLevel} />
        </section>
        <section aria-label="Comparación con la edición publicada">
          <p className={styles.subheading}>Comparación con la edición publicada</p>
          {pub ? (
            <table className={table.root}>
              <thead>
                <tr>
                  <th className={table.th}>Nivel</th>
                  <th className={`${table.th} ${styles.count}`}>Publicada</th>
                  <th className={`${table.th} ${styles.count}`}>Nueva</th>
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
              Aún no hay una edición publicada: esta será la primera que vean los demás roles.
            </p>
          )}
        </section>
      </div>
      <section aria-label="Inmuebles de mayor riesgo">
        <p className={styles.subheading}>Los {preview.topProperties.length} inmuebles de mayor riesgo</p>
        <div className={styles.overflow}>
          <table className={table.root}>
            <thead>
              <tr>
                <th className={table.th}>#</th>
                <th className={table.th}>Inmueble</th>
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
      </section>
      <p className={styles.muted}>
        Vista previa solo para el administrador: planificación, campo, familias y la consulta pública siguen
        viendo la edición publicada hasta que confirme la publicación.
      </p>
    </div>
  );
}

/** Step 3: OFICIAL-1 computed on the edition in review (sample: 408/315/121/66), before publishing. */
export function RiskStep({ ingestionId }: { ingestionId: string }) {
  const q = useQuery(ingestionQueries.riskPreview(ingestionId));
  if (q.error)
    return (
      <Alert
        type="error"
        showIcon
        title="No se pudo calcular el riesgo de esta edición"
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
          Calculando el riesgo con OFICIAL-1…
        </p>
      }
    >
      {(preview) => <RiskPreviewView preview={preview} />}
    </QueryBoundary>
  );
}
