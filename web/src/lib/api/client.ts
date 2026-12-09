import createFetchClient, { type Middleware } from 'openapi-fetch';
import { env } from '@/config/env';
import type { paths } from './schema';

/** Normalized HTTP error: components never see `Response`, only this. */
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

let onUnauthorized: (() => void) | undefined;
export const setUnauthorizedListener = (fn: () => void) => {
  onUnauthorized = fn;
};

const FALLBACK: Record<number, string> = {
  401: 'Su sesión expiró. Inicie sesión de nuevo.',
  403: 'Su rol no tiene permiso para esta acción.',
  404: 'No se encontró el recurso.',
  409: 'Conflicto con el estado actual de los datos.',
};

const errors: Middleware = {
  async onResponse({ response, request }) {
    if (response.ok) return undefined;
    let code: string | undefined;
    let message = FALLBACK[response.status] ?? `Error del servidor (${response.status}).`;
    try {
      const body = (await response.clone().json()) as { code?: string; message?: string | string[] };
      code = body.code;
      if (typeof body.message === 'string' && body.message) message = body.message;
    } catch {
      /* body without JSON: keep the fallback */
    }
    if (response.status === 401 && !new URL(request.url).pathname.endsWith('/me')) onUnauthorized?.();
    throw new ApiError(response.status, message, code);
  },
};

export const api = createFetchClient<paths>({ baseUrl: env.VITE_API_BASE_URL, credentials: 'include' });
api.use(errors);

/** openapi-fetch returns `{ data }`; the error middleware already threw for non-2xx. */
export function unwrap<T>(result: { data?: T }): T {
  if (result.data === undefined) throw new ApiError(500, 'Respuesta vacía del servidor.');
  return result.data;
}

export const shouldRetry = (count: number, error: unknown) =>
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2;

/** Downloads a server-generated file (CSV) with the session cookie. */
export async function downloadFile(path: string, filename: string) {
  const res = await fetch(`${env.VITE_API_BASE_URL}${path}`, { credentials: 'include' });
  if (!res.ok) throw new ApiError(res.status, FALLBACK[res.status] ?? 'No se pudo descargar el archivo.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Multipart upload of the three source files (createIngestion). */
export async function uploadIngestion(files: { properties: File; households: File; zones: File }) {
  const form = new FormData();
  form.append('properties', files.properties);
  form.append('households', files.households);
  form.append('zones', files.zones);
  return unwrap(
    await api.POST('/ingestions', { body: form as never, bodySerializer: (b) => b as unknown as FormData }),
  );
}
