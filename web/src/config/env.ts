import { z } from 'zod';

const schema = z.object({
  VITE_API_BASE_URL: z.string().min(1).default('/api'),
  VITE_USE_MOCKS: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  VITE_MAP_STYLE_URL: z.string().optional().default(''),
  VITE_MAP_ATTRIBUTION: z.string().optional().default(''),
});

export type Env = z.infer<typeof schema>;

/** Valida las variables de entorno al arrancar: falla rápido con un mensaje legible. */
export function parseEnv(raw: Record<string, unknown>): Env {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const detail = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Variables de entorno inválidas: ${detail}`);
  }
  return result.data;
}

export const env: Env = parseEnv(import.meta.env);
