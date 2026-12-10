import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Input } from 'antd';
import styles from '../Operations.module.css';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Ingestion } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { refreshAfterEditionChange } from './model';

export type PublishedIngestion = Ingestion & {
  risk?: {
    status: 'computed' | 'failed';
    message?: string;
    summary?: { propertyCount: number; propertiesByLevel: Record<string, number> };
  };
};

/**
 * Publish confirmation (D-031). Always asks for an explicit confirmation; when an edition is already published it
 * asks «¿Desea reemplazar los datos existentes?». In production, severe issues require a justification.
 */
export function PublishDialog({
  ingestion,
  open,
  onClose,
  onPublished,
}: {
  ingestion: Ingestion;
  open: boolean;
  onClose: () => void;
  onPublished: (result: PublishedIngestion) => void;
}) {
  const qc = useQueryClient();
  const config = useQuery(queries.config());
  const list = useQuery(queries.ingestions());
  const current = (list.data ?? []).find((i) => i.status === 'published');
  const production = (ingestion.mode ?? config.data?.appMode) === 'production';
  const severe = ingestion.severeIssues ?? [];
  const justificationRequired = production && severe.length > 0;
  const [justification, setJustification] = useState('');
  const publish = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/ingestions/{ingestionId}/publish', {
          params: { path: { ingestionId: ingestion.id } },
          body: { confirm: true, ...(justification.trim() ? { justification: justification.trim() } : {}) },
        }),
      ) as PublishedIngestion,
    onSuccess: async (res) => {
      await refreshAfterEditionChange(qc);
      onPublished(res);
    },
  });
  const close = () => {
    publish.reset();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={current ? 'Reemplazar los datos de hoy' : 'Publicar datos'}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={justificationRequired && !justification.trim()}
            loading={publish.isPending}
            onClick={() => publish.mutate()}
          >
            {current ? 'Sí, publicar' : 'Publicar'}
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {current ? (
          <Alert type="warning" showIcon title="¿Desea reemplazar los datos que se usan hoy?" />
        ) : (
          <strong>¿Desea publicar estos datos?</strong>
        )}
        <ul className={styles.notes}>
          <li>
            Todo el equipo verá {formatInt(ingestion.report?.summary?.propertiesValid)} viviendas con su nivel
            de riesgo.
          </li>
          {current && (
            <li>
              Los datos de hoy (subidos el {new Date(current.createdAt).toLocaleDateString('es-CO')}) no se
              borran: puede volver a ellos desde el historial.
            </li>
          )}
          <li>Queda anotado quién publicó y a qué hora.</li>
        </ul>
        {severe.length > 0 && (
          <Alert
            type="error"
            showIcon
            title="Hay problemas importantes en los datos"
            description={
              <ul>
                {severe.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            }
          />
        )}
        <label className={styles.field} htmlFor="ingestion-publish-reason">
          {justificationRequired
            ? '¿Por qué publica igual? (obligatorio por los problemas encontrados)'
            : 'Nota (opcional)'}
          <Input.TextArea
            id="ingestion-publish-reason"
            rows={3}
            maxLength={2000}
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
          />
        </label>
        {publish.error && <Alert type="error" showIcon title={publish.error.message} />}
      </div>
    </Dialog>
  );
}
