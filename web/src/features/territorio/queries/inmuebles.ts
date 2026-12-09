import { $api } from '@/shared/api/client';
import type { TerritorioSearch } from '../model/filters';

const LIMITE = 5000;

export function useInmuebles(f: TerritorioSearch) {
  return $api.useQuery('get', '/inmuebles', {
    params: {
      query: {
        localidad: f.localidad,
        barrio: f.barrio,
        zona: f.zona,
        amenaza: f.amenaza,
        nivel: f.nivel,
        limite: LIMITE,
      },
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
