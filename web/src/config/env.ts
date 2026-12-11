import { z } from 'zod';

const schema = z.object({
  VITE_API_BASE_URL: z.string().min(1).default('/api'),
  VITE_MAP_STYLE_URL: z.string().optional().default(''),
  VITE_MAP_ATTRIBUTION: z.string().optional().default(''),
  VITE_MAPBOX_ACCESS_TOKEN: z.string().optional().default(''),
  /** 'true' vuelve a mostrar los conteos de personas y de grupos vulnerables (por defecto se ocultan). */
  VITE_SHOW_PEOPLE: z.enum(['true', 'false']).optional().default('false'),
});

export type Env = z.infer<typeof schema>;

/** Validates environment variables at startup and fails fast with a readable message. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Variables de entorno inválidas: ${detail}`);
  }
  return result.data;
}

export const env: Env = parseEnv(import.meta.env);
