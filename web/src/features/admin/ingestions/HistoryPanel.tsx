import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { formatDateTime, formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { Dialog } from '@/ui/Dialog';
import { Panel } from '@/ui/Panel';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { discardIngestion } from './api';
import { refreshAfterEditionChange, STATUS } from './model';

export function StatusTag({ status }: { status: Ingestion['status'] }) {
  return (
    <span className={cx('inline-flex rounded border px-1.5 py-0.5 text-[11px]', STATUS[status].tone)}>
      {STATUS[status].label}
    </span>
  );
}

type Action = { kind: 'restore' | 'discard'; ingestion: Ingestion };

/** Edition history: resume a review, roll back to a replaced edition, or discard (soft delete) an edition. */
export function HistoryPanel({ onOpen, activeId }: { onOpen: (id: string) => void; activeId?: string }) {
  const qc = useQueryClient();
  const list = useQuery(queries.ingestions());
  const [action, setAction] = useState<Action | null>(null);
  const run = useMutation({
    mutationFn: async (a: Action) => {
      if (a.kind === 'restore')
        unwrap(
          await api.POST('/ingestions/{ingestionId}/restore', {
            params: { path: { ingestionId: a.ingestion.id } },
          }),
        );
      else await discardIngestion(a.ingestion.id);
    },
    onSuccess: async () => {
      setAction(null);
      await refreshAfterEditionChange(qc);
    },
  });
  const close = () => {
    run.reset();
    setAction(null);
  };
  return (
    <Panel title="Historial de ediciones" eyebrow="Revertir sin borrar datos" bodyClassName="p-0">
      <QueryBoundary query={list}>
        {(items) =>
          items.length ? (
            <div className="overflow-x-auto">
              <table className={table.root}>
                <thead>
                  <tr>
                    <th className={table.th}>Cargada</th>
                    <th className={table.th}>Estado</th>
                    <th className={`${table.th} text-right`}>Válidos</th>
                    <th className={table.th}>Riesgo (críticos · altos)</th>
                    <th className={table.th}>Publicada</th>
                    <th className={`${table.th} text-right`}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => {
                    const r = i.riskSummary?.propertiesByLevel;
                    return (
                      <tr key={i.id} className={cx(table.tr, i.id === activeId && 'bg-accent-400/5')}>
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
                        <td className={`${table.td} num text-right font-mono`}>
                          {formatInt(i.report?.summary?.propertiesValid)}
                        </td>
                        <td className={`${table.td} text-xs`}>
                          {r ? (
                            <span className="num font-mono">
                              <span className="text-rose-200">{formatInt(r.critical)}</span> ·{' '}
                              <span className="text-orange-200">{formatInt(r.high)}</span>
                            </span>
                          ) : (
                            <span className="text-ink-400">Sin calcular</span>
                          )}
                        </td>
                        <td className={`${table.td} text-xs`}>{formatDateTime(i.publishedAt)}</td>
                        <td className={table.td}>
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {i.status === 'in_review' && i.id !== activeId && (
                              <Button size="sm" variant="secondary" onClick={() => onOpen(i.id)}>
                                Continuar revisión
                              </Button>
                            )}
                            {i.status === 'replaced' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setAction({ kind: 'restore', ingestion: i })}
                              >
                                Restaurar
                              </Button>
                            )}
                            {i.status !== 'published' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setAction({ kind: 'discard', ingestion: i })}
                              >
                                Descartar
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="No hay ediciones cargadas">
              Cargue los tres archivos del reto para empezar.
            </EmptyState>
          )
        }
      </QueryBoundary>
      <Dialog
        open={action !== null}
        onClose={close}
        title={action?.kind === 'restore' ? 'Restaurar edición' : 'Descartar edición'}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button
              variant={action?.kind === 'restore' ? 'primary' : 'danger'}
              loading={run.isPending}
              onClick={() => action && run.mutate(action)}
            >
              {action?.kind === 'restore' ? 'Sí, restaurar' : 'Sí, descartar'}
            </Button>
          </>
        }
      >
        {action?.kind === 'restore' ? (
          <div className="space-y-2">
            <p className="font-medium text-amber-200">¿Desea reemplazar los datos existentes?</p>
            <p className="text-xs text-ink-300">
              La edición del {formatDateTime(action.ingestion.createdAt)} volverá a ser la publicada y el
              motor recalculará su riesgo. La edición publicada hoy quedará como «Reemplazada».
            </p>
          </div>
        ) : action ? (
          <div className="space-y-2">
            <p>
              La edición del {formatDateTime(action.ingestion.createdAt)} (
              {STATUS[action.ingestion.status].label}) saldrá del historial.
            </p>
            <p className="text-xs text-ink-300">
              Es un borrado lógico: los datos se conservan en la base con fecha de descarte y la acción queda
              en la auditoría.
            </p>
          </div>
        ) : null}
        {run.error && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {run.error.message}
          </p>
        )}
      </Dialog>
    </Panel>
  );
}
