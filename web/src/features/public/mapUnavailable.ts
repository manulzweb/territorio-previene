import { ApiError } from '@/lib/api/client';

/** Distingue «todavía no hay datos publicados» (el equipo debe publicar una edición) de un fallo momentáneo. */
export function mapUnavailableText(error: unknown): string {
  const notPublished =
    error instanceof ApiError &&
    (error.code === 'NO_PUBLISHED_EDITION' || error.status === 409 || error.status === 503);
  return notPublished
    ? 'Aún no hay datos publicados. Cuando el equipo publique la información de riesgo, el mapa aparecerá aquí.'
    : 'El mapa no está disponible en este momento. Intente de nuevo en unos minutos.';
}
