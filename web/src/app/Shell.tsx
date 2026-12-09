import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { queries } from '@/lib/api/queries';
import type { Session } from '@/lib/api/types';
import { signOut, sessionQuery } from '@/lib/auth/session';
import { ROLE_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { navFor } from './nav';

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="PrevIA, inicio">
      <span className="relative grid size-7 place-items-center rounded-md border border-accent-500/50 bg-accent-500/10">
        <span className="size-2 rotate-45 border border-accent-300" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tracking-tight text-ink-100">PrevIA</span>
        <span className="block text-[10px] tracking-[0.18em] text-ink-400 uppercase">
          Territorio Previene
        </span>
      </span>
    </Link>
  );
}

function ModeBadge() {
  const { data } = useQuery(queries.config());
  if (!data) return null;
  const simulation = data.appMode === 'simulation';
  return (
    <span className="inline-flex items-center gap-2 rounded-md border border-ink-600 bg-ink-850 px-2 py-1 font-mono text-[10px] tracking-wider text-ink-300 uppercase">
      <span
        className={`size-1.5 rounded-full ${simulation ? 'bg-amber-300' : 'bg-emerald-400'}`}
        aria-hidden
      />
      {simulation ? 'Modo simulación' : 'Producción'}
      {data.methodId && <span className="text-ink-400">· {data.methodId}</span>}
    </span>
  );
}

function UserMenu({ session }: { session: Session | null | undefined }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!session)
    return (
      <Link to="/login" className="text-sm text-accent-300 hover:text-accent-300/80">
        Iniciar sesión
      </Link>
    );
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right leading-tight sm:block">
        <p className="text-xs text-ink-100">{session.email}</p>
        <p className="text-[11px] text-ink-400">{ROLE_LABEL[session.role]}</p>
      </div>
      <Button
        size="sm"
        variant="ghost"
        onClick={async () => {
          await signOut();
          qc.clear();
          qc.setQueryData(sessionQuery.queryKey, null);
          await navigate({ to: '/login' });
        }}
      >
        Salir
      </Button>
    </div>
  );
}

/** Application frame: top bar, role navigation (sidebar on desktop, scrollable tabs on mobile) and content. */
export function Shell({ session, fullBleed }: { session: Session | null | undefined; fullBleed?: boolean }) {
  const items = navFor(session?.role ?? 'public');
  const showNav = items.length > 1;
  return (
    <div className="grid-bg flex h-full flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-ink-800 focus:px-3 focus:py-2"
      >
        Saltar al contenido
      </a>
      <header className="no-print flex h-14 shrink-0 items-center justify-between gap-4 border-b border-ink-700/80 bg-ink-950/80 px-4 backdrop-blur">
        <Brand />
        <div className="flex items-center gap-3">
          <ModeBadge />
          <UserMenu session={session} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {showNav && (
          <nav
            aria-label="Secciones"
            className="no-print shrink-0 border-b border-ink-700/80 bg-ink-950/60 md:w-56 md:border-r md:border-b-0"
          >
            <ul className="flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-visible md:p-3">
              {items.map((n) => (
                <li key={n.to}>
                  <Link
                    to={n.to}
                    activeOptions={{ exact: n.to === '/field' || n.to === '/admin' }}
                    className="group flex flex-col rounded-lg border border-transparent px-3 py-2 whitespace-nowrap text-ink-300 transition-colors hover:bg-ink-850 hover:text-ink-100 data-[status=active]:border-ink-600 data-[status=active]:bg-ink-850 data-[status=active]:text-ink-100"
                  >
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <span
                        className="size-1 rounded-full bg-ink-500 group-data-[status=active]:bg-accent-400"
                        aria-hidden
                      />
                      {n.label}
                    </span>
                    <span className="hidden pl-3 text-[11px] text-ink-400 md:block">{n.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <main id="main" className={fullBleed ? 'relative min-h-0 flex-1' : 'min-h-0 flex-1 overflow-y-auto'}>
          <ErrorBoundary scope="page">
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-7xl space-y-5 p-4 md:p-6">{children}</div>;
}
