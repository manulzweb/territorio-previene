import {
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { env } from '@/config/env';
import { ApiError, fetchClient, shouldRetry } from '@/shared/api/client';
import type { components } from '@/shared/api/schema';

/**
 * Data access for the audit log, field visits, Ley 1581 consent and PDF reports (contract v1.0.0, tags
 * audit, field, consent, reports). Types come from the generated OpenAPI schema; no hand-written DTOs.
 */
type S = components['schemas'];
export type AuditLogItem = S['AuditLogItem'];
export type AuditOutcome = S['AuditOutcome'];
export type Visit = S['Visit'];
export type NewVisit = S['NewVisit'];
export type StructuralState = S['StructuralState'];
export type FieldUser = S['FieldUser'];
export type ConsentPolicy = S['ConsentPolicy'];
export type ConsentChannel = S['ConsentChannel'];
export type ConsentRecordRequest = S['ConsentRecordRequest'];
export type PlanZone = S['PlanZone'];

/** Absolute URL of an API path, for downloads, images and multipart uploads. */
export function apiUrl(path: string): string {
  const base = env.VITE_API_BASE_URL.replace(/\/$/, '');
  return `${base}${path}`;
}

export interface AuditFilters {
  action?: string;
  outcome?: AuditOutcome;
  actorId?: string;
  from?: string;
  to?: string;
}

const clean = (f: AuditFilters) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== '')) as AuditFilters;

export function useAuditLog(filters: AuditFilters) {
  return useInfiniteQuery({
    queryKey: ['audit-log', clean(filters)],
    initialPageParam: undefined as number | undefined,
    retry: shouldRetry,
    placeholderData: keepPreviousData,
    queryFn: async ({ pageParam, signal }) => {
      const { data } = await fetchClient.GET('/audit-log', {
        params: { query: { ...clean(filters), limit: 50, ...(pageParam ? { before: pageParam } : {}) } },
        signal,
      });
      return data!;
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function auditCsvUrl(filters: AuditFilters): string {
  const q = new URLSearchParams(clean(filters) as Record<string, string>).toString();
  return apiUrl(`/audit-log.csv${q ? `?${q}` : ''}`);
}

export const visitsQuery = (status?: 'pending' | 'done', zoneId?: string) =>
  queryOptions({
    queryKey: ['visits', status ?? 'all', zoneId ?? 'scope'],
    retry: shouldRetry,
    queryFn: async ({ signal }) => {
      const { data } = await fetchClient.GET('/visits', { params: { query: { status, zoneId } }, signal });
      return data!;
    },
  });

export function useMyAssignment() {
  return useQuery({
    queryKey: ['field-assignment'],
    retry: shouldRetry,
    queryFn: async ({ signal }) => (await fetchClient.GET('/field/assignment', { signal })).data!,
  });
}

export function useFieldUsers() {
  return useQuery({
    queryKey: ['field-assignments'],
    retry: shouldRetry,
    queryFn: async ({ signal }) => (await fetchClient.GET('/field/assignments', { signal })).data!,
  });
}

export function useAssignZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, zoneId }: { userId: string; zoneId: string }) =>
      (await fetchClient.PUT('/users/{userId}/zone', { params: { path: { userId } }, body: { zoneId } }))
        .data!,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['field-assignments'] }),
  });
}

export function useZones() {
  return useQuery({
    queryKey: ['plan-zones'],
    retry: shouldRetry,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => (await fetchClient.GET('/plan', { signal })).data!,
  });
}

async function uploadPhoto(visitId: string, file: File) {
  const body = new FormData();
  body.append('photo', file);
  const res = await fetch(apiUrl(`/visits/${visitId}/photos`), {
    method: 'POST',
    body,
    credentials: 'include',
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
    throw new ApiError(res.status, err.message ?? `Error ${res.status}`, err.code);
  }
  return (await res.json()) as S['VisitPhoto'];
}

/** Records the visit, then uploads its photos; a failed photo does not lose the visit. */
export function useRecordVisit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ visit, photos }: { visit: NewVisit; photos: File[] }) => {
      const { data } = await fetchClient.POST('/visits', { body: visit });
      const failed: string[] = [];
      for (const p of photos) {
        try {
          await uploadPhoto(data!.id, p);
        } catch (e) {
          failed.push(`${p.name}: ${e instanceof Error ? e.message : 'error'}`);
        }
      }
      return { visit: data!, failedPhotos: failed };
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['visits'] }),
  });
}

export function useDeactivateVisit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (visitId: string) =>
      (await fetchClient.POST('/visits/{visitId}/deactivate', { params: { path: { visitId } } })).data!,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['visits'] }),
  });
}

export function useConsentPolicy() {
  return useQuery({
    queryKey: ['consent-policy'],
    staleTime: 5 * 60_000,
    retry: shouldRetry,
    queryFn: async ({ signal }) => (await fetchClient.GET('/consent/policy', { signal })).data!,
  });
}

export function useRecordConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: ConsentRecordRequest) =>
      (await fetchClient.POST('/consent/records', { body })).data!,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['property-consents'] }),
  });
}

export const zoneReportUrl = (zoneId: string) => apiUrl(`/reports/zones/${encodeURIComponent(zoneId)}.pdf`);
export const allZonesReportUrl = () => apiUrl('/reports/zones.pdf');
export const visitPhotoUrl = (visitId: string, photoId: string) =>
  apiUrl(`/visits/${visitId}/photos/${photoId}`);

export function usePropertyHouseholds(propertyId: string | undefined) {
  return useQuery({
    queryKey: ['property-consents', propertyId],
    enabled: !!propertyId,
    retry: shouldRetry,
    queryFn: async ({ signal }) =>
      (
        await fetchClient.GET('/properties/{propertyId}/consents', {
          params: { path: { propertyId: propertyId! } },
          signal,
        })
      ).data!,
  });
}
