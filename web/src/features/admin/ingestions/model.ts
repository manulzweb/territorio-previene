import type { QueryClient } from '@tanstack/react-query';
import type { Ingestion } from '@/lib/api/types';

export const STATUS: Record<Ingestion['status'], { label: string; tone: string }> = {
  draft: { label: 'Borrador', tone: 'border-ink-500 text-ink-200' },
  in_review: { label: 'En revisión', tone: 'border-amber-400/50 text-amber-200' },
  published: { label: 'Publicada', tone: 'border-emerald-400/50 text-emerald-200' },
  replaced: { label: 'Reemplazada', tone: 'border-ink-500 text-ink-400' },
  rejected: { label: 'Rechazada', tone: 'border-rose-400/50 text-rose-200' },
  failed: { label: 'Fallida', tone: 'border-rose-400/50 text-rose-200' },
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
