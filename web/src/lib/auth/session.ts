import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { env } from '@/config/env';
import { ApiError, api } from '@/lib/api/client';
import type { Session } from '@/lib/api/types';

/** Current session: `null` when there is none (401 is not an app error). */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  staleTime: 60_000,
  retry: false,
  queryFn: async ({ signal }): Promise<Session | null> => {
    try {
      const { data } = await api.GET('/me', { signal });
      return data ?? null;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
});

export const ensureSession = (qc: QueryClient) => qc.ensureQueryData(sessionQuery);

/** Better Auth: POST /api/auth/sign-in/email (httpOnly cookie; JS never sees the token). */
export async function signIn(creds: { email: string; password: string }): Promise<void> {
  const res = await fetch(`${env.VITE_API_BASE_URL}/auth/sign-in/email`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(creds),
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401 || res.status === 400 || res.status === 403
        ? 'Correo o contraseña incorrectos.'
        : 'No se pudo iniciar sesión.',
    );
  }
}

export async function signOut(): Promise<void> {
  await fetch(`${env.VITE_API_BASE_URL}/auth/sign-out`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
}
