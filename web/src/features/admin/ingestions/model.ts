import type { QueryClient } from '@tanstack/react-query';
import type { Ingestion } from '@/lib/api/types';

export const STATUS: Record<Ingestion['status'], { label: string; color?: string }> = {
  draft: { label: 'Borrador' },
  in_review: { label: 'En revisión', color: 'warning' },
  published: { label: 'Publicada', color: 'success' },
  replaced: { label: 'Reemplazada' },
  rejected: { label: 'Rechazada', color: 'error' },
  failed: { label: 'Fallida', color: 'error' },
};

/** Spanish labels of the `IngestionErrors.problem` codes. */
export const PROBLEM_LABEL: Record<string, string> = {
  duplicate_discarded: 'Duplicado descartado',
  coordinates_corrected: 'Coordenada corregida',
  neighborhood_normalized: 'Barrio normalizado',
  imputed_data: 'Dato imputado («Sin dato»)',
  new_construction_unvisited: 'Construcción nueva sin visita',
};

/** Clears every cached read so the other views pick up the new published edition. */
export async function refreshAfterEditionChange(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: ['ingestions'] }),
    qc.invalidateQueries({ queryKey: ['admin'] }),
    qc.invalidateQueries({ queryKey: ['config'] }),
  ]);
  qc.removeQueries({
    predicate: (q) => !['ingestions', 'admin', 'config', 'session'].includes(String(q.queryKey[0])),
  });
}
