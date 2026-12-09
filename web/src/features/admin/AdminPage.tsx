import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt, formatPct } from '@/config/format';
import { api, unwrap, uploadIngestion } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Ingestion, QualityReport } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { Dialog } from '@/ui/Dialog';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { Stat } from '@/ui/Stat';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';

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

function UploadForm() {
  const qc = useQueryClient();
  const upload = useMutation({
    mutationFn: uploadIngestion,
    onSuccess: () =>
      void qc
        .invalidateQueries({ queryKey: ['ingestions'] })
        .then(() => qc.invalidateQueries({ queryKey: ['admin'] })),
  });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const properties = f.get('properties');
    const households = f.get('households');
    const zones = f.get('zones');
    if (properties instanceof File && households instanceof File && zones instanceof File)
      upload.mutate({ properties, households, zones });
  };
  const files = [
    ['properties', 'Inmuebles', '.csv', 'inmuebles.csv'],
    ['households', 'Hogares', '.csv', 'hogares.csv'],
    ['zones', 'Zonas de amenaza', '.geojson,.json', 'zonas_amenaza.geojson'],
  ] as const;
  return (
    <form onSubmit={onSubmit} className="space-y-3" aria-label="Cargar nueva edición">
      {files.map(([name, title, accept, hint]) => (
        <label key={name} className="block text-xs">
          <span className="mb-1 flex justify-between text-ink-300">
            {title} <span className="font-mono text-ink-400">{hint}</span>
          </span>
          <input
            name={name}
            type="file"
            accept={accept}
            required
            className="field file:mr-3 file:rounded file:border-0 file:bg-ink-700 file:px-2 file:py-1 file:text-xs file:text-ink-100"
          />
        </label>
      ))}
      <Button type="submit" variant="primary" className="w-full" loading={upload.isPending}>
        Cargar y validar
      </Button>
      {upload.isPending && (
        <p className="text-xs text-ink-400">El pipeline de calidad está limpiando los datos…</p>
      )}
      {upload.error && (
        <p role="alert" className="text-xs text-rose-300">
          {upload.error.message}
        </p>
      )}
      {upload.data && (
        <p className="text-xs text-emerald-200">
          Edición cargada ({STATUS[upload.data.status].label}).{' '}
          {formatInt(upload.data.report?.summary?.propertiesValid)} inmuebles válidos de{' '}
          {formatInt(upload.data.report?.summary?.propertiesReceived)}.
        </p>
      )}
    </form>
  );
}

function IngestionActions({ ingestion, hasPublished }: { ingestion: Ingestion; hasPublished: boolean }) {
  const qc = useQueryClient();
  const [dialog, setDialog] = useState<'publish' | 'reject' | null>(null);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['ingestions'] }),
      qc.invalidateQueries({ queryKey: ['admin'] }),
      qc.invalidateQueries({ queryKey: ['config'] }),
    ]).then(() =>
      qc.removeQueries({
        predicate: (q) => !['ingestions', 'admin', 'config', 'session'].includes(String(q.queryKey[0])),
      }),
    );
  const id = ingestion.id;
  const publish = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/ingestions/{ingestionId}/publish', {
          params: { path: { ingestionId: id } },
          body: { confirm: true, ...(text ? { justification: text } : {}) },
        }),
      ),
    onSuccess: async () => {
      setDialog(null);
      await refresh();
    },
  });
  const reject = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/ingestions/{ingestionId}/reject', {
          params: { path: { ingestionId: id } },
          body: { reason: text },
        }),
      ),
    onSuccess: async () => {
      setDialog(null);
      await refresh();
    },
  });
  const restore = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST('/ingestions/{ingestionId}/restore', { params: { path: { ingestionId: id } } })),
    onSuccess: refresh,
  });
  const open = (d: 'publish' | 'reject') => {
    setText('');
    setConfirm(false);
    setDialog(d);
  };
  const err = publish.error ?? reject.error ?? restore.error;
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {ingestion.status === 'in_review' && (
        <>
          <Button size="sm" variant="primary" onClick={() => open('publish')}>
            Revisar y publicar
          </Button>
          <Button size="sm" variant="ghost" onClick={() => open('reject')}>
            Rechazar
          </Button>
        </>
      )}
      {ingestion.status === 'replaced' && (
        <Button size="sm" variant="ghost" loading={restore.isPending} onClick={() => restore.mutate()}>
          Restaurar
        </Button>
      )}
      {err && <span className="text-xs text-rose-300">{err.message}</span>}
      <Dialog
        open={dialog === 'publish'}
        onClose={() => setDialog(null)}
        title="Publicar edición"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={!confirm || (hasPublished && !text.trim())}
              loading={publish.isPending}
              onClick={() => publish.mutate()}
            >
              Publicar y calcular riesgo
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {hasPublished ? (
            <p className="font-medium text-amber-200">¿Desea reemplazar los datos existentes?</p>
          ) : (
            <p>Se publicará la edición y el motor OFICIAL-1 calculará el riesgo de todos los inmuebles.</p>
          )}
          <p className="text-xs text-ink-400">
            La edición anterior queda como «Reemplazada» y puede restaurarse (no hay borrado físico).
          </p>
          {hasPublished && (
            <label className="block text-xs">
              Justificación (obligatoria al reemplazar)
              <textarea
                className="field mt-1"
                rows={3}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
          )}
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              className="accent-accent-400"
              checked={confirm}
              onChange={(e) => setConfirm(e.target.checked)}
            />
            Revisé el reporte de calidad y confirmo la publicación.
          </label>
          {publish.error && <p className="text-xs text-rose-300">{publish.error.message}</p>}
        </div>
      </Dialog>
      <Dialog
        open={dialog === 'reject'}
        onClose={() => setDialog(null)}
        title="Rechazar edición"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={!text.trim()}
              loading={reject.isPending}
              onClick={() => reject.mutate()}
            >
              Rechazar
            </Button>
          </>
        }
      >
        <label className="block text-xs">
          Motivo
          <textarea
            className="field mt-1"
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      </Dialog>
    </div>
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
  const hasPublished = (ingestions.data ?? []).some((i) => i.status === 'published');
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administración"
        title="Calidad de datos y publicación"
        description="Cargue los archivos del reto, revise el reporte del Data Quality Pipeline y publique la edición para que el motor calcule el riesgo."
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
                  <Panel title="Cargar nueva edición">
                    <UploadForm />
                  </Panel>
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
                        <td className={table.td}>
                          <IngestionActions ingestion={i} hasPublished={hasPublished} />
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
