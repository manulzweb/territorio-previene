import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert, Button, Modal, Tag } from 'antd';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { sessionQuery } from '@/lib/auth/session';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { describeDevice } from './device';

/** "Mis sesiones": active devices of the current user and log out everywhere (revokeAllMySessions). */
export default function MySessionsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery(queries.mySessions());
  const [confirm, setConfirm] = useState(false);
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
    <PageContainer>
      <PageHeader
        title="Mis sesiones"
        description="Dispositivos donde su cuenta tiene una sesión abierta. Si no reconoce alguno, cierre sesión en todos los dispositivos."
        actions={
          <Button danger onClick={() => setConfirm(true)}>
            Cerrar sesión en todos los dispositivos
          </Button>
        }
      />
      <OperationsSection title="Sesiones activas">
        <QueryBoundary query={q}>
          {(list) =>
            list.length ? (
              <ul className={styles.rows}>
                {list.map((session) => (
                  <li key={session.id} className={styles.rowHeader}>
                    <div>
                      <h3>{describeDevice(session.userAgent)}</h3>
                      <p className={styles.muted}>
                        IP {session.ipAddress ?? 'desconocida'} · iniciada {formatDateTime(session.createdAt)}
                      </p>
                    </div>
                    {session.current && <Tag color="processing">Este dispositivo</Tag>}
                    <dl className={styles.details}>
                      <dt>Última actividad</dt>
                      <dd>{formatDateTime(session.updatedAt)}</dd>
                      <dt>Expira</dt>
                      <dd>{formatDateTime(session.expiresAt)}</dd>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No hay sesiones activas" />
            )
          }
        </QueryBoundary>
      </OperationsSection>
      <p className={styles.muted}>
        Un dispositivo cerrado deja de funcionar en el servidor de inmediato; puede tardar hasta 5 minutos en
        notarlo por la caché de la sesión.
      </p>
      <Modal
        open={confirm}
        onCancel={() => setConfirm(false)}
        title="Cerrar sesión en todos los dispositivos"
        footer={
          <>
            <Button onClick={() => setConfirm(false)}>Cancelar</Button>
            <Button danger loading={revokeAll.isPending} onClick={() => revokeAll.mutate()}>
              Cerrar todas
            </Button>
          </>
        }
      >
        <p>Se cerrarán todas sus sesiones, incluida esta. Tendrá que volver a iniciar sesión.</p>
        {revokeAll.error && <Alert type="error" showIcon title={revokeAll.error.message} />}
      </Modal>
    </PageContainer>
  );
}
