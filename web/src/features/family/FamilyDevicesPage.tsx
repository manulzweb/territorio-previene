import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Alert } from 'antd';
import { useState } from 'react';
import { formatDateTime } from '@/config/format';
import { api } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { sessionQuery } from '@/lib/auth/session';
import { describeDevice } from '@/features/sessions/device';
import { CitizenError, CitizenLoading } from './CitizenState';
import styles from './FamilyPage.module.css';

/**
 * "Mis dispositivos" for households: where the account is open, in plain words
 * (no IP addresses, expiry dates or cache notes), and one button to close it everywhere.
 */
export default function FamilyDevicesPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery(queries.mySessions());
  const [confirming, setConfirming] = useState(false);
  const revokeAll = useMutation({
    mutationFn: async () => {
      await api.POST('/me/sessions/revoke-all');
    },
    onSuccess: async () => {
      qc.clear();
      qc.setQueryData(sessionQuery.queryKey, null);
      await navigate({ to: '/login' });
    },
  });

  return (
    <article aria-labelledby="devices-title" className={styles.profile}>
      <header className={styles.intro}>
        <h1 id="devices-title">Mis dispositivos</h1>
        <p>Celulares y computadores donde su cuenta está abierta.</p>
      </header>

      <section aria-label="Dispositivos" className={styles.card}>
        {q.isPending ? (
          <CitizenLoading label="Buscando sus dispositivos…" />
        ) : q.error || !q.data ? (
          <CitizenError
            error={q.error}
            onRetry={() => void q.refetch()}
            emergency={false}
            notFound={{
              title: 'No pudimos ver sus dispositivos',
              text: 'Intente de nuevo más tarde.',
            }}
          />
        ) : (
          <ul className={styles.contacts}>
            {q.data.map((session) => (
              <li key={session.id}>
                <span>
                  <strong>{describeDevice(session.userAgent)}</strong>
                  <br />
                  <span className={styles.muted}>Último uso: {formatDateTime(session.updatedAt)}</span>
                </span>
                {session.current && <span className={styles.badge}>Este dispositivo</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="devices-close" className={styles.card}>
        <h2 id="devices-close">¿No reconoce alguno?</h2>
        <p className={styles.muted}>
          Cierre su cuenta en todos los dispositivos, incluido este. Después vuelva a entrar con su correo y
          contraseña.
        </p>
        {confirming ? (
          <div className={styles.confirm} role="group" aria-label="Confirmar cierre">
            <p>¿Seguro? Tendrá que volver a iniciar sesión.</p>
            <div>
              <button
                type="button"
                className={styles.danger}
                disabled={revokeAll.isPending}
                onClick={() => revokeAll.mutate()}
              >
                {revokeAll.isPending ? 'Cerrando…' : 'Sí, cerrar en todos'}
              </button>
              <button type="button" className={styles.print} onClick={() => setConfirming(false)}>
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={styles.danger} onClick={() => setConfirming(true)}>
            Cerrar en todos los dispositivos
          </button>
        )}
        {revokeAll.error && (
          <Alert type="error" showIcon title="No pudimos cerrar las sesiones. Intente de nuevo." />
        )}
      </section>

      <Link to="/family" className={styles.back}>
        Volver a mi vivienda
      </Link>
    </article>
  );
}
