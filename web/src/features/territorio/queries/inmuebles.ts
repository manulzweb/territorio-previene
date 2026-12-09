import { useQuery } from '@tanstack/react-query';
import { $api, fetchClient } from '@/shared/api/client';
import type { InmuebleCollection } from '@/shared/api/types';
import type { TerritorioSearch } from '../model/filters';

const LIMITE = 1000;

export function useInmuebles(f: TerritorioSearch) {
  return useQuery({
    queryKey: ['get', '/inmuebles', f],
    queryFn: async ({ signal }): Promise<InmuebleCollection> => {
      let result: InmuebleCollection | undefined;
      let cursor: string | undefined;
      const seen = new Set<string>();
      do {
        const { data } = await fetchClient.GET('/inmuebles', { signal, params: { query: {
          localidad: f.localidad, barrio: f.barrio, zona: f.zona, amenaza: f.amenaza,
          nivel: f.nivel, limite: LIMITE, cursor,
        } } });
        if (!data) throw new Error('La API no devolvió los inmuebles.');
        if (result) result.features.push(...data.features);
        else result = { ...data, features: [...data.features] };
        cursor = data.nextCursor ?? undefined;
        if (cursor) {
          if (seen.has(cursor)) throw new Error('La API repitió el cursor de inmuebles.');
          seen.add(cursor);
        }
      } while (cursor);
      return { ...result, nextCursor: null };
    },
  });
}

export const useInmueble = (id: string | undefined) =>
  $api.useQuery('get', '/inmuebles/{id}', { params: { path: { id: id ?? '' } } }, { enabled: Boolean(id) });

export const useZonas = () => $api.useQuery('get', '/zonas', {}, { staleTime: 5 * 60_000 });
export const useEstaciones = (enabled: boolean) =>
  $api.useQuery('get', '/capas/estaciones-lluvia', {}, { enabled, staleTime: 5 * 60_000 });
export const useEventos = (enabled: boolean) =>
  $api.useQuery('get', '/capas/eventos-historicos', {}, { enabled, staleTime: 5 * 60_000 });
export const useVisitas = (enabled = true) => $api.useQuery('get', '/visitas', {}, { enabled });
