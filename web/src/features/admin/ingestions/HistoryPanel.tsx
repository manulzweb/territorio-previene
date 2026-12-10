import styles from '../Operations.module.css';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Tag } from 'antd';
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
  const { label, color } = STATUS[status];
  return <Tag color={color}>{label}</Tag>;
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
            <div className={styles.overflow}>
              <table className={table.root}>
                <thead>
                  <tr>
                    <th className={table.th}>Cargada</th>
                    <th className={table.th}>Estado</th>
                    <th className={`${table.th} ${styles.count}`}>Válidos</th>
                    <th className={table.th}>Riesgo (críticos · altos)</th>
                    <th className={table.th}>Publicada</th>
                    <th className={`${table.th} ${styles.count}`}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => {
                    const r = i.riskSummary?.propertiesByLevel;
                    return (
                      <tr key={i.id} className={cx(table.tr, i.id === activeId && styles.activeRow)}>
                        <td className={`${table.td} ${styles.muted}`}>
                          {formatDateTime(i.createdAt)}
                          <span className={`${styles.code} ${styles.block}`}>{i.id.slice(0, 8)}</span>
                        </td>
                        <td className={table.td}>
                          <StatusTag status={i.status} />
                          {i.rejectionReason && (
                            <span className={`${styles.muted} ${styles.block}`}>{i.rejectionReason}</span>
                          )}
                        </td>
                        <td className={`${table.td} ${styles.numeric} ${styles.count}`}>
                          {formatInt(i.report?.summary?.propertiesValid)}
                        </td>
                        <td className={`${table.td} ${styles.muted}`}>
                          {r ? (
                            <span className={styles.numeric}>
                              <span className={styles.critical}>{formatInt(r.critical)}</span> ·{' '}
                              <span className={styles.high}>{formatInt(r.high)}</span>
                            </span>
                          ) : (
                            <span className={styles.muted}>Sin calcular</span>
                          )}
                        </td>
                        <td className={`${table.td} ${styles.muted}`}>{formatDateTime(i.publishedAt)}</td>
                        <td className={table.td}>
                          <div className={styles.controlRow}>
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
          <div className={styles.stack}>
            <p className={styles.warning}>¿Desea reemplazar los datos existentes?</p>
            <p className={styles.muted}>
              La edición del {formatDateTime(action.ingestion.createdAt)} volverá a ser la publicada y el
              motor recalculará su riesgo. La edición publicada hoy quedará como «Reemplazada».
            </p>
          </div>
        ) : action ? (
          <div className={styles.stack}>
            <p>
              La edición del {formatDateTime(action.ingestion.createdAt)} (
              {STATUS[action.ingestion.status].label}) saldrá del historial.
            </p>
            <p className={styles.muted}>
              Es un borrado lógico: los datos se conservan en la base con fecha de descarte y la acción queda
              en la auditoría.
            </p>
          </div>
        ) : null}
        {run.error && (
          <p role="alert" className={styles.error}>
            {run.error.message}
          </p>
        )}
      </Dialog>
    </Panel>
  );
}
