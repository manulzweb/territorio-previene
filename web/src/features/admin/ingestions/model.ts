import type { QueryClient } from '@tanstack/react-query';
import type { Ingestion } from '@/lib/api/types';

export const STATUS: Record<Ingestion['status'], { label: string; color?: string }> = {
  draft: { label: 'Borrador' },
  in_review: { label: 'Por revisar', color: 'warning' },
  published: { label: 'En uso', color: 'success' },
  replaced: { label: 'Anterior' },
  rejected: { label: 'No publicada', color: 'error' },
  failed: { label: 'Con error', color: 'error' },
};

/** Spanish labels of the `IngestionErrors.problem` codes. */
export const PROBLEM_LABEL: Record<string, string> = {
  duplicate_discarded: 'Repetida, se quitó',
  coordinates_corrected: 'Ubicación corregida',
  neighborhood_normalized: 'Nombre de barrio corregido',
  imputed_data: 'Dato que faltaba, completado',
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
