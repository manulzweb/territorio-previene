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
  'GET /api/family/push/status': ['family'],
  'POST /api/family/push/subscribe': ['family'],
  'POST /api/family/push/unsubscribe': ['family'],
  'POST /api/family/push/test': ['family'],
  'GET /api/family/phone': ['family'],
  'POST /api/family/phone/request-code': ['family'],
  'POST /api/family/phone/confirm': ['family'],
  'DELETE /api/family/phone': ['family'],
  'GET /api/zones/:id/invitations': ['admin', 'planner'],
  'POST /api/zones/:id/invitations': ['planner'],
  'POST /api/households/:id/invitation': ['planner'],
  'POST /api/invitations/:id/revoke': ['admin', 'planner'],
};

/** QR of the replayed invitations: a real QR of the replayed link. */
const QR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 43 43" shape-rendering="crispEdges"><path fill="#ffffff" d="M0 0h43v43H0z"/><path stroke="#000000" d="M1 1.5h7m3 0h1m2 0h2m1 0h2m1 0h1m1 0h6m3 0h3m1 0h7M1 2.5h1m5 0h1m2 0h1m5 0h1m1 0h1m2 0h2m3 0h4m1 0h1m1 0h1m1 0h1m5 0h1M1 3.5h1m1 0h3m1 0h1m1 0h6m2 0h4m1 0h2m1 0h2m1 0h2m2 0h1m2 0h1m1 0h3m1 0h1M1 4.5h1m1 0h3m1 0h1m1 0h1m1 0h1m2 0h1m1 0h2m3 0h2m2 0h1m1 0h2m2 0h1m1 0h1m1 0h1m1 0h3m1 0h1M1 5.5h1m1 0h3m1 0h1m1 0h4m2 0h1m1 0h1m1 0h2m1 0h3m1 0h1m2 0h2m1 0h2m1 0h1m1 0h3m1 0h1M1 6.5h1m5 0h1m1 0h1m3 0h1m2 0h1m2 0h1m2 0h1m2 0h6m2 0h1m1 0h1m5 0h1M1 7.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M9 8.5h1m1 0h7m2 0h4m3 0h1M1 9.5h1m1 0h5m2 0h3m3 0h3m1 0h1m5 0h3m1 0h1m4 0h5M3 10.5h1m2 0h1m2 0h1m4 0h1m1 0h1m1 0h10m1 0h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1M7 11.5h1m4 0h1m1 0h2m6 0h1m5 0h1m5 0h1m5 0h1M1 12.5h1m1 0h1m2 0h1m3 0h4m3 0h1m2 0h4m3 0h2m2 0h1m1 0h1m3 0h2M1 13.5h2m2 0h1m1 0h2m1 0h1m1 0h2m1 0h1m1 0h3m1 0h1m1 0h1m1 0h3m1 0h2m1 0h1m1 0h1m1 0h1m1 0h2M2 14.5h5m5 0h1m1 0h1m1 0h1m1 0h1m3 0h2m4 0h1m2 0h1m1 0h1m1 0h3m1 0h1m1 0h1M4 15.5h2m1 0h3m2 0h1m1 0h2m3 0h1m1 0h1m1 0h3m1 0h3m2 0h1m1 0h2m2 0h1m1 0h1M2 16.5h2m1 0h1m2 0h1m1 0h2m2 0h1m1 0h1m2 0h1m2 0h1m1 0h1m2 0h2m2 0h6M1 17.5h1m2 0h8m1 0h1m1 0h2m1 0h1m4 0h6m1 0h5m1 0h1m2 0h3M1 18.5h1m3 0h2m1 0h1m3 0h1m6 0h3m2 0h1m4 0h2m1 0h1m1 0h2m1 0h1m1 0h1m1 0h1M1 19.5h1m1 0h1m1 0h3m1 0h1m1 0h2m2 0h2m2 0h1m1 0h1m1 0h1m1 0h1m2 0h3m2 0h1m3 0h1M2 20.5h2m1 0h2m2 0h2m1 0h2m1 0h2m3 0h2m3 0h1m1 0h1m1 0h4m1 0h2m1 0h2m1 0h1M3 21.5h3m1 0h1m1 0h2m1 0h1m2 0h1m3 0h1m2 0h3m3 0h1m10 0h1m1 0h1M1 22.5h1m4 0h1m2 0h1m3 0h6m1 0h3m1 0h1m2 0h1m3 0h7m2 0h2M6 23.5h2m5 0h4m4 0h1m1 0h1m2 0h1m1 0h1m1 0h2m2 0h1m1 0h2M1 24.5h3m1 0h1m2 0h2m2 0h2m1 0h3m2 0h4m1 0h1m1 0h1m1 0h1m3 0h3m1 0h2m2 0h1M1 25.5h2m3 0h3m1 0h1m1 0h3m2 0h2m1 0h1m3 0h1m1 0h2m2 0h1m3 0h1m4 0h1M2 26.5h4m3 0h2m4 0h3m1 0h9m1 0h10m1 0h2M2 27.5h2m2 0h2m1 0h1m1 0h1m1 0h2m1 0h1m2 0h1m1 0h3m1 0h4m2 0h1m1 0h2m1 0h2M1 28.5h1m2 0h1m3 0h2m2 0h2m2 0h2m1 0h4m1 0h2m2 0h2m2 0h4m1 0h2M1 29.5h1m1 0h3m1 0h5m1 0h1m1 0h6m2 0h2m1 0h2m2 0h1m1 0h1m5 0h4M1 30.5h1m1 0h1m1 0h2m1 0h4m1 0h1m1 0h2m4 0h2m2 0h1m1 0h3m1 0h1m2 0h6m1 0h1M1 31.5h1m2 0h1m2 0h3m1 0h3m1 0h1m1 0h1m2 0h1m5 0h2m7 0h6M1 32.5h1m3 0h1m2 0h1m2 0h3m2 0h1m2 0h4m2 0h1m3 0h1m1 0h2m2 0h1m2 0h1M1 33.5h1m1 0h6m1 0h2m1 0h2m2 0h5m4 0h1m2 0h3m1 0h5m1 0h2M9 34.5h6m1 0h3m1 0h1m1 0h1m1 0h3m4 0h1m1 0h1m3 0h1m2 0h2M1 35.5h7m4 0h1m2 0h4m2 0h2m3 0h4m1 0h3m1 0h1m1 0h2M1 36.5h1m5 0h1m1 0h1m3 0h1m1 0h1m2 0h2m1 0h3m2 0h1m1 0h2m2 0h2m3 0h1M1 37.5h1m1 0h3m1 0h1m1 0h2m2 0h1m6 0h1m1 0h1m1 0h2m1 0h1m3 0h1m1 0h9M1 38.5h1m1 0h3m1 0h1m1 0h1m1 0h1m1 0h1m2 0h1m1 0h7m4 0h1m2 0h1m1 0h1m1 0h1m1 0h1M1 39.5h1m1 0h3m1 0h1m1 0h2m4 0h1m1 0h1m1 0h1m1 0h1m3 0h1m1 0h3m1 0h7m1 0h1M1 40.5h1m5 0h1m2 0h6m3 0h1m2 0h3m4 0h1m2 0h4m1 0h1m2 0h1M1 41.5h7m1 0h1m1 0h1m1 0h2m1 0h1m2 0h2m5 0h1m3 0h1m1 0h1m3 0h4"/></svg>\n';
const INVITATION_TOKEN = '0198a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b';

export interface InvitationRow {
  householdId: string;
  propertyId: string;
  neighborhood: string;
  approxAddress: string;
  invitation: null | {
    id: string;
    status: 'active' | 'used' | 'expired' | 'revoked';
    createdAt: string;
    expiresAt: string;
    usedAt: string | null;
  };
}

const invitationRows = (): InvitationRow[] => [
  {
    householdId: 'HOG-00001',
    propertyId: 'INM-00001',
    neighborhood: 'Villa Paraíso',
    approxAddress: 'Cra 12 # 4',
    invitation: null,
  },
  {
    householdId: 'HOG-00002',
    propertyId: 'INM-00002',
    neighborhood: 'El Porvenir',
    approxAddress: 'Cl 8 # 3',
    invitation: {
      id: '5b6f4c1e-0000-4000-8000-000000000001',
      status: 'used',
      createdAt: '2026-12-01T15:00:00.000Z',
      expiresAt: '2026-12-08T15:00:00.000Z',
      usedAt: '2026-12-02T15:00:00.000Z',
    },
  },
  {
    householdId: 'HOG-00003',
    propertyId: 'INM-00003',
    neighborhood: 'El Porvenir',
    approxAddress: 'Cl 9 # 3',
    invitation: {
      id: '5b6f4c1e-0000-4000-8000-000000000002',
      status: 'expired',
      createdAt: '2026-11-01T15:00:00.000Z',
      expiresAt: '2026-11-08T15:00:00.000Z',
      usedAt: null,
    },
  },
];

export interface ReplayState {
  role: TestRole;
  calls: { method: string; path: string; body?: unknown }[];
  notifications: unknown[];
  family: typeof familyProfile;
  /** Verified number (masked) and pending code, as the simulation-mode API returns them. */
  phone: { masked: string; verifiedAt: string } | null;
  pendingPhone: { masked: string; expiresAt: string } | null;
  /** Demo push devices of the household (the replayed server runs in simulation: no VAPID key). */
  pushDevices: number;
  invitations: InvitationRow[];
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
  pushDevices: 0,
  invitations: invitationRows(),
});

const pushStatus = (state: ReplayState) => ({
  mode: 'simulation' as const,
  publicKey: null,
  enabled: state.pushDevices > 0,
  devices: state.pushDevices,
});

const phoneStatus = (state: ReplayState) => ({
  mode: 'simulation' as const,
  channels: ['sms', 'whatsapp'] as const,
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
    .replace(/\/properties\/[^/]+\/simulation$/, '/properties/:id/simulation')
    .replace(/\/zones\/[^/]+\/invitations$/, '/zones/:id/invitations')
    .replace(/\/households\/[^/]+\/invitation$/, '/households/:id/invitation')
    .replace(/\/invitations\/[^/]+\/revoke$/, '/invitations/:id/revoke')
    .replace(/\/invitations\/[^/]+\/status$/, '/invitations/:token/status')
    .replace(/\/invitations\/[^/]+\/signup$/, '/invitations/:token/signup')}`;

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
  if (key === 'GET /api/invitations/:token/status') {
    const valid = path.includes(INVITATION_TOKEN);
    return {
      status: 200,
      body: valid
        ? { valid, neighborhood: 'Villa Paraíso', expiresAt: '2026-12-17T15:00:00.000Z' }
        : { valid },
    };
  }
  if (key === 'POST /api/invitations/:token/signup') {
    if (!path.includes(INVITATION_TOKEN))
      return err(410, 'INVITATION_EXPIRED', 'Enlace de familia inválido o agotado');
    return {
      status: 201,
      body: { id: 'fam-1', email: (body as { email: string }).email, role: 'family', zoneId: null },
    };
  }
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
    case 'GET /api/zones/:id/invitations': {
      const summary = { none: 0, active: 0, used: 0, expired: 0, revoked: 0 };
      for (const r of state.invitations) summary[r.invitation?.status ?? 'none'] += 1;
      return { status: 200, body: { zoneId: path.split('/')[3], summary, items: state.invitations } };
    }
    case 'POST /api/households/:id/invitation': {
      const row = state.invitations.find((r) => r.householdId === path.split('/')[3]);
      if (!row) return err(404, 'NOT_FOUND', 'Hogar no disponible');
      const id = `5b6f4c1e-0000-4000-8000-0000000001${String(state.invitations.indexOf(row)).padStart(2, '0')}`;
      row.invitation = {
        id,
        status: 'active',
        createdAt: '2026-12-10T15:00:00.000Z',
        expiresAt: '2026-12-17T15:00:00.000Z',
        usedAt: null,
      };
      return {
        status: 201,
        body: {
          id,
          householdId: row.householdId,
          propertyId: row.propertyId,
          neighborhood: row.neighborhood,
          approxAddress: row.approxAddress,
          url: `http://localhost:5173/family/invitation#invitation=${INVITATION_TOKEN}`,
          qrSvg: QR_SVG,
          expiresAt: row.invitation.expiresAt,
        },
      };
    }
    case 'POST /api/zones/:id/invitations': {
      const ids = (body as { householdIds: string[] }).householdIds;
      const cards = state.invitations
        .filter((r) => ids.includes(r.householdId))
        .map((row) => {
          const id = `5b6f4c1e-0000-4000-8000-0000000002${String(state.invitations.indexOf(row)).padStart(2, '0')}`;
          row.invitation = {
            id,
            status: 'active',
            createdAt: '2026-12-10T15:00:00.000Z',
            expiresAt: '2026-12-17T15:00:00.000Z',
            usedAt: null,
          };
          return {
            id,
            householdId: row.householdId,
            propertyId: row.propertyId,
            neighborhood: row.neighborhood,
            approxAddress: row.approxAddress,
            url: `http://localhost:5173/family/invitation#invitation=${INVITATION_TOKEN}`,
            qrSvg: QR_SVG,
            expiresAt: row.invitation.expiresAt,
          };
        });
      return { status: 201, body: { zoneId: path.split('/')[3], cards } };
    }
    case 'POST /api/invitations/:id/revoke': {
      const id = path.split('/')[3];
      const row = state.invitations.find((r) => r.invitation?.id === id && r.invitation?.status === 'active');
      if (!row?.invitation) return err(404, 'NOT_FOUND', 'La invitación no está vigente');
      row.invitation.status = 'revoked';
      return { status: 200, body: { id, status: 'revoked' } };
    }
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
    case 'GET /api/family/push/status':
      return { status: 200, body: pushStatus(state) };
    case 'POST /api/family/push/subscribe':
      state.pushDevices += 1;
      return { status: 201, body: { enabled: true, devices: state.pushDevices } };
    case 'POST /api/family/push/unsubscribe':
      state.pushDevices = 0;
      return { status: 201, body: { enabled: false, devices: 0 } };
    case 'POST /api/family/push/test':
      if (!state.pushDevices) return err(409, 'CONFLICT', 'Primero active los avisos en este celular');
      return {
        status: 201,
        body: {
          sent: state.pushDevices,
          simulated: true,
          notification: {
            title: 'PrevIA · Aviso de prueba',
            body: 'Así le llegarán los avisos de lluvia a este celular. No tiene que hacer nada.',
            url: '/family',
          },
        },
      };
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
