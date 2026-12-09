import { $api } from '@/shared/api/client';

/** Configuración pública del servidor (modo de la app, método vigente). El servidor es la fuente de verdad. */
export function useConfig() {
  const q = $api.useQuery('get', '/config', {}, { staleTime: 10 * 60_000 });
  return q.data ?? { appMode: 'simulation' as const, methodId: undefined };
}
