import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { Button, Result } from 'antd';
import { lazy, Suspense } from 'react';
import { HOME_BY_ROLE, ROUTE_ROLES } from '@/features/auth/roles';
import { ensureSession } from '@/features/auth/session';
import { territorioSearchSchema } from '@/features/territorio/model/filters';
import type { Rol, Sesion } from '@/shared/api/types';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { LoadingState } from '@/shared/ui/states';
import { FIELD_NAV, SimpleShell, StaffShell } from './shells';

interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <ErrorBoundary scope="root">
      <Outlet />
    </ErrorBoundary>
  ),
  notFoundComponent: () => (
    <Result status="404" title="Página no encontrada" extra={<Button href="/">Ir al inicio</Button>} />
  ),
  pendingComponent: () => <LoadingState />,
});

/** Guarda complementaria: la autorización real es del backend (devuelve 401/403). */
async function requireRole(qc: QueryClient, allowed: readonly Rol[]): Promise<Sesion> {
  const s = await ensureSession(qc);
  if (!s) throw redirect({ to: '/login' });
  if (!allowed.includes(s.rol)) throw redirect({ to: '/403' });
  return s;
}

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: async ({ context }) => {
    const s = await ensureSession(context.queryClient);
    throw redirect({ to: s ? HOME_BY_ROLE[s.rol] : '/publico' });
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
  component: () => (
    <Result
      status="403"
      title="Sin permiso"
      subTitle="Su rol no puede ver esta sección."
      extra={<Button href="/">Ir al inicio</Button>}
    />
  ),
});

// Público (sin sesión)
const publicoLayout = createRoute({
  getParentRoute: () => rootRoute,
  id: 'publico-layout',
  beforeLoad: async ({ context }) => ({ sesion: await ensureSession(context.queryClient) }),
  component: function PublicoLayout() {
    const { sesion } = publicoLayout.useRouteContext();
    return <SimpleShell rol={sesion?.rol} email={sesion?.email} />;
  },
});
const publicoRoute = createRoute({
  getParentRoute: () => publicoLayout,
  path: '/publico',
  component: lazyRouteComponent(() => import('@/features/publico/PublicoPage')),
});

// Planificador (y admin en lectura)
const staffRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planificador',
  beforeLoad: async ({ context }) => ({
    sesion: await requireRole(context.queryClient, ROUTE_ROLES.planificador),
  }),
  component: function Staff() {
    const { sesion } = staffRoute.useRouteContext();
    return <StaffShell rol={sesion.rol} email={sesion.email} />;
  },
});
const TerritorioLazy = lazy(() =>
  import('@/features/territorio/components/TerritorioPage').then((m) => ({ default: m.TerritorioPage })),
);
const territorioRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/territorio',
  validateSearch: territorioSearchSchema,
  component: function Territorio() {
    const search = territorioRoute.useSearch();
    const navigate = territorioRoute.useNavigate();
    const { sesion } = staffRoute.useRouteContext();
    return (
      <Suspense fallback={<LoadingState />}>
        <TerritorioLazy
          search={search}
          onSearchChange={(s) => void navigate({ search: s })}
          canSimulate={sesion.rol === 'planificador'}
        />
      </Suspense>
    );
  },
});
const planRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/plan',
  component: lazyRouteComponent(() => import('@/features/plan/PlanPage')),
});
const simRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/simulacion',
  beforeLoad: async ({ context }) => {
    await requireRole(context.queryClient, ['planificador']);
  },
  component: lazyRouteComponent(() => import('@/features/plan/SimulacionPage')),
});
const comunicacionesRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/comunicaciones',
  component: lazyRouteComponent(() => import('@/features/comunicaciones/ComunicacionesPage')),
});
const reportsRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/reports',
  component: lazyRouteComponent(() => import('@/features/compliance/ReportsPage')),
});
const fieldTeamRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/field-team',
  component: lazyRouteComponent(() => import('@/features/compliance/FieldTeamPage')),
});
const indicadoresRoute = createRoute({
  getParentRoute: () => staffRoute,
  path: '/indicadores',
  component: lazyRouteComponent(() => import('@/features/plan/IndicadoresPage')),
});

// Admin
const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  beforeLoad: async ({ context }) => ({ sesion: await requireRole(context.queryClient, ROUTE_ROLES.admin) }),
  component: function Admin() {
    const { sesion } = adminRoute.useRouteContext();
    return <StaffShell rol={sesion.rol} email={sesion.email} />;
  },
});
const adminIndex = createRoute({
  getParentRoute: () => adminRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/admin/AdminDashboard')),
});
const adminAudit = createRoute({
  getParentRoute: () => adminRoute,
  path: '/audit',
  component: lazyRouteComponent(() => import('@/features/compliance/AuditLogPage')),
});

// Campo
const campoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/campo',
  beforeLoad: async ({ context }) => ({ sesion: await requireRole(context.queryClient, ROUTE_ROLES.campo) }),
  component: function Campo() {
    const { sesion } = campoRoute.useRouteContext();
    return <SimpleShell rol={sesion.rol} email={sesion.email} nav={FIELD_NAV} />;
  },
});
const campoIndex = createRoute({
  getParentRoute: () => campoRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/compliance/FieldVisitsPage')),
});
const campoMapa = createRoute({
  getParentRoute: () => campoRoute,
  path: '/mapa',
  validateSearch: territorioSearchSchema,
  component: function CampoMapa() {
    const search = campoMapa.useSearch();
    const navigate = campoMapa.useNavigate();
    return (
      <Suspense fallback={<LoadingState />}>
        <TerritorioLazy
          search={search}
          onSearchChange={(s) => void navigate({ search: s })}
          canSimulate={false}
          mapOnly
        />
      </Suspense>
    );
  },
});

// Familia
const familiaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/familia',
  beforeLoad: async ({ context }) => ({
    sesion: await requireRole(context.queryClient, ROUTE_ROLES.familia),
  }),
  component: function Familia() {
    const { sesion } = familiaRoute.useRouteContext();
    return <SimpleShell rol={sesion.rol} email={sesion.email} />;
  },
});
const familiaIndex = createRoute({
  getParentRoute: () => familiaRoute,
  path: '/',
  component: lazyRouteComponent(() => import('@/features/familia/FamiliaPage')),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  forbiddenRoute,
  publicoLayout.addChildren([publicoRoute]),
  staffRoute.addChildren([territorioRoute, planRoute, simRoute, indicadoresRoute, comunicacionesRoute, reportsRoute, fieldTeamRoute]),
  adminRoute.addChildren([adminIndex, adminAudit]),
  campoRoute.addChildren([campoIndex, campoMapa]),
  familiaRoute.addChildren([familiaIndex]),
]);

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
