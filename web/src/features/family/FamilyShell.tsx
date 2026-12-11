import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Brand } from '@/app/Shell';
import { queries } from '@/lib/api/queries';
import { signOut, sessionQuery } from '@/lib/auth/session';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import styles from './FamilyShell.module.css';

/**
 * Layout for citizens (households and anonymous visitors): a phone-first page without the team's
 * sidebar, method ids or technical badges. `wide` lets the public map use the whole screen.
 */
export function CitizenShell({ signedIn, wide = false }: { signedIn: boolean; wide?: boolean }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const config = useQuery(queries.config());
  const [leaving, setLeaving] = useState(false);
  const demo = config.data?.appMode === 'simulation';

  async function leave() {
    setLeaving(true);
    try {
      await signOut();
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/login' });
    } finally {
      setLeaving(false);
    }
  }

  return (
    <div className={styles.shell} data-wide={wide || undefined}>
      <a href="#main" className={styles.skipLink}>
        Saltar al contenido
      </a>
      <header className={`${styles.header} no-print`}>
        <Brand tone="dark" />
        <div className={styles.headerActions}>
          {wide && demo && <span className={styles.demo}>Versión de demostración</span>}
          {signedIn ? (
            <button type="button" className={styles.leave} onClick={() => void leave()} disabled={leaving}>
              {leaving ? 'Saliendo…' : 'Salir'}
            </button>
          ) : (
            <Link to="/login" className={styles.leave}>
              Iniciar sesión
            </Link>
          )}
        </div>
      </header>
      <main id="main" className={styles.main}>
        <ErrorBoundary scope="page">
          <Outlet />
        </ErrorBoundary>
      </main>
      {!wide && (
        <footer className={`${styles.footer} no-print`}>
          {demo && <p>Versión de demostración: los datos de esta página son ficticios.</p>}
          {signedIn && (
            <nav aria-label="Otros enlaces">
              <Link to="/family">Mi vivienda</Link>
              <Link to="/public">Riesgo en mi ciudad</Link>
              <Link to="/family/devices">Mis dispositivos</Link>
            </nav>
          )}
        </footer>
      )}
    </div>
  );
}

export function FamilyShell() {
  return <CitizenShell signedIn />;
}
