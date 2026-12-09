import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt, formatPct } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { Ingestion, QualityReport } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/labels';
import { cx } from '@/ui/cx';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { Stat } from '@/ui/Stat';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';

/** Upload, validation, publish and rollback flow (owned by the admin ingestions feature). */
const INGESTIONS_PATH = '/admin/ingestions';

const STATUS: Record<Ingestion['status'], { label: string; tone: string }> = {
  draft: { label: 'Borrador', tone: 'border-ink-500 text-ink-200' },
  in_review: { label: 'En revisión', tone: 'border-amber-400/50 text-amber-200' },
  published: { label: 'Publicada', tone: 'border-emerald-400/50 text-emerald-200' },
  replaced: { label: 'Reemplazada', tone: 'border-ink-500 text-ink-400' },
  rejected: { label: 'Rechazada', tone: 'border-rose-400/50 text-rose-200' },
  failed: { label: 'Fallida', tone: 'border-rose-400/50 text-rose-200' },
};

function StatusTag({ status }: { status: Ingestion['status'] }) {
  return (
    <span className={cx('inline-flex rounded border px-1.5 py-0.5 text-[11px]', STATUS[status].tone)}>
      {STATUS[status].label}
    </span>
  );
}

type Step = NonNullable<QualityReport['steps']>[number];

/** Data Quality Pipeline funnel: each step with its rule, affected rows and rows remaining. */
function QualityFunnel({ report }: { report: QualityReport }) {
  const steps = report.steps ?? [];
  const first = steps[0]?.rowsAfter ?? 1;
  return (
    <ol className="space-y-2" aria-label="Pasos del pipeline de calidad">
      {steps.map((s: Step) => (
        <li
          key={s.step}
          className="grid grid-cols-[1.5rem_1fr_auto] items-start gap-3 rounded-lg border border-ink-700/60 bg-ink-850/50 p-3"
        >
          <span className="num grid size-6 place-items-center rounded-md border border-ink-600 font-mono text-[11px] text-ink-300">
            {s.step}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink-100">{s.name}</p>
            <p className="text-xs text-ink-400">{s.rule}</p>
            {s.ids && s.ids.length > 0 && (
              <p className="mt-1 truncate font-mono text-[11px] text-ink-300">{s.ids.join(', ')}</p>
            )}
            <div className="mt-2 h-1 rounded-full bg-ink-800">
              <div
                className="h-full rounded-full bg-accent-500/70"
                style={{ width: `${((s.rowsAfter ?? 0) / first) * 100}%` }}
              />
            </div>
          </div>
          <div className="text-right text-xs">
            <p className="num font-mono text-ink-100">{formatInt(s.affected)}</p>
            <p className="text-ink-400">afectados</p>
            <p className="num mt-1 font-mono text-ink-300">{formatInt(s.rowsAfter)} filas</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function IngestionErrors({ ingestionId }: { ingestionId: string }) {
  const q = useQuery(queries.ingestionErrors(ingestionId));
  return (
    <QueryBoundary query={q}>
      {(d) =>
        d.records.length ? (
          <ul className="max-h-60 space-y-1 overflow-y-auto text-xs">
            {d.records.map((r) => (
              <li key={`${r.table}-${r.id}`} className="flex gap-2">
                <span className="font-mono text-ink-300">{r.id}</span>
                <span className="text-ink-400">{r.problem}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Sin registros con problemas" />
        )
      }
    </QueryBoundary>
  );
}

export default function AdminPage() {
  const kpis = useQuery(queries.adminKpis());
  const ingestions = useQuery(queries.ingestions());
  const [errorsFor, setErrorsFor] = useState<string | null>(null);
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administración"
        title="Calidad de datos y publicación"
        description="Estado de la edición vigente y reporte del Data Quality Pipeline. La carga, validación y publicación de ediciones están en «Carga de datos»."
        actions={
          <a
            href={INGESTIONS_PATH}
            className="inline-flex h-10 items-center rounded-lg bg-accent-400 px-4 text-sm font-medium text-ink-950 hover:bg-accent-300"
          >
            Carga de datos →
          </a>
        }
      />
      <QueryBoundary query={kpis}>
        {(k) => {
          const platform = (
            k as typeof k & {
              platform?: {
                activeUsersByRole?: Record<string, number>;
                recentAudit?: { action: string; createdAt: string }[];
              };
            }
          ).platform;
          const s = k.quality?.summary;
          return (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat
                  label="Edición vigente"
                  value={k.edition?.status ? STATUS[k.edition.status].label : 'Ninguna'}
                  hint={
                    k.edition
                      ? `${k.edition.methodId ?? ''} · ${formatDateTime(k.edition.lastUploadAt)}`
                      : 'Cargue la primera edición'
                  }
                  tone="accent"
                />
                <Stat
                  label="Inmuebles válidos"
                  value={formatInt(s?.propertiesValid)}
                  hint={`de ${formatInt(s?.propertiesReceived)} recibidos`}
                />
                <Stat
                  label="Hogares · personas"
                  value={`${formatInt(s?.households)} · ${formatInt(s?.people)}`}
                  hint={`${formatInt(s?.zones)} zonas de amenaza`}
                />
                <Stat
                  label="Datos imputados"
                  value={k.imputedPct == null ? '—' : formatPct(k.imputedPct / 100)}
                  hint="Marcados, nunca en silencio"
                />
              </div>
              <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                <Panel
                  title="Reporte del pipeline de calidad"
                  eyebrow={
                    s
                      ? `${formatInt(s.duplicates)} duplicados · ${formatInt(s.coordinatesCorrected)} coordenadas · ${formatInt(s.neighborhoodsNormalized)} barrios · ${formatInt(s.blanksHandled)} vacíos`
                      : undefined
                  }
                >
                  {k.quality ? (
                    <QualityFunnel report={k.quality} />
                  ) : (
                    <EmptyState title="Sin reporte todavía" />
                  )}
                </Panel>
                <div className="space-y-5">
                  {k.propertiesByLevel && (
                    <Panel title="Riesgo calculado (edición vigente)">
                      <LevelDistribution counts={k.propertiesByLevel} compact />
                    </Panel>
                  )}
                  {platform?.activeUsersByRole && (
                    <Panel title="Usuarios activos por rol">
                      <ul className="space-y-1 text-sm">
                        {Object.entries(platform.activeUsersByRole).map(([role, n]) => (
                          <li key={role} className="flex justify-between">
                            <span className="text-ink-300">
                              {ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role}
                            </span>
                            <span className="num font-mono">{n}</span>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  )}
                </div>
              </div>
            </>
          );
        }}
      </QueryBoundary>
      <Panel title="Ediciones de datos" bodyClassName="p-0">
        <QueryBoundary query={ingestions}>
          {(list) =>
            list.length ? (
              <div className="overflow-x-auto">
                <table className={table.root}>
                  <thead>
                    <tr>
                      <th className={table.th}>Cargada</th>
                      <th className={table.th}>Estado</th>
                      <th className={`${table.th} text-right`}>Inmuebles válidos</th>
                      <th className={table.th}>Publicada</th>
                      <th className={`${table.th} text-right`}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((i) => (
                      <tr key={i.id} className={table.tr}>
                        <td className={`${table.td} text-xs`}>
                          {formatDateTime(i.createdAt)}
                          <span className="block font-mono text-[10px] text-ink-400">{i.id.slice(0, 8)}</span>
                        </td>
                        <td className={table.td}>
                          <StatusTag status={i.status} />
                          {i.rejectionReason && (
                            <span className="block text-[11px] text-ink-400">{i.rejectionReason}</span>
                          )}
                        </td>
                        <td className={`${table.td} num text-right`}>
                          <button
                            type="button"
                            className="hover:text-accent-300"
                            onClick={() => setErrorsFor(errorsFor === i.id ? null : i.id)}
                            aria-label={`Ver registros con problemas de la edición ${i.id.slice(0, 8)}`}
                          >
                            {formatInt(i.report?.summary?.propertiesValid)}
                          </button>
                        </td>
                        <td className={`${table.td} text-xs`}>{formatDateTime(i.publishedAt)}</td>
                        <td className={`${table.td} text-right`}>
                          {i.status === 'in_review' && (
                            <a
                              href={`${INGESTIONS_PATH}?id=${i.id}`}
                              className="text-xs text-accent-300 hover:underline"
                            >
                              Revisar y publicar →
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No hay ediciones cargadas" />
            )
          }
        </QueryBoundary>
        {errorsFor && (
          <div className="border-t border-ink-700 p-4">
            <p className="eyebrow mb-2">Registros con problemas · {errorsFor.slice(0, 8)}</p>
            <IngestionErrors ingestionId={errorsFor} />
          </div>
        )}
      </Panel>
    </PageContainer>
  );
}
