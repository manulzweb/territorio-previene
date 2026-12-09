import { vi } from 'vitest';
import alerts from './fixtures/alerts.json';
import config from './fixtures/config.json';
import familyProfile from './fixtures/family-profile.json';
import indicators from './fixtures/indicators.json';
import meAdmin from './fixtures/me.admin.json';
import meFamily from './fixtures/me.family.json';
import meField from './fixtures/me.field.json';
import mePlanner from './fixtures/me.planner.json';
import notificationApproved from './fixtures/notification-approved.json';
import notificationDraft from './fixtures/notification-draft.json';
import planSummary from './fixtures/plan-summary.json';
import planZi05 from './fixtures/plan.ZI-05.json';
import plan from './fixtures/plan.json';

export type TestRole = 'admin' | 'planner' | 'field' | 'family' | null;
const ME = { admin: meAdmin, planner: mePlanner, field: meField, family: meFamily };
/** Same x-roles as the contract for the endpoints the tests touch. */
const ROLES: Record<string, string[]> = {
  'POST /api/notifications': ['planner'],
  'POST /api/notifications/:id/approve': ['planner'],
  'GET /api/family/profile': ['family'],
  'POST /api/family/consent': ['family'],
};

export interface FakeApi {
  role: TestRole;
  calls: { method: string; path: string; body?: unknown }[];
  notifications: unknown[];
  family: typeof familyProfile;
}

const json = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Replays recorded responses of the real engine (see fixtures/README.md) behind `fetch`,
 * enforcing the session and the contract roles so RBAC paths are exercised too.
 */
export function installFakeApi(role: TestRole): FakeApi {
  const state: FakeApi = { role, calls: [], notifications: [], family: structuredClone(familyProfile) };
  const handler = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req =
      input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const url = new URL(req.url);
    const method = req.method.toUpperCase();
    const path = url.pathname;
    const text = method === 'GET' ? '' : await req.text();
    const body: unknown = text ? JSON.parse(text) : undefined;
    state.calls.push({ method, path, body });
    const key = `${method} ${path.replace(/\/notifications\/[^/]+\/approve$/, '/notifications/:id/approve')}`;
    if (path === '/api/config') return json(200, config);
    if (path === '/api/me')
      return state.role
        ? json(200, ME[state.role])
        : json(401, { code: 'UNAUTHORIZED', message: 'Sin sesión' });
    if (!state.role) return json(401, { code: 'UNAUTHORIZED', message: 'Sin sesión' });
    const allowed = ROLES[key];
    if (allowed && !allowed.includes(state.role))
      return json(403, { code: 'FORBIDDEN', message: 'Rol no permitido' });
    switch (key) {
      case 'GET /api/indicators':
        return json(200, indicators);
      case 'GET /api/plan':
        return json(200, plan);
      case 'GET /api/plan/summary':
        return json(200, planSummary);
      case 'GET /api/plan/ZI-05':
        return json(200, planZi05);
      case 'GET /api/alerts':
        return json(200, alerts);
      case 'GET /api/notifications':
        return json(200, state.notifications);
      case 'POST /api/notifications':
        state.notifications = [notificationDraft];
        return json(201, notificationDraft);
      case 'POST /api/notifications/:id/approve':
        state.notifications = [notificationApproved];
        return json(202, notificationApproved);
      case 'GET /api/family/profile':
        return json(200, state.family);
      case 'POST /api/family/consent': {
        const b = body as { channel: 'sms' | 'whatsapp'; accepted: boolean };
        const others = state.family.consents.filter((c) => c.channel !== b.channel);
        state.family = {
          ...state.family,
          consents: [...others, { channel: b.channel, accepted: b.accepted }],
        };
        return json(200, state.family);
      }
      default:
        return json(404, { code: 'NOT_FOUND', message: `Sin respuesta grabada para ${key}` });
    }
  };
  vi.mocked(globalThis.fetch).mockImplementation(handler);
  return state;
}
