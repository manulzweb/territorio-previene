import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Brand } from '@/app/Shell';
import { queries } from '@/lib/api/queries';
import { signOut, sessionQuery } from '@/lib/auth/session';
import { ErrorBoundary } from '@/ui/ErrorBoundary';
import styles from './FamilyShell.module.css';

/**
 * Layout for households: a phone-first page for any citizen, without the team's sidebar,
 * method ids or technical badges.
 */
export function FamilyShell() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const config = useQuery(queries.config());
  const [leaving, setLeaving] = useState(false);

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
    <div className={styles.shell}>
      <a href="#main" className={styles.skipLink}>
        Saltar al contenido
      </a>
      <header className={`${styles.header} no-print`}>
        <Brand />
        <button type="button" className={styles.leave} onClick={() => void leave()} disabled={leaving}>
          {leaving ? 'Saliendo…' : 'Salir'}
        </button>
      </header>
      <main id="main" className={styles.main}>
        <ErrorBoundary scope="page">
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className={`${styles.footer} no-print`}>
        {config.data?.appMode === 'simulation' && (
          <p>Versión de demostración: los datos de esta ficha son ficticios.</p>
        )}
        <nav aria-label="Otros enlaces">
          <Link to="/public">Riesgo en mi ciudad</Link>
          <Link to="/account/sessions">Dónde tengo la sesión abierta</Link>
        </nav>
      </footer>
    </div>
  );
}
