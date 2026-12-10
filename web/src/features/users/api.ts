import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';

export type StaffUser = components['schemas']['User'];
export type NewStaffUser = components['schemas']['NewUser'];

const KEY = ['users'] as const;

export function useUsers() {
  return useQuery({
    queryKey: KEY,
    queryFn: async ({ signal }) => unwrap(await api.GET('/users', { signal })),
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: NewStaffUser) => unwrap(await api.POST('/users', { body })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSetUserActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, active }: { userId: string; active: boolean }) =>
      unwrap(
        await api.POST(active ? '/users/{userId}/restore' : '/users/{userId}/deactivate', {
          params: { path: { userId } },
        }),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}
