import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { AdminDeviceSession, Role } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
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

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administración"
        title="Sesiones activas"
        description="Sesiones abiertas de todos los usuarios (máximo 1000, más recientes primero). Cada cierre queda auditado. No se pueden cerrar sesiones de otro administrador."
        actions={
          userId && (
            <Button variant="danger" loading={revokeUser.isPending} onClick={() => revokeUser.mutate(userId)}>
              Cerrar todas las sesiones de este usuario
            </Button>
          )
        }
      />
      <div className="flex items-end gap-3">
        <label className="block text-xs">
          <span className="eyebrow mb-1 block">Usuario</span>
          <select
            className="field min-w-72"
            value={userId ?? ''}
            onChange={(e) => setUserId(e.target.value || undefined)}
          >
            <option value="">Todos</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} · {roleLabel(u.role)}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
      </div>
      <Panel title="Sesiones" bodyClassName="p-0">
        <QueryBoundary query={q}>
          {(list) =>
            list.length ? (
              <div className="overflow-x-auto">
                <table className={table.root}>
                  <thead>
                    <tr>
                      <th className={table.th}>Usuario</th>
                      <th className={table.th}>Dispositivo</th>
                      <th className={table.th}>Última actividad</th>
                      <th className={table.th}>Expira</th>
                      <th className={`${table.th} text-right`}>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((s) => (
                      <tr key={s.id} className={table.tr}>
                        <td className={table.td}>
                          <span className="block text-ink-100">{s.user.email}</span>
                          <span className="text-[11px] text-ink-400">{roleLabel(s.user.role)}</span>
                        </td>
                        <td className={table.td}>
                          <span className="block">{describeDevice(s.userAgent)}</span>
                          <span className="font-mono text-[11px] text-ink-400">
                            {s.ipAddress ?? 'IP desconocida'}
                          </span>
                        </td>
                        <td className={`${table.td} text-xs`}>{formatDateTime(s.updatedAt)}</td>
                        <td className={`${table.td} text-xs`}>{formatDateTime(s.expiresAt)}</td>
                        <td className={`${table.td} text-right`}>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={s.user.role === 'admin'}
                            title={
                              s.user.role === 'admin'
                                ? 'No se puede cerrar la sesión de un administrador'
                                : undefined
                            }
                            onClick={() => revokeOne.mutate(s.id)}
                          >
                            Cerrar sesión
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No hay sesiones activas" />
            )
          }
        </QueryBoundary>
      </Panel>
    </PageContainer>
  );
}
