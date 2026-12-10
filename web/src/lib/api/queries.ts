import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from './client';
import type { HazardType, PropertyCollection, RiskLevel } from './types';

/**
 * Query options for every read endpoint of contract v1.0.0.
 * All data comes from the API (risk engine OFICIAL-1); the browser never computes risk.
 */
export const queries = {
  config: () =>
    queryOptions({
      queryKey: ['config'],
      staleTime: 5 * 60_000,
      queryFn: async ({ signal }) => unwrap(await api.GET('/config', { signal })),
    }),

  properties: (filters: { level?: RiskLevel; hazardType?: HazardType; zoneId?: string } = {}) =>
    queryOptions({
      queryKey: ['properties', filters],
      queryFn: async ({ signal }): Promise<PropertyCollection> => {
        // Pages of the contract maximum (1000) until `nextCursor` is empty: the map needs every property.
        const first = unwrap(
          await api.GET('/properties', { signal, params: { query: { ...filters, limit: 1000 } } }),
        );
        const features = [...first.features];
        let cursor = first.nextCursor;
        while (cursor) {
          const page = unwrap(
            await api.GET('/properties', { signal, params: { query: { ...filters, limit: 1000, cursor } } }),
          );
          features.push(...page.features);
          cursor = page.nextCursor;
        }
        return { ...first, features, nextCursor: null };
      },
    }),

  property: (propertyId: string) =>
    queryOptions({
      queryKey: ['property', propertyId],
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/properties/{propertyId}', { signal, params: { path: { propertyId } } })),
    }),

  zones: () =>
    queryOptions({
      queryKey: ['zones'],
      staleTime: 10 * 60_000,
      queryFn: async ({ signal }) => unwrap(await api.GET('/zones', { signal })),
    }),

  rainStations: () =>
    queryOptions({
      queryKey: ['layers', 'rain-stations'],
      staleTime: 10 * 60_000,
      queryFn: async ({ signal }) => unwrap(await api.GET('/layers/rain-stations', { signal })),
    }),

  historicalEvents: () =>
    queryOptions({
      queryKey: ['layers', 'historical-events'],
      staleTime: 10 * 60_000,
      queryFn: async ({ signal }) => unwrap(await api.GET('/layers/historical-events', { signal })),
    }),

  alerts: () =>
    queryOptions({
      queryKey: ['alerts'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/alerts', { signal })),
    }),

  plan: () =>
    queryOptions({
      queryKey: ['plan'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/plan', { signal })),
    }),

  planSummary: () =>
    queryOptions({
      queryKey: ['plan', 'summary'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/plan/summary', { signal })),
    }),

  planZone: (zoneId: string) =>
    queryOptions({
      queryKey: ['plan', 'zone', zoneId],
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/plan/{zoneId}', { signal, params: { path: { zoneId } } })),
    }),

  indicators: () =>
    queryOptions({
      queryKey: ['indicators'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/indicators', { signal })),
    }),

  publicAggregates: (territorialLevel: 'zone' | 'neighborhood') =>
    queryOptions({
      queryKey: ['public', territorialLevel],
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/public/aggregates', { signal, params: { query: { territorialLevel } } })),
    }),

  adminKpis: () =>
    queryOptions({
      queryKey: ['admin', 'kpis'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/admin/kpis', { signal })),
    }),

  ingestions: () =>
    queryOptions({
      queryKey: ['ingestions'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/ingestions', { signal })),
    }),

  ingestionErrors: (ingestionId: string) =>
    queryOptions({
      queryKey: ['ingestions', ingestionId, 'errors'],
      queryFn: async ({ signal }) =>
        unwrap(
          await api.GET('/ingestions/{ingestionId}/errors', { signal, params: { path: { ingestionId } } }),
        ),
    }),

  notifications: () =>
    queryOptions({
      queryKey: ['notifications'],
      queryFn: async ({ signal }) => unwrap(await api.GET('/notifications', { signal })),
    }),

  visits: () =>
    queryOptions({
      queryKey: ['visits'],
      retry: false,
      queryFn: async ({ signal }) => unwrap(await api.GET('/visits', { signal })),
    }),

  familyProfile: () =>
    queryOptions({
      queryKey: ['family', 'profile'],
      retry: false,
      queryFn: async ({ signal }) => unwrap(await api.GET('/family/profile', { signal })),
    }),

  familyPhone: () =>
    queryOptions({
      queryKey: ['family', 'phone'],
      retry: false,
      queryFn: async ({ signal }) => unwrap(await api.GET('/family/phone', { signal })),
    }),

  mySessions: () =>
    queryOptions({
      queryKey: ['sessions', 'me'],
      staleTime: 0,
      queryFn: async ({ signal }) => unwrap(await api.GET('/me/sessions', { signal })),
    }),

  activeSessions: (userId?: string) =>
    queryOptions({
      queryKey: ['sessions', 'admin', userId ?? null],
      staleTime: 0,
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/admin/sessions', { signal, params: { query: userId ? { userId } : {} } })),
    }),
};
