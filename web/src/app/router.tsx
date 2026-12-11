import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Link,
  Outlet,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import { z } from 'zod';
import type { Role, Session } from '@/lib/api/types';
import { HOME_BY_ROLE, ROUTE_ROLES } from '@/lib/auth/roles';
import { ensureSession } from '@/lib/auth/session';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { LoadingState } from '@/ui/states';
import { CitizenShell, FamilyShell } from '@/features/family/FamilyShell';
import { Shell } from './Shell';
import styles from './RouteMessage.module.css';

interface RouterContext {
  queryClient: QueryClient;
}

function Message({ code, title, text }: { code: string; title: string; text: string }) {
  return (
    <main className={styles.message}>
      <div className={styles.content}>
        <span className={styles.code}>{code}</span>
        <h1>{title}</h1>
        <p>{text}</p>
        <Link to="/">Ir al inicio</Link>
      </div>
    </main>
  );
}

export const NEXT_KEY = 'prevenia:next';

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <ErrorBoundary scope="root">
      <Outlet />
    </ErrorBoundary>
  ),
  notFoundComponent: () => <Message code="404" title="Página no encontrada" text="La dirección no existe." />,
  pendingComponent: () => <LoadingState label="Cargando…" />,
});

/** Complementary guard: real authorization is the backend's (401/403). */
async function requireRole(qc: QueryClient, allowed: readonly Role[], next?: string): Promise<Session> {
  const s = await ensureSession(qc);
  if (!s) {
    // A scanned QR (e.g. /field?property=INM-1) must survive the sign-in: LoginPage reads this once.
    if (next) sessionStorage.setItem(NEXT_KEY, next);
    throw redirect({ to: '/login' });
  }
  if (!allowed.includes(s.role)) throw redirect({ to: '/403' });
  return s;
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async ({ context }) => {
    const s = await ensureSession(context.queryClient);
    throw redirect({ to: s ? HOME_BY_ROLE[s.role] : '/public' });
  },
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  component: lazyRouteComponent(() => import('@/features/auth/LoginPage')),
});

const forbiddenRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/403',
  component: () => <Message code="403" title="Sin permiso" text="Su rol no puede ver esta sección." />,
});

// Public (no session required)
const publicLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'public-layout',
  beforeLoad: async ({ context }) => ({ session: await ensureSession(context.queryClient) }),
  component: function PublicLayout() {
    const { session } = publicLayout.useRouteContext();
    // Citizens (anonymous visitors and households) get the simple layout; the team keeps its sidebar.
    if (!session || session.role === 'family') return <CitizenShell signedIn={Boolean(session)} wide />;
    return <Shell session={session} />;
  },
});
const publicRoute = createRoute({
  getParentRoute: () => publicLayout,
  path: '/public',
  component: lazyRouteComponent(() => import('@/features/public/PublicPage')),
});

// Planner (admin reads)
export const territorySearchSchema = z.object({
  level: z.enum(['low', 'medium', 'high', 'critical']).optional().catch(undefined),
  hazardType: z.enum(['flood', 'landslide', 'wildfire']).optional().catch(undefined),
  zoneId: z.string().optional().catch(undefined),
  locality: z.string().optional().catch(undefined),
  neighborhood: z.string().optional().catch(undefined),
  sel: z.string().optional().catch(undefined),
});
export type TerritorySearch = z.infer<typeof territorySearchSchema>;

const plannerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planner',
  beforeLoad: async ({ context }) => ({
    session: await requireRole(context.queryClient, ROUTE_ROLES.planner),
  }),
  component: function Planner() {
    const { session } = plannerRoute.useRouteContext();
    return <Shell session={session} />;
  },
});
const summaryRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/summary',
  component: lazyRouteComponent(() => import('@/features/plan/SummaryPage')),
});
const territoryRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/territory',
  validateSearch: territorySearchSchema,
  component: lazyRouteComponent(() => import('@/features/territory/TerritoryRoute'), 'PlannerTerritoryRoute'),
});
const planRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/plan',
  validateSearch: z.object({ zoneId: z.string().optional().catch(undefined) }),
  component: lazyRouteComponent(() => import('@/features/plan/PlanPage')),
});
const simulationRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/simulation',
  component: lazyRouteComponent(() => import('@/features/plan/SimulationPage')),
});
const indicatorsRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/indicators',
  component: lazyRouteComponent(() => import('@/features/plan/IndicatorsPage')),
});
const communicationsRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/communications',
  component: lazyRouteComponent(() => import('@/features/communications/CommunicationsPage')),
});

const reportsRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/reports',
  component: lazyRouteComponent(() => import('@/features/compliance/ReportsPage')),
});
const invitationsRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/invitations',
  component: lazyRouteComponent(() => import('@/features/qr/InvitationsPage')),
});
const fieldTeamRoute = createRoute({
  getParentRoute: () => plannerRoute,
  path: '/field-team',
  component: lazyRouteComponent(() => import('@/features/compliance/FieldTeamPage')),
});

// Admin
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: async ({ context }) => ({ session: await requireRole(context.queryClient, ROUTE_ROLES.admin) }),
  component: function Admin() {
    const { session } = adminRoute.useRouteContext();
    return <Shell session={session} />;
  },
});
const adminIndex = createRoute({
  getParentRoute: () => adminRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/admin/AdminPage')),
});
const adminIngestions = createRoute({
  getParentRoute: () => adminRoute,
  path: '/ingestions',
  validateSearch: z.object({ id: z.string().uuid().optional().catch(undefined) }),
  component: lazyRouteComponent(() => import('@/features/admin/ingestions/IngestionsPage')),
});

const adminAudit = createRoute({
  getParentRoute: () => adminRoute,
  path: '/audit',
  component: lazyRouteComponent(() => import('@/features/compliance/AuditLogPage')),
});

const adminSessions = createRoute({
  getParentRoute: () => adminRoute,
  path: '/sessions',
  component: lazyRouteComponent(() => import('@/features/sessions/ActiveSessionsPage')),
});

const adminUsers = createRoute({
  getParentRoute: () => adminRoute,
  path: '/users',
  component: lazyRouteComponent(() => import('@/features/users/UsersPage')),
});

const adminMessages = createRoute({
  getParentRoute: () => adminRoute,
  path: '/messages',
  component: lazyRouteComponent(() => import('@/features/messages/MessagesPage')),
});

// Account (any signed-in role)
const accountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/account',
  beforeLoad: async ({ context, location }) => {
    const session = await requireRole(context.queryClient, ['admin', 'planner', 'field', 'family']);
    // Households manage their devices inside their own simple layout.
    if (session.role === 'family' && location.pathname === '/account/sessions')
      throw redirect({ to: '/family/devices', replace: true });
    return { session };
  },
  component: function Account() {
    const { session } = accountRoute.useRouteContext();
    return <Shell session={session} />;
  },
});
const accountSessions = createRoute({
  getParentRoute: () => accountRoute,
  path: '/sessions',
  component: lazyRouteComponent(() => import('@/features/sessions/MySessionsPage')),
});

// Field
const fieldRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/field',
  beforeLoad: async ({ context, location }) => ({
    session: await requireRole(context.queryClient, ROUTE_ROLES.field, location.href),
  }),
  component: function Field() {
    const { session } = fieldRoute.useRouteContext();
    return <Shell session={session} />;
  },
});
const fieldIndex = createRoute({
  getParentRoute: () => fieldRoute,
  path: '/',
  // `property`: opened by scanning the QR label of a property (`/field?property=INM-00473`).
  validateSearch: z.object({ property: z.string().max(40).optional().catch(undefined) }),
  component: lazyRouteComponent(() => import('@/features/compliance/FieldVisitsPage')),
});
const fieldScan = createRoute({
  getParentRoute: () => fieldRoute,
  path: '/scan',
  component: lazyRouteComponent(() => import('@/features/qr/ScanPage')),
});
const fieldMap = createRoute({
  getParentRoute: () => fieldRoute,
  path: '/map',
  validateSearch: territorySearchSchema,
  component: lazyRouteComponent(() => import('@/features/territory/TerritoryRoute'), 'FieldTerritoryRoute'),
});

// Family
const familyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/family',
  beforeLoad: async ({ context }) => ({
    session: await requireRole(context.queryClient, ROUTE_ROLES.family),
  }),
  component: FamilyShell,
});
const familyIndex = createRoute({
  getParentRoute: () => familyRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/family/FamilyPage')),
});

const familyDevices = createRoute({
  getParentRoute: () => familyRoute,
  path: '/devices',
  component: lazyRouteComponent(() => import('@/features/family/FamilyDevicesPage')),
});

const familyInvitation = createRoute({
  getParentRoute: () => rootRoute,
  path: '/family/invitation',
  component: lazyRouteComponent(() => import('@/features/family/InvitationPage')),
});
const legacyFamily = createRoute({
  getParentRoute: () => rootRoute,
  path: '/familia',
  beforeLoad: ({ location }) => {
    const hash = location.hash;
    throw redirect({ to: hash ? '/family/invitation' : '/family', hash, replace: true });
  },
});

const legacyRoutes = [
  ['/publico', '/public'],
  ['/planificador/territorio', '/planner/territory'],
  ['/planificador/plan', '/planner/plan'],
  ['/planificador/simulacion', '/planner/simulation'],
  ['/planificador/indicadores', '/planner/indicators'],
  ['/planificador/comunicaciones', '/planner/communications'],
  ['/campo', '/field'],
  ['/campo/mapa', '/field/map'],
] as const;

const legacyMapSearch = z
  .object({
    localidad: z.string().optional().catch(undefined),
    barrio: z.string().optional().catch(undefined),
    zona: z.string().optional().catch(undefined),
    nivel: z.enum(['bajo', 'medio', 'alto', 'critico']).optional().catch(undefined),
    amenaza: z.enum(['inundacion', 'deslizamiento', 'incendio_forestal']).optional().catch(undefined),
    sel: z.string().optional().catch(undefined),
  })
  .transform(({ localidad, barrio, zona, nivel, amenaza, sel }): TerritorySearch => ({
    locality: localidad,
    neighborhood: barrio,
    zoneId: zona,
    level: nivel
      ? ({ bajo: 'low', medio: 'medium', alto: 'high', critico: 'critical' } as const)[nivel]
      : undefined,
    hazardType: amenaza
      ? ({ inundacion: 'flood', deslizamiento: 'landslide', incendio_forestal: 'wildfire' } as const)[amenaza]
      : undefined,
    sel,
  }));

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  forbiddenRoute,
  publicLayout.addChildren([publicRoute]),
  plannerRoute.addChildren([
    summaryRoute,
    territoryRoute,
    planRoute,
    simulationRoute,
    indicatorsRoute,
    communicationsRoute,
    reportsRoute,
    invitationsRoute,
    fieldTeamRoute,
  ]),
  adminRoute.addChildren([adminIndex, adminIngestions, adminSessions, adminUsers, adminMessages, adminAudit]),
  accountRoute.addChildren([accountSessions]),
  fieldRoute.addChildren([fieldIndex, fieldScan, fieldMap]),
  familyRoute.addChildren([familyIndex, familyDevices]),
  familyInvitation,
  legacyFamily,
  ...legacyRoutes.map(([path, to]) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      beforeLoad: ({ location }) => {
        const search =
          to === '/planner/territory' || to === '/field/map'
            ? legacyMapSearch.parse(location.search)
            : undefined;
        throw redirect({ to, search, replace: true });
      },
    }),
  ),
]);

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
    ...(history ? { history } : {}),
  });
}

export const routes = { territoryRoute, fieldMap, planRoute, plannerRoute };

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
