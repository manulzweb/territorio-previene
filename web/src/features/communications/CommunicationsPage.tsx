import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { Alert, Button, Modal, Radio, Table, Tag, type TableColumnsType } from 'antd';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Notification, NotificationChannel, RainAlert } from '@/lib/api/types';
import { DispatchButton } from '@/features/messages/DispatchButton';
import { PageHeader } from '@/ui/PageHeader';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { EmptyState, QueryBoundary } from '@/ui/states';

const STATUS_LABEL: Record<Notification['status'], string> = {
  draft: 'Borrador',
  approved: 'Aprobada',
  sent_simulated: 'Enviada (simulada)',
  failed: 'Fallida',
};
const CHANNEL_LABEL: Record<NotificationChannel, string> = {
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  push: 'Aviso en el celular',
};

const STATUS_COLOR: Partial<Record<Notification['status'], string>> = {
  approved: 'processing',
  sent_simulated: 'success',
  failed: 'error',
};

const NOTIFICATION_COLUMNS: TableColumnsType<Notification> = [
  { title: 'Fecha', dataIndex: 'createdAt', render: formatDateTime },
  {
    title: 'Zona',
    key: 'zone',
    render: (_, notification) => (
      <>
        {notification.zoneName}
        <span className={`${styles.code} ${styles.block}`}>{notification.zoneId}</span>
      </>
    ),
  },
  { title: 'Canal', dataIndex: 'channel', render: (channel: NotificationChannel) => CHANNEL_LABEL[channel] },
  {
    title: 'Hogares',
    key: 'households',
    align: 'right',
    render: (_, notification) => `${notification.householdsEligible}/${notification.householdsTotal}`,
  },
  {
    title: 'Estado',
    dataIndex: 'status',
    render: (status: Notification['status']) => (
      <Tag color={STATUS_COLOR[status]}>{STATUS_LABEL[status]}</Tag>
    ),
  },
];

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
    <li>
      <div className={styles.rowHeader}>
        <div>
          <h3>{alert.zoneName}</h3>
          <span className={styles.muted}>Pluviómetro {alert.stationId}</span>
        </div>
        <Tag color={alert.active ? 'error' : undefined}>{alert.active ? 'Activa' : 'Histórica'}</Tag>
      </div>
      <dl className={styles.measurements}>
        <div>
          <dt>Lluvia más fuerte</dt>
          <dd>{alert.peakMmH} mm/h</dd>
        </div>
        <div>
          <dt>Límite de la zona</dt>
          <dd>{alert.thresholdMmH} mm/h</dd>
        </div>
        <div>
          <dt>Veces que lo superó</dt>
          <dd>{alert.exceedances}</dd>
        </div>
      </dl>
      <div className={styles.rowHeader}>
        <span className={styles.muted}>Lluvia más fuerte el {alert.peakAt}</span>
        {/* Only active alerts can be turned into a notice; past peaks are context. */}
        {canCreate && alert.active && (
          <Button type="primary" onClick={onPrepare}>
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
    <Modal
      focusable={{ trap: true, focusTriggerAfterClose: true }}
      open={zone !== null}
      onCancel={close}
      title={`Alerta preventiva · ${zone?.zoneName ?? ''}`}
      footer={
        approve.data ? (
          <Button type="primary" onClick={close}>
            Cerrar
          </Button>
        ) : draft.data ? (
          <>
            <Button onClick={close}>Cancelar</Button>
            <Button type="primary" loading={approve.isPending} onClick={() => approve.mutate(draft.data.id)}>
              Aprobar y enviar (simulado)
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>Cancelar</Button>
            <Button type="primary" loading={draft.isPending} onClick={() => draft.mutate()}>
              Crear borrador
            </Button>
          </>
        )
      }
    >
      <div className={styles.stack}>
        {!draft.data && (
          <>
            <p>
              El mensaje usa una plantilla fija y solo llega a los hogares que aceptaron avisos por el canal
              elegido. En el siguiente paso verá el texto y a cuántos hogares llega antes de aprobar el envío.
            </p>
            <Radio.Group
              aria-label="Canal"
              value={channel}
              onChange={(event) => setChannel(event.target.value as NotificationChannel)}
              options={[
                { value: 'sms', label: 'SMS' },
                { value: 'whatsapp', label: 'WhatsApp' },
                { value: 'push', label: 'Aviso en el celular (gratis)' },
              ]}
            />
          </>
        )}
        {n && (
          <>
            <div aria-label="Vista previa del mensaje" className={styles.preview}>
              {n.message}
            </div>
            <p className={styles.muted}>
              Llega a <strong className={styles.count}>{formatInt(n.householdsEligible)}</strong> de{' '}
              <span className={styles.count}>{formatInt(n.householdsTotal)}</span> hogares de la zona (los que
              aceptaron {CHANNEL_LABEL[n.channel]}).
            </p>
            <ProvenanceTag provenance={n.provenance} />
          </>
        )}
        {approve.data && (
          <Alert
            type="success"
            showIcon
            title={`Envío simulado registrado. Estado: ${STATUS_LABEL[approve.data.status]}.`}
          />
        )}
        {(draft.error ?? approve.error) && (
          <Alert type="error" showIcon title={(draft.error ?? approve.error)?.message} />
        )}
      </div>
    </Modal>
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
        title="Alertas por lluvia"
        description="Cuando llueve más de lo que aguanta una zona, aparece aquí una alerta. Prepare el aviso y apruébelo para que llegue a los hogares que aceptaron recibirlo. En modo de prueba los envíos son simulados y se marcan como PRUEBA."
        actions={<DispatchButton label="Enviar por la cola de mensajes" />}
      />
      <div className={styles.split}>
        <OperationsSection title="Zonas con alerta">
          <QueryBoundary query={alerts}>
            {(list) => {
              if (!list.length)
                return (
                  <EmptyState title="No hay alertas por lluvia">
                    Cuando una zona supere su límite de lluvia, la verá aquí.
                  </EmptyState>
                );
              const byPeak = [...list].sort((a, b) => b.peakMmH - a.peakMmH);
              const active = byPeak.filter((a) => a.active);
              const past = byPeak.filter((a) => !a.active);
              const card = (a: RainAlert) => (
                <AlertCard
                  key={`${a.zoneId}-${a.stationId}`}
                  alert={a}
                  canCreate={canCreate}
                  onPrepare={() => setZone({ zoneId: a.zoneId, zoneName: a.zoneName })}
                />
              );
              return (
                <>
                  {active.length ? (
                    <ul className={styles.rows}>{active.map(card)}</ul>
                  ) : (
                    <EmptyState title="No hay alertas activas">
                      Ninguna estación supera hoy el umbral de su zona.
                    </EmptyState>
                  )}
                  {past.length > 0 && (
                    <details className={styles.pastAlerts}>
                      <summary>Alertas históricas ({formatInt(past.length)})</summary>
                      <ul className={styles.rows}>{past.map(card)}</ul>
                    </details>
                  )}
                </>
              );
            }}
          </QueryBoundary>
        </OperationsSection>
        <OperationsSection title="Avisos enviados">
          <QueryBoundary query={notifications}>
            {(list) =>
              list.length ? (
                <Table
                  rowKey="id"
                  size="small"
                  columns={NOTIFICATION_COLUMNS}
                  dataSource={list}
                  pagination={false}
                  scroll={{ x: 580 }}
                />
              ) : (
                <EmptyState title="Aún no ha enviado avisos">
                  {canCreate
                    ? 'Pulse «Preparar alerta» en una zona con alerta activa.'
                    : 'Los avisos los prepara el equipo de prevención.'}
                </EmptyState>
              )
            }
          </QueryBoundary>
        </OperationsSection>
      </div>
      <NotificationWizard zone={zone} onClose={() => setZone(null)} />
    </PageContainer>
  );
}
