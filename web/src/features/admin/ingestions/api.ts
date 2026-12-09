import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type IngestionRiskPreview = components['schemas']['IngestionRiskPreview'];

/** Admin data-load calls that only this feature uses (contract operations previewIngestionRisk, deleteIngestion). */
export const ingestionQueries = {
  ingestion: (ingestionId: string) =>
    queryOptions({
      queryKey: ['ingestions', ingestionId],
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/ingestions/{ingestionId}', { signal, params: { path: { ingestionId } } })),
    }),
  /** POST but idempotent on the server (stored per edition), so it is cached as a query. */
  riskPreview: (ingestionId: string) =>
    queryOptions({
      queryKey: ['ingestions', ingestionId, 'risk-preview'],
      staleTime: Infinity,
      retry: false,
      queryFn: async (): Promise<IngestionRiskPreview> =>
        unwrap(
          await api.POST('/ingestions/{ingestionId}/risk-preview', { params: { path: { ingestionId } } }),
        ),
    }),
};

export async function discardIngestion(ingestionId: string): Promise<void> {
  await api.DELETE('/ingestions/{ingestionId}', { params: { path: { ingestionId } } });
}
