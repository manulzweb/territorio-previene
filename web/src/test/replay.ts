/**
 * Replays recorded responses of the real engine (see fixtures/README.md), enforcing the session and the
 * contract roles. Shared by Vitest (src/test/api.ts) and Playwright (e2e/replay.ts). Not bundled in the app.
 */
import adminKpis from './fixtures/admin-kpis.json' with { type: 'json' };
import alerts from './fixtures/alerts.json' with { type: 'json' };
import config from './fixtures/config.json' with { type: 'json' };
import familyProfile from './fixtures/family-profile.json' with { type: 'json' };
import indicators from './fixtures/indicators.json' with { type: 'json' };
import ingestions from './fixtures/ingestions.json' with { type: 'json' };
import meAdmin from './fixtures/me.admin.json' with { type: 'json' };
import meFamily from './fixtures/me.family.json' with { type: 'json' };
import meField from './fixtures/me.field.json' with { type: 'json' };
import mePlanner from './fixtures/me.planner.json' with { type: 'json' };
import notificationApproved from './fixtures/notification-approved.json' with { type: 'json' };
import notificationDraft from './fixtures/notification-draft.json' with { type: 'json' };
import planSimulation from './fixtures/plan-simulation.json' with { type: 'json' };
import planSummary from './fixtures/plan-summary.json' with { type: 'json' };
import planZi05 from './fixtures/plan.ZI-05.json' with { type: 'json' };
import plan from './fixtures/plan.json' with { type: 'json' };
import properties from './fixtures/properties.json' with { type: 'json' };
import propertySimulation from './fixtures/property-simulation.json' with { type: 'json' };
import propertyInm00473 from './fixtures/property.INM-00473.json' with { type: 'json' };
import publicNeighborhood from './fixtures/public-neighborhood.json' with { type: 'json' };
import publicZone from './fixtures/public-zone.json' with { type: 'json' };
import zones from './fixtures/zones.json' with { type: 'json' };

export type TestRole = 'admin' | 'planner' | 'field' | 'family' | null;
export const TEST_USERS: Record<Exclude<TestRole, null>, { email: string }> = {
  admin: meAdmin,
  planner: mePlanner,
  field: meField,
  family: meFamily,
};
const ME = { admin: meAdmin, planner: mePlanner, field: meField, family: meFamily };

/** Contract `x-roles` of the replayed endpoints (anything authenticated otherwise). */
const ROLES: Record<string, readonly string[]> = {
  'GET /api/admin/kpis': ['admin'],
  'GET /api/ingestions': ['admin'],
  'GET /api/properties': ['admin', 'planner', 'field'],
  'GET /api/zones': ['admin', 'planner', 'field'],
  'POST /api/properties/:id/simulation': ['admin', 'planner'],
  'POST /api/simulations': ['admin', 'planner'],
  'POST /api/notifications': ['planner'],
  'POST /api/notifications/:id/approve': ['planner'],
  'GET /api/family/profile': ['family'],
  'POST /api/family/consent': ['family'],
  'GET /api/family/phone': ['family'],
  'POST /api/family/phone/request-code': ['family'],
  'POST /api/family/phone/confirm': ['family'],
  'DELETE /api/family/phone': ['family'],
};

export interface ReplayState {
  role: TestRole;
  calls: { method: string; path: string; body?: unknown }[];
  notifications: unknown[];
  family: typeof familyProfile;
  /** Verified number (masked) and pending code, as the simulation-mode API returns them. */
  phone: { masked: string; verifiedAt: string } | null;
  pendingPhone: { masked: string; expiresAt: string } | null;
}

/** The replayed API always issues this code (simulation mode shows it on screen). */
export const REPLAY_PHONE_CODE = '123456';

export const createReplayState = (role: TestRole): ReplayState => ({
  role,
  calls: [],
  notifications: [],
  family: structuredClone(familyProfile),
  phone: null,
  pendingPhone: null,
});

const phoneStatus = (state: ReplayState) => ({
  mode: 'simulation' as const,
  phone: state.phone,
  pending: state.pendingPhone,
});

export interface Replayed {
  status: number;
  body?: unknown;
}

const err = (status: number, code: string, message: string): Replayed => ({
  status,
  body: { code, message },
});

export function replay(state: ReplayState, method: string, url: URL, body: unknown): Replayed {
  const path = url.pathname;
  state.calls.push({ method, path, body });
  const key = `${method} ${path
    .replace(/\/notifications\/[^/]+\/approve$/, '/notifications/:id/approve')
    .replace(/\/properties\/[^/]+\/simulation$/, '/properties/:id/simulation')}`;

  if (key === 'POST /api/auth/sign-in/email') {
    const email = (body as { email?: string } | undefined)?.email;
    const role = (Object.keys(ME) as Exclude<TestRole, null>[]).find((r) => ME[r].email === email);
    if (!role) return err(401, 'UNAUTHORIZED', 'Credenciales inválidas');
    state.role = role;
    return { status: 200, body: { user: ME[role] } };
  }
  if (key === 'POST /api/auth/sign-out') {
    state.role = null;
    return { status: 200, body: { success: true } };
  }
  if (key === 'GET /api/config') return { status: 200, body: config };
  if (key === 'GET /api/public/aggregates')
    return {
      status: 200,
      body: url.searchParams.get('territorialLevel') === 'neighborhood' ? publicNeighborhood : publicZone,
    };
  if (key === 'GET /api/me')
    return state.role ? { status: 200, body: ME[state.role] } : err(401, 'UNAUTHORIZED', 'Sin sesión');
  if (!state.role) return err(401, 'UNAUTHORIZED', 'Sin sesión');
  const allowed = ROLES[key];
  if (allowed && !allowed.includes(state.role)) return err(403, 'FORBIDDEN', 'Rol no permitido');

  switch (key) {
    case 'GET /api/admin/kpis':
      return { status: 200, body: adminKpis };
    case 'GET /api/ingestions':
      return { status: 200, body: ingestions };
    case 'GET /api/indicators':
      return { status: 200, body: indicators };
    case 'GET /api/properties':
      return { status: 200, body: properties };
    case 'GET /api/properties/INM-00473':
      return { status: 200, body: propertyInm00473 };
    case 'POST /api/properties/:id/simulation':
      return { status: 200, body: propertySimulation };
    case 'GET /api/zones':
      return { status: 200, body: zones };
    case 'GET /api/plan':
      return { status: 200, body: plan };
    case 'GET /api/plan/summary':
      return { status: 200, body: planSummary };
    case 'GET /api/plan/ZI-05':
      return { status: 200, body: planZi05 };
    case 'POST /api/simulations':
      return { status: 200, body: planSimulation };
    case 'GET /api/alerts':
      return { status: 200, body: alerts };
    case 'GET /api/notifications':
      return { status: 200, body: state.notifications };
    case 'POST /api/notifications':
      state.notifications = [notificationDraft];
      return { status: 201, body: notificationDraft };
    case 'POST /api/notifications/:id/approve':
      state.notifications = [notificationApproved];
      return { status: 202, body: notificationApproved };
    case 'GET /api/field/assignment':
      return { status: 200, body: { zoneId: null } };
    case 'GET /api/visits':
      return err(403, 'FORBIDDEN', 'La cuenta de campo no tiene zona asignada');
    case 'GET /api/family/profile':
      return { status: 200, body: state.family };
    case 'POST /api/family/consent': {
      const b = body as { channel: 'sms' | 'whatsapp'; accepted: boolean };
      const others = state.family.consents.filter((c) => c.channel !== b.channel);
      state.family = { ...state.family, consents: [...others, { channel: b.channel, accepted: b.accepted }] };
      return { status: 200, body: state.family };
    }
    case 'GET /api/family/phone':
      return { status: 200, body: phoneStatus(state) };
    case 'POST /api/family/phone/request-code': {
      const digits = String((body as { phone?: string }).phone ?? '').replace(/\D/g, '');
      if (!/^(57)?3\d{9}$/.test(digits))
        return err(
          400,
          'VALIDATION_ERROR',
          'Escriba un celular colombiano de 10 dígitos, por ejemplo 300 123 4567',
        );
      const masked = `+57 *** *** ${digits.slice(-4)}`;
      const expiresAt = new Date(Date.now() + 600_000).toISOString();
      state.pendingPhone = { masked, expiresAt };
      return { status: 200, body: { masked, expiresAt, mode: 'simulation', demoCode: REPLAY_PHONE_CODE } };
    }
    case 'POST /api/family/phone/confirm':
      if (!state.pendingPhone || (body as { code?: string }).code !== REPLAY_PHONE_CODE)
        return err(400, 'CODE_INVALID', 'Código incorrecto. Le quedan 4 intentos.');
      state.phone = { masked: state.pendingPhone.masked, verifiedAt: new Date().toISOString() };
      state.pendingPhone = null;
      return { status: 200, body: phoneStatus(state) };
    case 'DELETE /api/family/phone':
      state.phone = null;
      state.pendingPhone = null;
      return { status: 200, body: phoneStatus(state) };
    default:
      return err(404, 'NOT_FOUND', `Sin respuesta grabada para ${key}`);
  }
}
