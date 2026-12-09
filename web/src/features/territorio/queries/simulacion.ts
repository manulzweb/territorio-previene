import { $api } from '@/shared/api/client';

export const usePlan = () => $api.useQuery('get', '/plan', {});
export const useIndicadores = () => $api.useQuery('get', '/indicadores', {});
export const useSimularPlan = () => $api.useMutation('post', '/simulaciones');
export const useSimularInmueble = () => $api.useMutation('post', '/inmuebles/{id}/simulacion');
