import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, shouldRetry, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

type S = components['schemas'];
export type InvitationCard = S['Invitation'];
export type InvitationStatus = S['InvitationStatus'];
export type ZoneInvitations = S['ZoneInvitations'];
export type ZoneInvitationItem = S['ZoneInvitationItem'];

export const STATUS_LABEL: Record<InvitationStatus | 'none', string> = {
  none: 'Sin invitación',
  active: 'Vigente',
  used: 'Usada',
  expired: 'Vencida',
  revoked: 'Revocada',
};

export const zoneInvitationsQuery = (zoneId: string) =>
  queryOptions({
    queryKey: ['zone-invitations', zoneId],
    retry: shouldRetry,
    queryFn: async ({ signal }) =>
      unwrap(await api.GET('/zones/{zoneId}/invitations', { params: { path: { zoneId } }, signal })),
  });

export function useZoneInvitations(zoneId: string | undefined) {
  return useQuery({ ...zoneInvitationsQuery(zoneId ?? ''), enabled: Boolean(zoneId) });
}

/** One new invitation (revokes the household's previous active one). The token is only in this response. */
export function useIssueInvitation(zoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (householdId: string) =>
      unwrap(await api.POST('/households/{householdId}/invitation', { params: { path: { householdId } } })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['zone-invitations', zoneId] }),
  });
}

export function useIssueBatch(zoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (householdIds: string[]) =>
      unwrap(
        await api.POST('/zones/{zoneId}/invitations', {
          params: { path: { zoneId } },
          body: { householdIds },
        }),
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: ['zone-invitations', zoneId] }),
  });
}

export function useRevokeInvitation(zoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (invitationId: string) =>
      unwrap(await api.POST('/invitations/{invitationId}/revoke', { params: { path: { invitationId } } })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['zone-invitations', zoneId] }),
  });
}

/** Anonymous pre-check used by the QR landing. */
export const invitationStatusQuery = (token: string | null) =>
  queryOptions({
    queryKey: ['invitation-status', token ? 'present' : 'absent'],
    retry: false,
    staleTime: 0,
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET('/invitations/{token}/status', { params: { path: { token: token ?? '' } }, signal }),
      ),
  });
