import { useQuery } from '@tanstack/react-query';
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
  if (value === 0) return <span className="text-ink-400">=</span>;
  return (
    <span className={cx('num font-mono', value > 0 ? 'text-amber-200' : 'text-emerald-200')}>
      {value > 0 ? '+' : '−'}
      {formatInt(Math.abs(value))}
    </span>
  );
}

export function RiskPreviewView({ preview }: { preview: IngestionRiskPreview }) {
  const pub = preview.published;
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label="Distribución por nivel de la nueva edición" className="space-y-3">
          <p className="eyebrow">
            Nueva edición · {preview.methodId} · {formatInt(preview.propertyCount)} inmuebles
          </p>
          <LevelDistribution counts={preview.propertiesByLevel} />
        </section>
        <section aria-label="Comparación con la edición publicada">
          <p className="eyebrow mb-2">Comparación con la edición publicada</p>
          {pub ? (
            <table className={table.root}>
              <thead>
                <tr>
                  <th className={table.th}>Nivel</th>
                  <th className={`${table.th} text-right`}>Publicada</th>
                  <th className={`${table.th} text-right`}>Nueva</th>
                  <th className={`${table.th} text-right`}>Cambio</th>
                </tr>
              </thead>
              <tbody>
                {[...RISK_LEVELS].reverse().map((l) => (
                  <tr key={l} className={table.tr}>
                    <td className={table.td}>{LEVEL_LABEL[l]}</td>
                    <td className={`${table.td} num text-right font-mono`}>
                      {formatInt(pub.propertiesByLevel[l])}
                    </td>
                    <td className={`${table.td} num text-right font-mono`}>
                      {formatInt(preview.propertiesByLevel[l])}
                    </td>
                    <td className={`${table.td} text-right`}>
                      <Delta value={preview.propertiesByLevel[l] - pub.propertiesByLevel[l]} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-ink-300">
              Aún no hay una edición publicada: esta será la primera que vean los demás roles.
            </p>
          )}
        </section>
      </div>
      <section aria-label="Inmuebles de mayor riesgo">
        <p className="eyebrow mb-2">Los {preview.topProperties.length} inmuebles de mayor riesgo</p>
        <div className="overflow-x-auto">
          <table className={table.root}>
            <thead>
              <tr>
                <th className={table.th}>#</th>
                <th className={table.th}>Inmueble</th>
                <th className={table.th}>Zona</th>
                <th className={table.th}>Barrio</th>
                <th className={`${table.th} text-right`}>Puntaje</th>
                <th className={table.th}>Nivel</th>
              </tr>
            </thead>
            <tbody>
              {preview.topProperties.map((p) => (
                <tr key={p.propertyId} className={table.tr}>
                  <td className={`${table.td} num font-mono text-xs`}>{p.rank}</td>
                  <td className={`${table.td} font-mono text-xs`}>{p.propertyId}</td>
                  <td className={`${table.td} text-xs`}>{p.zoneId ?? '—'}</td>
                  <td className={`${table.td} text-xs`}>{p.neighborhood ?? '—'}</td>
                  <td className={`${table.td} num text-right font-mono`}>{formatScore(p.score)}</td>
                  <td className={table.td}>
                    <RiskBadge level={p.level} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-ink-400">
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
      <div
        role="alert"
        className="space-y-2 rounded-lg border border-rose-400/40 bg-rose-500/10 p-4 text-sm text-rose-100"
      >
        <p className="font-medium">No se pudo calcular el riesgo de esta edición</p>
        <p className="text-xs">{q.error.message}</p>
        <Button size="sm" onClick={() => void q.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  return (
    <QueryBoundary
      query={q}
      loading={
        <p role="status" className="text-sm text-ink-300">
          Calculando el riesgo con OFICIAL-1…
        </p>
      }
    >
      {(preview) => <RiskPreviewView preview={preview} />}
    </QueryBoundary>
  );
}
