import { http, HttpResponse, type HttpHandler } from 'msw';
import type { components } from '@/shared/api/schema';
import type {
  InmuebleCollection,
  InmuebleFicha,
  Rol,
  SimulacionInmueble,
  SimulacionPlan,
} from '@/shared/api/types';
import inmueblesJson from './data/inmuebles.json';
import fichasJson from './data/fichas.json';
import zonas from './data/zonas.json';
import indicadores from './data/indicadores.json';
import plan from './data/plan.json';
import simulacionZonas from './data/simulacion_zonas.json';
import publico from './data/publico.json';
import adminKpis from './data/admin_kpis.json';
import errores from './data/errores.json';
import visitas from './data/visitas.json';
import estaciones from './data/estaciones.json';
import eventos from './data/eventos.json';
import { getMockUser, MOCK_PASSWORD, MOCK_USERS, setMockUser } from './session';

type Ficha = { ficha: InmuebleFicha; simulaciones: Record<string, SimulacionInmueble> };
const inmuebles = inmueblesJson as unknown as InmuebleCollection;
const fichas = fichasJson as unknown as Record<string, Ficha>;
const simZonas = simulacionZonas as unknown as Record<string, SimulacionPlan>;
type Visita = components['schemas']['Visita'] & { id_zona?: string };
const sumC = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries(Object.keys(a).map((k) => [k, (a[k] ?? 0) + (b[k] ?? 0)]));

const forbid = () => HttpResponse.json({ codigo: 'FORBIDDEN', mensaje: 'Rol no permitido' }, { status: 403 });
const unauth = () => HttpResponse.json({ codigo: 'UNAUTHORIZED', mensaje: 'Sin sesión' }, { status: 401 });

/** Replica el `x-roles` del contrato: la verdad es el backend; esto permite probar las restricciones por rol. */
function guard(
  roles: Rol[],
  fn: (u: NonNullable<ReturnType<typeof getMockUser>>) => Response | Promise<Response>,
) {
  return async () => {
    const u = getMockUser();
    if (!u) return unauth();
    if (!roles.includes(u.rol)) return forbid();
    return fn(u);
  };
}
const ALL_STAFF: Rol[] = ['admin', 'planificador', 'campo'];
const STAFF2: Rol[] = ['admin', 'planificador'];

export const handlers: HttpHandler[] = [
  http.get('*/api/config', () =>
    HttpResponse.json({ appMode: 'simulation', methodId: 'FIXTURE-OFICIAL-1', edicionPublicadaId: null }),
  ),
  http.post('*/api/auth/sign-in/email', async ({ request }) => {
    const b = (await request.json()) as { email: string; password: string };
    if (b.password !== MOCK_PASSWORD || !MOCK_USERS[b.email])
      return HttpResponse.json({ message: 'Credenciales inválidas' }, { status: 401 });
    setMockUser(b.email);
    return HttpResponse.json({ ok: true });
  }),
  http.post('*/api/auth/sign-out', () => {
    setMockUser(null);
    return HttpResponse.json({ ok: true });
  }),
  http.get('*/api/me', () => {
    const u = getMockUser();
    return u ? HttpResponse.json(u) : unauth();
  }),
  http.get('*/api/inmuebles', ({ request }) =>
    guard(ALL_STAFF, (u) => {
      const q = new URL(request.url).searchParams;
      const f = inmuebles.features.filter((x) => {
        const p = x.properties;
        return (
          (!q.get('localidad') || p.localidad === q.get('localidad')) &&
          (!q.get('barrio') || p.barrio === q.get('barrio')) &&
          (!q.get('zona') || p.id_zona === q.get('zona')) &&
          (!q.get('amenaza') || p.tipo_amenaza === q.get('amenaza')) &&
          (!q.get('nivel') || p.nivel === q.get('nivel')) &&
          (u.rol !== 'campo' || p.id_zona === u.idZona)
        );
      });
      const limite = Number(q.get('limite') ?? 100);
      return HttpResponse.json({
        ...inmuebles,
        features: f.slice(0, limite),
        total: f.length,
        nextCursor: f.length > limite ? 'mock-cursor' : null,
      });
    })(),
  ),
  http.get('*/api/inmuebles/:id', ({ params }) =>
    guard(ALL_STAFF, (u) => {
      const f = fichas[String(params.id)];
      if (!f || (u.rol === 'campo' && f.ficha.id_zona !== u.idZona))
        return HttpResponse.json({ mensaje: 'No encontrado' }, { status: 404 });
      return HttpResponse.json(f.ficha);
    })(),
  ),
  http.post('*/api/inmuebles/:id/simulacion', async ({ params, request }) =>
    guard(STAFF2, async () => {
      const f = fichas[String(params.id)];
      if (!f) return HttpResponse.json({ mensaje: 'No encontrado' }, { status: 404 });
      const body = (await request.json()) as { cambios?: Record<string, number> };
      const key = Object.keys(body.cambios ?? {})[0];
      const sim = key ? f.simulaciones[key] : undefined;
      if (!sim)
        return HttpResponse.json(
          { codigo: 'SIN_ESTIMACION', mensaje: 'El fixture solo incluye coef_A, coef_VF y coef_E.' },
          { status: 422 },
        );
      return HttpResponse.json(sim);
    })(),
  ),
  http.get(
    '*/api/zonas',
    guard(ALL_STAFF, () => HttpResponse.json(zonas)),
  ),
  http.get(
    '*/api/plan',
    guard(ALL_STAFF, () => HttpResponse.json(plan)),
  ),
  http.get(
    '*/api/indicadores',
    guard(ALL_STAFF, () => HttpResponse.json(indicadores)),
  ),
  http.post('*/api/simulaciones', async ({ request }) =>
    guard(STAFF2, async () => {
      const b = (await request.json()) as { zonas?: string[] };
      const ids = b.zonas?.length ? b.zonas : Object.keys(simZonas);
      const sel = ids.map((z) => simZonas[z]).filter((s): s is SimulacionPlan => Boolean(s));
      const first = sel[0];
      if (!first) return HttpResponse.json({ mensaje: 'Zona desconocida' }, { status: 422 });
      const out = sel.reduce<SimulacionPlan>(
        (acc, s) => ({
          ...acc,
          antes: sumC(acc.antes, s.antes) as SimulacionPlan['antes'],
          despues: sumC(acc.despues, s.despues) as SimulacionPlan['despues'],
          criticosQueBajan: acc.criticosQueBajan + s.criticosQueBajan,
          personasQueBajan: acc.personasQueBajan + s.personasQueBajan,
          vulnerablesCriticoAntes: sumC(
            acc.vulnerablesCriticoAntes ?? {},
            s.vulnerablesCriticoAntes ?? {},
          ) as never,
          vulnerablesCriticoDespues: sumC(
            acc.vulnerablesCriticoDespues ?? {},
            s.vulnerablesCriticoDespues ?? {},
          ) as never,
          cambios: [...(acc.cambios ?? []), ...(s.cambios ?? [])],
        }),
        {
          ...first,
          antes: zero(),
          despues: zero(),
          criticosQueBajan: 0,
          personasQueBajan: 0,
          vulnerablesCriticoAntes: {} as never,
          vulnerablesCriticoDespues: {} as never,
          cambios: [],
        },
      );
      return HttpResponse.json(out);
    })(),
  ),
  http.get('*/api/publico/agregados', () => HttpResponse.json(publico)),
  http.get(
    '*/api/admin/kpis',
    guard(['admin'], () => HttpResponse.json(adminKpis)),
  ),
  http.get(
    '*/api/ingestas/:id/errores',
    guard(['admin'], () => HttpResponse.json(errores)),
  ),
  http.post('*/api/ingestas/:id/publicar', async ({ request }) =>
    guard(['admin'], async () => {
      const b = (await request.json()) as { confirmar?: boolean; justificacion?: string };
      if (!b.confirmar) return HttpResponse.json({ mensaje: 'Falta confirmar' }, { status: 422 });
      return HttpResponse.json({ ok: true });
    })(),
  ),
  http.post(
    '*/api/ingestas/:id/rechazar',
    guard(['admin'], () => HttpResponse.json({ ok: true })),
  ),
  http.get('*/api/visitas', ({ request }) =>
    guard(ALL_STAFF, (u) => {
      void request;
      const v = (visitas as unknown as Visita[]).filter((x) => u.rol !== 'campo' || x.id_zona === u.idZona);
      return HttpResponse.json(v);
    })(),
  ),
  http.get(
    '*/api/capas/estaciones-lluvia',
    guard(ALL_STAFF, () => HttpResponse.json(estaciones)),
  ),
  http.get(
    '*/api/capas/eventos-historicos',
    guard(ALL_STAFF, () => HttpResponse.json(eventos)),
  ),
];

function zero() {
  return { bajo: 0, medio: 0, alto: 0, critico: 0 };
}
