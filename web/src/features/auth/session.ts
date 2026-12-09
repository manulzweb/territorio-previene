import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { fetchClient } from '@/shared/api/client';
import type { Sesion } from '@/shared/api/types';

/** Sesión actual: `null` si no hay sesión (401 no es un error de la app). */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  staleTime: 60_000,
  retry: false,
  queryFn: async ({ signal }): Promise<Sesion | null> => {
    try {
      const { data } = await fetchClient.GET('/me', { signal });
      return data ?? null;
    } catch (e) {
      if (e instanceof Error && 'status' in e && (e as { status: number }).status === 401) return null;
      throw e;
    }
  },
});

export const ensureSession = (qc: QueryClient) => qc.ensureQueryData(sessionQuery);

interface Credentials {
  email: string;
  password: string;
}

/** Better Auth: POST /api/auth/sign-in/email (cookie httpOnly; el JS nunca ve el token). */
export async function signIn(base: string, creds: Credentials): Promise<void> {
  const res = await fetch(`${base}/auth/sign-in/email`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(creds),
  });
  if (!res.ok)
    throw new Error(
      res.status === 401 || res.status === 400 ? 'Credenciales inválidas.' : 'No se pudo iniciar sesión.',
    );
}

export async function signOut(base: string): Promise<void> {
  await fetch(`${base}/auth/sign-out`, { method: 'POST', credentials: 'include' });
}
