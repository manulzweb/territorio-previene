import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Alert, Button, Select, Table, type TableColumnsType } from 'antd';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { AdminDeviceSession, Role } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/labels';
import { PageHeader } from '@/ui/PageHeader';
import { QueryBoundary } from '@/ui/states';
import { describeDevice } from './device';

const roleLabel = (r: string | null) => (r ? (ROLE_LABEL[r as Role] ?? r) : '—');

/** Admin view of active sessions (listActiveSessions); admins cannot revoke another admin (403). */
export default function ActiveSessionsPage() {
  const qc = useQueryClient();
  const [userId, setUserId] = useState<string | undefined>();
  const q = useQuery(queries.activeSessions(userId));
  const [error, setError] = useState<string | null>(null);
  const done = async () => {
    setError(null);
    await qc.invalidateQueries({ queryKey: ['sessions'] });
  };
  const revokeOne = useMutation({
    mutationFn: async (sessionId: string) => {
      await api.POST('/admin/sessions/{sessionId}/revoke', { params: { path: { sessionId } } });
    },
    onSuccess: done,
    onError: (e) => setError(e.message),
  });
  const revokeUser = useMutation({
    mutationFn: async (id: string) => {
      await api.POST('/admin/users/{userId}/sessions/revoke', { params: { path: { userId: id } } });
    },
    onSuccess: done,
    onError: (e) => setError(e.message),
  });
  const users = useMemo(() => {
    const m = new Map<string, AdminDeviceSession['user']>();
    for (const s of q.data ?? []) m.set(s.user.id, s.user);
    return [...m.values()].sort((a, b) => a.email.localeCompare(b.email));
  }, [q.data]);

  const columns: TableColumnsType<AdminDeviceSession> = [
    {
      title: 'Usuario',
      key: 'user',
      render: (_, session) => (
        <>
          {session.user.email}
          <span className={`${styles.muted} ${styles.block}`}>{roleLabel(session.user.role)}</span>
        </>
      ),
    },
    {
      title: 'Dispositivo',
      key: 'device',
      render: (_, session) => (
        <>
          {describeDevice(session.userAgent)}
          <span className={`${styles.code} ${styles.block}`}>{session.ipAddress ?? 'IP desconocida'}</span>
        </>
      ),
    },
    { title: 'Última actividad', dataIndex: 'updatedAt', render: formatDateTime },
    { title: 'Expira', dataIndex: 'expiresAt', render: formatDateTime },
    {
      title: 'Acción',
      key: 'action',
      align: 'right',
      render: (_, session) => (
        <Button
          size="small"
          disabled={session.user.role === 'admin'}
          title={
            session.user.role === 'admin' ? 'No se puede cerrar la sesión de un administrador' : undefined
          }
          onClick={() => revokeOne.mutate(session.id)}
        >
          Cerrar sesión
        </Button>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Sesiones activas"
        description="Sesiones abiertas de todos los usuarios (máximo 1000, más recientes primero). Cada cierre queda auditado. No se pueden cerrar sesiones de otro administrador."
        actions={
          userId && (
            <Button danger loading={revokeUser.isPending} onClick={() => revokeUser.mutate(userId)}>
              Cerrar todas las sesiones de este usuario
            </Button>
          )
        }
      />
      <OperationsSection title="Sesiones">
        <div className={styles.filterBar}>
          <label className={styles.field} htmlFor="session-user">
            Usuario
            <Select
              id="session-user"
              value={userId ?? ''}
              onChange={(value) => setUserId(value || undefined)}
              options={[
                { value: '', label: 'Todos' },
                ...users.map((user) => ({
                  value: user.id,
                  label: `${user.email} · ${roleLabel(user.role)}`,
                })),
              ]}
            />
          </label>
        </div>
        {error && (
          <div className={styles.body}>
            <Alert type="error" showIcon title={error} />
          </div>
        )}
        <QueryBoundary query={q}>
          {(list) => (
            <Table
              rowKey="id"
              size="small"
              columns={columns}
              dataSource={list}
              pagination={false}
              scroll={{ x: 760 }}
              locale={{ emptyText: 'No hay sesiones activas' }}
            />
          )}
        </QueryBoundary>
      </OperationsSection>
    </PageContainer>
  );
}
