import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Notification, NotificationChannel, RainAlert } from '@/lib/api/types';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { Dialog } from '@/ui/Dialog';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { Segmented } from '@/ui/Segmented';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';

const STATUS_LABEL: Record<Notification['status'], string> = {
  draft: 'Borrador',
  approved: 'Aprobada',
  sent_simulated: 'Enviada (simulada)',
  failed: 'Fallida',
};
const CHANNEL_LABEL: Record<NotificationChannel, string> = { sms: 'SMS', whatsapp: 'WhatsApp' };

function AlertCard({
  alert,
  canCreate,
  onPrepare,
}: {
  alert: RainAlert;
  canCreate: boolean;
  onPrepare: () => void;
}) {
  return (
    <li
      className={cx(
        'rounded-lg border p-3',
        alert.active ? 'border-risk-critical/40 bg-risk-critical/5' : 'border-ink-700 bg-ink-850/50',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium text-ink-100">
            {alert.active && (
              <span className="size-1.5 animate-pulse rounded-full bg-risk-critical" aria-hidden />
            )}
            {alert.zoneName}
          </p>
          <p className="font-mono text-[11px] text-ink-400">
            {alert.zoneId} · estación {alert.stationId}
          </p>
        </div>
        <span
          className={cx(
            'rounded px-1.5 py-0.5 text-[11px]',
            alert.active ? 'bg-risk-critical/20 text-rose-200' : 'bg-ink-700 text-ink-300',
          )}
        >
          {alert.active ? 'Activa' : 'Histórica'}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-ink-400">Pico</dt>
          <dd className="num font-mono text-ink-100">{alert.peakMmH} mm/h</dd>
        </div>
        <div>
          <dt className="text-ink-400">Umbral</dt>
          <dd className="num font-mono text-ink-100">{alert.thresholdMmH} mm/h</dd>
        </div>
        <div>
          <dt className="text-ink-400">Excedencias</dt>
          <dd className="num font-mono text-ink-100">{alert.exceedances}</dd>
        </div>
      </dl>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-ink-400">Último pico: {alert.peakAt}</span>
        {canCreate && (
          <Button size="sm" onClick={onPrepare}>
            Preparar alerta
          </Button>
        )}
      </div>
    </li>
  );
}

function NotificationWizard({
  zone,
  onClose,
}: {
  zone: { zoneId: string; zoneName: string } | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [channel, setChannel] = useState<NotificationChannel>('sms');
  const draft = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/notifications', { body: { zoneId: zone!.zoneId, channel, type: 'zone_alert' } }),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const approve = useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await api.POST('/notifications/{notificationId}/approve', {
          params: { path: { notificationId: id } },
        }),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const close = () => {
    draft.reset();
    approve.reset();
    onClose();
  };
  const n = approve.data ?? draft.data;
  return (
    <Dialog
      open={zone !== null}
      onClose={close}
      title={`Alerta preventiva · ${zone?.zoneName ?? ''}`}
      footer={
        approve.data ? (
          <Button variant="primary" onClick={close}>
            Cerrar
          </Button>
        ) : draft.data ? (
          <>
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={approve.isPending}
              onClick={() => approve.mutate(draft.data.id)}
            >
              Aprobar y enviar (simulado)
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
            <Button variant="primary" loading={draft.isPending} onClick={() => draft.mutate()}>
              Crear borrador
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {!draft.data && (
          <>
            <p>
              El motor genera el texto con una plantilla fija y lo envía solo a hogares que aceptaron avisos
              por el canal elegido.
            </p>
            <Segmented
              label="Canal"
              value={channel}
              onChange={setChannel}
              options={[
                { value: 'sms', label: 'SMS' },
                { value: 'whatsapp', label: 'WhatsApp' },
              ]}
            />
          </>
        )}
        {n && (
          <>
            <div
              aria-label="Vista previa del mensaje"
              className="rounded-lg border border-ink-600 bg-ink-950 p-3 font-mono text-xs leading-relaxed text-ink-100"
            >
              {n.message}
            </div>
            <p className="text-xs text-ink-300">
              Llega a <strong className="num text-ink-100">{formatInt(n.householdsEligible)}</strong> de{' '}
              <span className="num">{formatInt(n.householdsTotal)}</span> hogares de la zona (los que
              aceptaron {CHANNEL_LABEL[n.channel]}).
            </p>
            <ProvenanceTag provenance={n.provenance} />
          </>
        )}
        {approve.data && (
          <p className="rounded-md border border-emerald-400/40 bg-emerald-400/5 px-3 py-2 text-emerald-200">
            Envío simulado registrado. Estado: {STATUS_LABEL[approve.data.status]}.
          </p>
        )}
        {(draft.error ?? approve.error) && (
          <p role="alert" className="text-rose-300">
            {(draft.error ?? approve.error)?.message}
          </p>
        )}
      </div>
    </Dialog>
  );
}

export default function CommunicationsPage() {
  const { session } = getRouteApi('/planner').useRouteContext();
  const canCreate = session.role === 'planner';
  const alerts = useQuery(queries.alerts());
  const notifications = useQuery(queries.notifications());
  const [zone, setZone] = useState<{ zoneId: string; zoneName: string } | null>(null);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Alertas por lluvia y avisos"
        title="Alertas y comunicaciones"
        description="Alertas calculadas con la lluvia horaria de las estaciones frente al umbral de cada zona. Modo de prueba: los envíos son simulados y se marcan como PRUEBA."
      />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Panel title="Alertas por lluvia" actions={<ProvenanceTag provenance="calculated" />}>
          <QueryBoundary query={alerts}>
            {(list) =>
              list.length ? (
                <ul className="space-y-3">
                  {[...list]
                    .sort((a, b) => Number(b.active) - Number(a.active) || b.peakMmH - a.peakMmH)
                    .map((a) => (
                      <AlertCard
                        key={`${a.zoneId}-${a.stationId}`}
                        alert={a}
                        canCreate={canCreate}
                        onPrepare={() => setZone({ zoneId: a.zoneId, zoneName: a.zoneName })}
                      />
                    ))}
                </ul>
              ) : (
                <EmptyState title="Sin alertas por lluvia" />
              )
            }
          </QueryBoundary>
        </Panel>
        <Panel title="Historial de notificaciones" bodyClassName="p-0">
          <QueryBoundary query={notifications}>
            {(list) =>
              list.length ? (
                <div className="overflow-x-auto">
                  <table className={table.root}>
                    <thead>
                      <tr>
                        <th className={table.th}>Fecha</th>
                        <th className={table.th}>Zona</th>
                        <th className={table.th}>Canal</th>
                        <th className={`${table.th} text-right`}>Hogares</th>
                        <th className={table.th}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((n) => (
                        <tr key={n.id} className={table.tr}>
                          <td className={`${table.td} text-xs`}>{formatDateTime(n.createdAt)}</td>
                          <td className={table.td}>
                            <span className="block text-ink-100">{n.zoneName}</span>
                            <span className="font-mono text-[11px] text-ink-400">{n.zoneId}</span>
                          </td>
                          <td className={table.td}>{CHANNEL_LABEL[n.channel]}</td>
                          <td className={`${table.td} num text-right`}>
                            {n.householdsEligible}/{n.householdsTotal}
                          </td>
                          <td className={table.td}>{STATUS_LABEL[n.status]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="Aún no hay notificaciones">
                  {canCreate
                    ? 'Prepare una alerta desde la lista de la izquierda.'
                    : 'Solo el rol de prevención puede crear avisos.'}
                </EmptyState>
              )
            }
          </QueryBoundary>
        </Panel>
      </div>
      <NotificationWizard zone={zone} onClose={() => setZone(null)} />
    </PageContainer>
  );
}
