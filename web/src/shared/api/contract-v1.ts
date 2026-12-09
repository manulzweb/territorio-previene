import type { Middleware } from 'openapi-fetch';
import * as ui from './presentation';
import type { paths as WirePaths } from './wire-schema';

type Payload = Record<string, unknown>;
type Route = {
  path: keyof WirePaths;
  method?: 'POST';
  request?: (data: Payload) => object;
  response?: (data: never) => unknown;
};

const toWireLevel: Record<string, string> = { bajo: 'low', medio: 'medium', alto: 'high', critico: 'critical' };
const toWireHazard: Record<string, string> = { inundacion: 'flood', deslizamiento: 'landslide', incendio_forestal: 'wildfire' };

const routes: Record<string, Route> = {
  '/me': { path: '/me', response: ui.session },
  '/config': { path: '/config', response: ui.config },
  '/inmuebles': { path: '/properties', response: ui.properties },
  '/inmuebles/{id}': { path: '/properties/{propertyId}', response: ui.property },
  '/inmuebles/{id}/simulacion': { path: '/properties/{propertyId}/simulation', response: ui.propertySimulation,
    request: ({ cambios }) => {
      const values = cambios as Record<string, number> | undefined;
      return { factors: { hazard: values?.coef_A, physicalVulnerability: values?.coef_VF, exposure: values?.coef_E } };
    } },
  '/zonas': { path: '/zones', response: ui.zones },
  '/capas/estaciones-lluvia': { path: '/layers/rain-stations', response: ui.pointLayer },
  '/capas/eventos-historicos': { path: '/layers/historical-events', response: ui.pointLayer },
  '/plan': { path: '/plan', response: ui.plan },
  '/simulaciones': { path: '/simulations', response: ui.simulation, request: ({ zonas }) => ({ zoneIds: zonas }) },
  '/indicadores': { path: '/indicators', response: ui.indicators },
  '/publico/agregados': { path: '/public/aggregates', response: ui.publicAggregates },
  '/admin/kpis': { path: '/admin/kpis', response: ui.kpis },
  '/ingestas/{id}/errores': { path: '/ingestions/{ingestionId}/errors', response: ui.ingestionErrors },
  '/ingestas/{id}/publicar': { path: '/ingestions/{ingestionId}/publish', request: ({ confirmar, justificacion }) => ({ confirm: confirmar, justification: justificacion }) },
  '/alertas': { path: '/alerts', response: ui.alerts },
  '/notificaciones': { path: '/notifications', request: ({ id_zona, canal, tipo }) => ({ zoneId: id_zona, channel: canal,
    type: tipo === 'alerta_zona' ? 'zone_alert' : 'household_message' }),
    response: (data: ui.WireSchemas['Notification'] | ui.WireSchemas['Notification'][]) =>
      Array.isArray(data) ? data.map(ui.notification) : ui.notification(data) },
  '/notificaciones/{id}/aprobar': { path: '/notifications/{notificationId}/approve', response: ui.notification },
  '/familia/ficha': { path: '/family/profile', response: ui.family },
  '/familia/consentimiento': { path: '/family/consent', method: 'POST', response: ui.family,
    request: ({ canal, acepta }) => ({ channel: canal, accepted: acepta }) },
  '/visitas': { path: '/visits', response: ui.visits },
};

function renameQuery(query: URLSearchParams, current: string, next: string, translate?: Record<string, string>) {
  const value = query.get(current);
  if (value === null) return;
  query.delete(current);
  if (value !== '') query.set(next, translate?.[value] ?? value);
}

function rewriteUrl(request: Request, schemaPath: string, route: Route) {
  const url = new URL(request.url);
  const params: string[] = [];
  const oldParts = schemaPath.split('/').filter(Boolean);
  const parts = url.pathname.split('/');
  const offset = parts.length - oldParts.length;
  oldParts.forEach((part, i) => { if (part.startsWith('{')) params.push(parts[offset + i] ?? ''); });
  url.pathname = parts.slice(0, offset).join('/') + route.path.replace(/\{[^}]+\}/g, () => params.shift() ?? '');
  if (route.path === '/properties') {
    renameQuery(url.searchParams, 'localidad', 'locality');
    renameQuery(url.searchParams, 'barrio', 'neighborhood');
    renameQuery(url.searchParams, 'zona', 'zoneId');
    renameQuery(url.searchParams, 'amenaza', 'hazardType', toWireHazard);
    renameQuery(url.searchParams, 'nivel', 'level', toWireLevel);
    renameQuery(url.searchParams, 'limite', 'limit');
  }
  if (route.path === '/public/aggregates') {
    renameQuery(url.searchParams, 'nivelTerritorial', 'territorialLevel', { zona: 'zone', barrio: 'neighborhood' });
  }
  return url;
}

function familyInvitation(request: Request, pathname: string) {
  if (!pathname.startsWith('/family/')) return;
  const header = new URLSearchParams(window.location.hash.slice(1)).get('invitation');
  if (header) request.headers.set('X-Family-Invitation', header);
}

export const contractV1: Middleware = {
  async onRequest({ request, schemaPath }) {
    const route = routes[schemaPath];
    if (!route) return undefined;
    const url = rewriteUrl(request, schemaPath, route);
    // Read the legacy body before building the new Request: constructing a Request from another one locks its body.
    const text = route.request && request.method !== 'GET' ? await request.clone().text() : '';
    const next = route.request && request.method !== 'GET'
      ? new Request(url, {
        method: route.method ?? request.method, headers: request.headers, credentials: request.credentials,
        signal: request.signal, body: JSON.stringify(route.request(text ? (JSON.parse(text) as Payload) : {})),
      })
      : new Request(url, request);
    familyInvitation(next, route.path);
    return next;
  },
  async onResponse({ response, schemaPath }) {
    const adapt = routes[schemaPath]?.response;
    if (!response.ok || !adapt || response.status === 204) return undefined;
    return new Response(JSON.stringify(adapt(await response.json() as never)), {
      status: response.status, headers: { 'content-type': 'application/json' },
    });
  },
};
