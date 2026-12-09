import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime } from '@/config/format';
import { api } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { sessionQuery } from '@/lib/auth/session';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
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
        eyebrow="Cuenta"
        title="Mis sesiones"
        description="Dispositivos donde su cuenta tiene una sesión abierta. Si no reconoce alguno, cierre sesión en todos los dispositivos."
        actions={
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Cerrar sesión en todos los dispositivos
          </Button>
        }
      />
      <Panel title="Sesiones activas" bodyClassName="p-0">
        <QueryBoundary query={q}>
          {(list) =>
            list.length ? (
              <ul className="divide-y divide-ink-800">
                {list.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span
                      className={`size-2 rounded-full ${s.current ? 'bg-accent-400' : 'bg-ink-500'}`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink-100">
                        {describeDevice(s.userAgent)}
                        {s.current && (
                          <span className="ml-2 rounded border border-accent-500/50 px-1.5 py-0.5 text-[11px] text-accent-300">
                            Este dispositivo
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-ink-400">
                        IP {s.ipAddress ?? 'desconocida'} · iniciada {formatDateTime(s.createdAt)}
                      </p>
                    </div>
                    <div className="text-right text-xs text-ink-300">
                      <p>Última actividad {formatDateTime(s.updatedAt)}</p>
                      <p className="text-ink-400">Expira {formatDateTime(s.expiresAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No hay sesiones activas" />
            )
          }
        </QueryBoundary>
      </Panel>
      <p className="text-xs text-ink-400">
        Un dispositivo cerrado deja de funcionar en el servidor de inmediato; puede tardar hasta 5 minutos en
        notarlo por la caché de la sesión.
      </p>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Cerrar sesión en todos los dispositivos"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Button>
            <Button variant="danger" loading={revokeAll.isPending} onClick={() => revokeAll.mutate()}>
              Cerrar todas
            </Button>
          </>
        }
      >
        <p>Se cerrarán todas sus sesiones, incluida esta. Tendrá que volver a iniciar sesión.</p>
        {revokeAll.error && (
          <p role="alert" className="mt-2 text-rose-300">
            {revokeAll.error.message}
          </p>
        )}
      </Dialog>
    </PageContainer>
  );
}
