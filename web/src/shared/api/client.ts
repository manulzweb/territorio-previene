import createFetchClient, { type Middleware } from 'openapi-fetch';
import createClient from 'openapi-react-query';
import { env } from '@/config/env';
import type { paths } from './schema';
import { contractV1 } from './contract-v1';

/** Error HTTP normalizado: los componentes no ven `Response`, solo esto. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type UnauthorizedListener = () => void;
let onUnauthorized: UnauthorizedListener = () => undefined;
/** Registro único del manejo central de sesión expirada (lo usa auth). */
export function setUnauthorizedListener(fn: UnauthorizedListener): void {
  onUnauthorized = fn;
}

const errorMiddleware: Middleware = {
  async onResponse({ response }) {
    if (response.ok) return undefined;
    // /me responde 401 cuando no hay sesión: es un estado normal (visitante), no una sesión expirada.
    if (response.status === 401 && !response.url.endsWith('/me')) onUnauthorized();
    let message = `Error ${response.status}`;
    let code: string | undefined;
    try {
      const body = (await response.clone().json()) as { mensaje?: string; message?: string; codigo?: string; code?: string };
      message = body.mensaje ?? body.message ?? message;
      code = body.code ?? body.codigo;
    } catch {
      /* cuerpo no JSON: se conserva el mensaje genérico */
    }
    throw new ApiError(response.status, message, code);
  },
};

export const fetchClient = createFetchClient<paths>({
  baseUrl: env.VITE_API_BASE_URL.startsWith('http')
    ? env.VITE_API_BASE_URL
    : window.location.origin + env.VITE_API_BASE_URL,
  // Resuelve `fetch` en cada llamada (permite interceptores como MSW instalados después del import).
  fetch: (request) => globalThis.fetch(request),
  credentials: 'include', // cookie de sesión de Better Auth; nunca tokens en JS
});
fetchClient.use(errorMiddleware);
if (!env.VITE_USE_MOCKS && import.meta.env.MODE !== 'test') fetchClient.use(contractV1);

export const $api = createClient(fetchClient);

/** Reintenta solo errores transitorios; nunca 4xx (incluye 401/403). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'No tiene permiso para ver este contenido.';
    if (error.status === 404) return 'No se encontró el recurso solicitado.';
    if (error.status >= 500) return 'El servicio no está disponible. Intente de nuevo en unos minutos.';
    return error.message;
  }
  return 'No se pudo completar la operación.';
}
