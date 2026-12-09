import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
  const [confirmed, setConfirmed] = useState(false);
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
    setConfirmed(false);
    publish.reset();
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={current ? 'Reemplazar la edición publicada' : 'Publicar edición'}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!confirmed || (justificationRequired && !justification.trim())}
            loading={publish.isPending}
            onClick={() => publish.mutate()}
          >
            {current ? 'Sí, reemplazar y publicar' : 'Publicar'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {current ? (
          <p className="font-medium text-amber-200">¿Desea reemplazar los datos existentes?</p>
        ) : (
          <p className="font-medium text-ink-100">¿Desea publicar esta edición?</p>
        )}
        <ul className="list-disc space-y-1 pl-5 text-xs text-ink-300">
          <li>
            Se publicarán {formatInt(ingestion.report?.summary?.propertiesValid)} inmuebles válidos y su
            riesgo OFICIAL-1 para todos los roles.
          </li>
          {current && (
            <li>
              La edición actual (cargada el {new Date(current.createdAt).toLocaleDateString('es-CO')}) quedará
              como «Reemplazada» y podrá restaurarla desde el historial. No se borra nada.
            </li>
          )}
          <li>La acción queda registrada en la auditoría con su usuario y la hora.</li>
        </ul>
        {severe.length > 0 && (
          <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-2 text-xs text-rose-100">
            {severe.map((x) => (
              <p key={x}>• {x}</p>
            ))}
          </div>
        )}
        <label className="block text-xs">
          Justificación{' '}
          {justificationRequired ? '(obligatoria en producción por los problemas graves)' : '(opcional)'}
          <textarea
            className="field mt-1"
            rows={3}
            maxLength={2000}
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            className="accent-accent-400"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          Revisé la validación y la vista previa del riesgo, y confirmo la publicación.
        </label>
        {publish.error && (
          <p role="alert" className="text-xs text-rose-300">
            {publish.error.message}
          </p>
        )}
      </div>
    </Dialog>
  );
}
