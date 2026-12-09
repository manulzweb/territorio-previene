import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

describe('parseEnv', () => {
  it('aplica valores por defecto', () => {
    const e = parseEnv({});
    expect(e.VITE_API_BASE_URL).toBe('/api');
    expect(e.VITE_USE_MOCKS).toBe(false);
  });
  it('rechaza valores inválidos con mensaje legible', () => {
    expect(() => parseEnv({ VITE_USE_MOCKS: 'quizas' })).toThrow(/Variables de entorno inválidas/);
  });
});
