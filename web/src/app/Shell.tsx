import { LogoutOutlined, MenuOutlined, RightOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useLocation, useNavigate } from '@tanstack/react-router';
import { Button, Drawer } from 'antd';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoMark } from '@/brand/Logo';
import { queries } from '@/lib/api/queries';
import type { Role, Session } from '@/lib/api/types';
import { signOut, sessionQuery } from '@/lib/auth/session';
import { ROLE_LABEL } from '@/lib/labels';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import { navFor } from './nav';
import styles from './Shell.module.css';

export function Brand({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  return (
    <Link to="/" className={styles.brand} data-tone={tone} aria-label="PrevIA, inicio">
      <LogoMark size={36} />
      <span className={styles.brandText}>
        <strong>
          Prev<span>IA</span>
        </strong>
        <span>Territorio Previene</span>
      </span>
    </Link>
  );
}

function ModeBadge() {
  const { data } = useQuery(queries.config());
  if (!data) return null;

  return (
    <span className={styles.mode} data-mode={data.appMode}>
      <span>{data.appMode === 'simulation' ? 'Modo simulación' : 'Producción'}</span>
      {data.methodId && <span className={styles.method}>{data.methodId}</span>}
    </span>
  );
}

const WORKSPACE: Record<Role, string> = {
  admin: 'Administración',
  planner: 'Planeación territorial',
  field: 'Operaciones de campo',
  family: 'Prevención familiar',
  public: 'Consulta pública',
};

const NAV_GROUPS = [
  { label: 'Operación', match: (to: string) => to.startsWith('/admin') },
  { label: 'Planeación', match: (to: string) => to.startsWith('/planner') },
  { label: 'Trabajo en campo', match: (to: string) => to.startsWith('/field') },
  { label: 'Hogar', match: (to: string) => to === '/family' },
  { label: 'Servicios', match: (to: string) => to.startsWith('/account') || to === '/public' },
];

function Navigation({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const items = navFor(role);
  return (
    <nav aria-label="Secciones" className={styles.navigation}>
      {NAV_GROUPS.map(({ label, match }) => {
        const group = items.filter(({ to }) => match(to));
        if (!group.length) return null;
        return (
          <div key={label} className={styles.navGroup}>
            <p className={styles.navGroupTitle}>{label}</p>
            <ul>
              {group.map(({ to, label }) => (
                <li key={to}>
                  <Link
                    to={to}
                    activeOptions={{ exact: to === '/field' || to === '/admin' }}
                    className={styles.navLink}
                    onClick={onNavigate}
                  >
                    <span>{label}</span>
                    <RightOutlined aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function UserMenu({ session }: { session: Session | null | undefined }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [isSigningOut, setSigningOut] = useState(false);
  const [error, setError] = useState(false);

  if (!session) {
    return (
      <Link to="/login" className={styles.loginLink}>
        Iniciar sesión
      </Link>
    );
  }

  async function leave() {
    setSigningOut(true);
    setError(false);
    try {
      await signOut();
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/login' });
    } catch {
      setError(true);
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.user}>
      <div className={styles.userDetails}>
        <strong title={session.email}>{session.email}</strong>
        <span>{ROLE_LABEL[session.role]}</span>
      </div>
      <Button
        type="text"
        icon={<LogoutOutlined aria-hidden />}
        loading={isSigningOut}
        onClick={() => void leave()}
        aria-label="Salir"
        className={styles.logout}
      >
        <span className={styles.logoutLabel}>Salir</span>
      </Button>
      {error && (
        <p className={styles.logoutError} role="alert">
          No se pudo cerrar la sesión.
        </p>
      )}
    </div>
  );
}

export function Shell({ session, fullBleed }: { session: Session | null | undefined; fullBleed?: boolean }) {
  const role = session?.role ?? 'public';
  const showNav = navFor(role).length > 1;
  const pathname = useLocation({ select: (location) => location.pathname });
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const mobileTitle = useRef<HTMLHeadingElement>(null);
  const [wide, setWide] = useState(() => window.matchMedia?.('(min-width: 62rem)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(min-width: 62rem)');
    if (!media) return;
    const onChange = (event: MediaQueryListEvent) => setWide(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const menuOpen = !wide && menuPath === pathname;

  return (
    <div className={styles.shell} data-role={role}>
      <a href="#main" className={styles.skipLink}>
        Saltar al contenido
      </a>
      <header className={`${styles.header} no-print`}>
        <div className={styles.identity}>
          {showNav && (
            <div className={styles.menuTrigger}>
              <Button
                type="text"
                icon={<MenuOutlined aria-hidden />}
                aria-label="Abrir navegación"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                onClick={() => setMenuPath(pathname)}
              />
            </div>
          )}
          <Brand />
        </div>
        <div className={styles.headerStatus}>
          <ModeBadge />
        </div>
        <UserMenu session={session} />
      </header>
      <div className={styles.frame}>
        {showNav && (
          <aside className={`${styles.sidebar} no-print`}>
            <p className={styles.workspaceTitle}>{WORKSPACE[role]}</p>
            <Navigation role={role} />
          </aside>
        )}
        {/* The inner scroll region needs a tab stop for keyboard scrolling. */}
        <main id="main" tabIndex={fullBleed ? -1 : 0} className={fullBleed ? styles.fullBleed : styles.main}>
          <ErrorBoundary scope="page">
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      {showNav && (
        <Drawer
          title={
            <h2 ref={mobileTitle} tabIndex={-1}>
              {WORKSPACE[role]}
            </h2>
          }
          destroyOnHidden
          afterOpenChange={(open) => {
            if (open) mobileTitle.current?.focus({ preventScroll: true });
          }}
          placement="left"
          size="min(20rem, 100vw)"
          open={menuOpen}
          onClose={() => setMenuPath(null)}
        >
          <Navigation role={role} onNavigate={() => setMenuPath(null)} />
        </Drawer>
      )}
    </div>
  );
}

export function PageContainer({ children }: { children: ReactNode }) {
  return <div className={styles.page}>{children}</div>;
}
