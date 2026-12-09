import { $api } from '@/shared/api/client';

export const useAlertas = () => $api.useQuery('get', '/alertas', {});
export const useNotificaciones = () => $api.useQuery('get', '/notificaciones', {});
export const useCrearNotificacion = () => $api.useMutation('post', '/notificaciones');
export const useAprobarNotificacion = () => $api.useMutation('post', '/notificaciones/{id}/aprobar');
