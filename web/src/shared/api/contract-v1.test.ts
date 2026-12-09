import { describe, expect, it } from 'vitest';
import { contractV1 } from './contract-v1';

function translate(request: Request, schemaPath: string) {
  return contractV1.onRequest?.({ request, schemaPath } as Parameters<NonNullable<typeof contractV1.onRequest>>[0]);
}

describe('contrato de transporte v1', () => {
  it('traduce los filtros de riesgo y conserva la paginación', async () => {
    const result = await translate(new Request('http://previa.test/api/inmuebles?amenaza=inundacion&nivel=critico&limite=1000&cursor=x'), '/inmuebles');
    expect(result).toBeInstanceOf(Request);
    const url = new URL((result as Request).url);
    expect(url.pathname).toBe('/api/properties');
    expect(Object.fromEntries(url.searchParams)).toEqual({ hazardType: 'flood', level: 'critical', limit: '1000', cursor: 'x' });
  });

  it('envía la baja únicamente para el canal elegido', async () => {
    const original = new Request('http://previa.test/api/familia/consentimiento', {
      method: 'PUT', body: JSON.stringify({ canal: 'whatsapp', acepta: false }), headers: { 'content-type': 'application/json' },
      credentials: 'include',
    });
    const result = await translate(original, '/familia/consentimiento');
    expect(result).toBeInstanceOf(Request);
    const request = result as Request;
    expect(request.url).toBe('http://previa.test/api/family/consent');
    expect(request.method).toBe('POST');
    expect(request.credentials).toBe('include');
    expect(await request.json()).toEqual({ channel: 'whatsapp', accepted: false });
  });

  it('traduce la sesión devuelta por el servidor y conserva la zona del usuario', async () => {
    const result = await contractV1.onResponse?.({ schemaPath: '/me',
      response: Response.json({ id: 'u', email: 'campo@example.test', role: 'field', zoneId: 'ZI-04' }),
    } as Parameters<NonNullable<typeof contractV1.onResponse>>[0]);
    expect(await result?.json()).toMatchObject({ rol: 'campo', idZona: 'ZI-04' });
  });
});
