import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Button, Modal, Select, Space, Table, Tag } from 'antd';
import styles from '@/features/admin/Operations.module.css';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt } from '@/config/format';
import { api } from '@/lib/api/client';
import { RISK_LEVELS, type RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { PageHeader } from '@/ui/PageHeader';
import { RiskBadge } from '@/ui/RiskBadge';
import { Segmented } from '@/ui/Segmented';
import { Stat } from '@/ui/Stat';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { DispatchButton } from './DispatchButton';
import { messageQueries } from './queries';
import { CHANNEL_LABEL, STATUS_LABEL, type MessageChannel, type MessageStatus } from './types';

const CHANNELS: MessageChannel[] = ['email', 'sms', 'whatsapp', 'push'];
const STATUS_COLOR: Partial<Record<MessageStatus, string>> = {
  queued: 'processing',
  sending: 'processing',
  sent: 'success',
  sent_simulated: 'success',
  failed: 'error',
};

function Status({ status }: { status: MessageStatus }) {
  return <Tag color={STATUS_COLOR[status]}>{STATUS_LABEL[status]}</Tag>;
}

/** Email rendered in a sandboxed iframe: no scripts, no same-origin access. */
function EmailFrame({ html, title }: { html: string; title: string }) {
  return <iframe title={title} sandbox="" srcDoc={html} className={styles.previewFrame} />;
}

function MessageDetail({ id, onClose }: { id: string | null; onClose: () => void }) {
  const qc = useQueryClient();
  const q = useQuery({ ...messageQueries.detail(id ?? ''), enabled: id !== null });
  const retry = useMutation({
    mutationFn: async (messageId: string) => {
      await api.POST('/messages/{messageId}/retry', { params: { path: { messageId } } });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['messages'] }),
  });
  return (
    <Modal
      open={id !== null}
      onCancel={onClose}
      title="Detalle del mensaje"
      footer={
        <>
          {q.data?.status === 'failed' && id && (
            <Button type="primary" loading={retry.isPending} onClick={() => retry.mutate(id)}>
              Reintentar envío
            </Button>
          )}
          <Button onClick={onClose}>Cerrar</Button>
        </>
      }
    >
      <QueryBoundary query={q}>
        {(m) => (
          <div className={styles.stack}>
            <dl className={styles.details}>
              <dt className={styles.muted}>Estado</dt>
              <dd>
                <Status status={m.status} /> {m.attempts} intento(s)
              </dd>
              <dt className={styles.muted}>Canal</dt>
              <dd>
                {CHANNEL_LABEL[m.channel]} → {m.recipientMasked ?? 'sin destinatario'}
              </dd>
              <dt className={styles.muted}>Zona</dt>
              <dd>{m.zoneName}</dd>
              <dt className={styles.muted}>Nivel</dt>
              <dd>
                <RiskBadge level={m.riskLevel} />
              </dd>
              {m.lastError && (
                <>
                  <dt className={styles.muted}>Último error</dt>
                  <dd>{m.lastErrorMessage ?? m.lastError}</dd>
                </>
              )}
            </dl>
            {m.subject && <p className={styles.block}>{m.subject}</p>}
            {m.html ? (
              <EmailFrame html={m.html} title="Vista del correo" />
            ) : (
              <pre className={styles.preview}>{m.bodyText}</pre>
            )}
            {retry.error && <Alert type="error" showIcon title={retry.error.message} />}
            {retry.isSuccess && (
              <Alert type="success" showIcon title="Listo: se intentará enviar de nuevo." />
            )}
          </div>
        )}
      </QueryBoundary>
    </Modal>
  );
}

function TemplatePreviewPanel() {
  const [channel, setChannel] = useState<MessageChannel>('sms');
  const [level, setLevel] = useState<RiskLevel>('critical');
  const q = useQuery(messageQueries.preview(channel, level));
  return (
    <OperationsSection title="Cómo se ven los mensajes">
      <div className={styles.body}>
        <div className={styles.controlRow}>
          <Segmented
            label="Canal"
            value={channel}
            onChange={setChannel}
            options={CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))}
          />
          <Segmented
            label="Nivel"
            value={level}
            onChange={setLevel}
            options={RISK_LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
          />
        </div>
        <QueryBoundary query={q}>
          {(p) => (
            <div className={styles.stack}>
              <p className={styles.code}>
                {p.templateId} · v{p.version}
                {p.segments != null && ` · ${p.segments} segmento(s) SMS`}
              </p>
              {p.subject && <strong>{p.subject}</strong>}
              {p.html ? (
                <EmailFrame html={p.html} title="Vista previa del correo" />
              ) : (
                <pre className={styles.preview}>{p.text}</pre>
              )}
            </div>
          )}
        </QueryBoundary>
      </div>
    </OperationsSection>
  );
}

/** Admin dashboard of the outbound message queue: pending, sent and failed, detail, retry and templates. */
export default function MessagesPage() {
  const dashboard = useQuery(messageQueries.dashboard());
  const [status, setStatus] = useState<MessageStatus | undefined>();
  const [channel, setChannel] = useState<MessageChannel | undefined>();
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useQuery(messageQueries.list({ status, channel, offset }));

  return (
    <PageContainer>
      <PageHeader
        title="Mensajes a hogares"
        description="Avisos por correo, SMS, WhatsApp o este celular. Solo se envían con consentimiento."
        actions={<DispatchButton />}
      />
      <QueryBoundary query={dashboard}>
        {(d) => (
          <>
            <div className={styles.metrics}>
              <Stat
                label="Pendientes"
                value={formatInt(d.totals.pending)}
                hint={`Se envían hasta ${d.queue.ratePerMinute} por minuto`}
                tone="accent"
              />
              <Stat
                label="Enviados"
                value={formatInt(d.totals.sent)}
                hint={`${formatInt(d.lastHour.sent)} en la última hora`}
                tone="good"
              />
              <Stat
                label="Fallidos"
                value={formatInt(d.totals.failed)}
                hint={`${formatInt(d.lastHour.failed)} en la última hora · se reintenta ${d.queue.attempts} veces`}
                tone={d.totals.failed ? 'critical' : 'default'}
              />
              <Stat
                label="Cancelados"
                value={formatInt(d.totals.cancelled)}
                hint={
                  d.mode === 'simulation' ? 'Prueba: no llega a nadie de verdad' : 'Hogar retiró su permiso'
                }
              />
            </div>
            {d.channelModes && (
              <p className={styles.muted}>
                {(['sms', 'whatsapp', 'email', 'push'] as const)
                  .map(
                    (c) =>
                      `${CHANNEL_LABEL[c]}: ${d.channelModes?.[c] === 'live' ? 'envío real' : 'simulación'}`,
                  )
                  .join(' · ')}
                {d.delivered ? ` · ${formatInt(d.delivered)} entregados` : ''}
              </p>
            )}
            {d.failureReasons && d.failureReasons.length > 0 && (
              <Alert
                type="warning"
                showIcon
                title="Por qué fallaron los mensajes"
                description={
                  <ul>
                    {d.failureReasons.map((r) => (
                      <li key={r.code}>
                        {formatInt(r.count)} · {r.message ?? r.code}
                      </li>
                    ))}
                  </ul>
                }
              />
            )}
            <div className={styles.split}>
              <OperationsSection title="Por canal">
                <Table
                  size="small"
                  rowKey="channel"
                  pagination={false}
                  scroll={{ x: 420 }}
                  dataSource={CHANNELS.map((channel) => {
                    const counts = d.byChannel[channel];
                    return {
                      channel,
                      pending: (counts?.queued ?? 0) + (counts?.sending ?? 0),
                      sent: (counts?.sent ?? 0) + (counts?.sent_simulated ?? 0),
                      failed: counts?.failed ?? 0,
                    };
                  })}
                  columns={[
                    {
                      title: 'Canal',
                      dataIndex: 'channel',
                      render: (channel: MessageChannel) => CHANNEL_LABEL[channel],
                    },
                    { title: 'Pendientes', dataIndex: 'pending', align: 'right', render: formatInt },
                    { title: 'Enviados', dataIndex: 'sent', align: 'right', render: formatInt },
                    { title: 'Fallidos', dataIndex: 'failed', align: 'right', render: formatInt },
                  ]}
                />
              </OperationsSection>
              <OperationsSection title="Envíos recientes">
                {d.recentDispatches.length ? (
                  <ul className={styles.rows}>
                    {d.recentDispatches.map((x) => (
                      <li key={x.id} className={styles.rowHeader}>
                        <span className={styles.block}>
                          <span className={styles.block}>{x.zoneName}</span>
                          <span className={styles.muted}>
                            {formatDateTime(x.createdAt)} ·{' '}
                            {x.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}
                          </span>
                        </span>
                        <span className={styles.count}>
                          {formatInt(x.messagesQueued)} mensajes
                          <span className={styles.muted}>
                            {formatInt(x.skippedWithoutConsent)} sin consentimiento
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="Aún no hay envíos" />
                )}
              </OperationsSection>
            </div>
          </>
        )}
      </QueryBoundary>
      <OperationsSection
        title="Todos los mensajes"

        actions={
          <div className={styles.controlRow}>
            <Select<MessageStatus | ''>
              aria-label="Filtrar por estado"
              value={status ?? ''}
              onChange={(value) => {
                setStatus(value || undefined);
                setOffset(0);
              }}
              options={[
                { value: '', label: 'Todos los estados' },
                ...Object.entries(STATUS_LABEL).map(([value, label]) => ({
                  value: value as MessageStatus,
                  label,
                })),
              ]}
            />
            <Select<MessageChannel | ''>
              aria-label="Filtrar por canal"
              value={channel ?? ''}
              onChange={(value) => {
                setChannel(value || undefined);
                setOffset(0);
              }}
              options={[
                { value: '', label: 'Todos los canales' },
                ...CHANNELS.map((value) => ({ value, label: CHANNEL_LABEL[value] })),
              ]}
            />
          </div>
        }
      >
        <QueryBoundary query={list}>
          {(page) =>
            page.items.length ? (
              <>
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  scroll={{ x: 800 }}
                  dataSource={page.items}
                  columns={[
                    {
                      title: 'Zona',
                      key: 'property',
                      render: (_, message) => (
                        <>
                          <Button
                            type="link"
                            onClick={() => setOpenId(message.id)}
                            aria-label={`Ver mensaje para ${message.propertyId}`}
                          >
                            {message.zoneName}
                          </Button>
                        </>
                      ),
                    },
                    {
                      title: 'Canal',
                      key: 'channel',
                      render: (_, message) => (
                        <>
                          {CHANNEL_LABEL[message.channel]}
                          <span className={`${styles.code} ${styles.block}`}>{message.recipientMasked}</span>
                        </>
                      ),
                    },
                    {
                      title: 'Nivel',
                      key: 'level',
                      render: (_, message) => <RiskBadge level={message.riskLevel} />,
                    },
                    {
                      title: 'Estado',
                      key: 'status',
                      render: (_, message) => <Status status={message.status} />,
                    },
                    { title: 'Actualizado', dataIndex: 'updatedAt', render: formatDateTime },
                  ]}
                />
                <div className={styles.pagination}>
                  <span>
                    {page.offset + 1}–{page.offset + page.items.length} de {formatInt(page.total)}
                  </span>
                  <Space>
                    <Button
                      size="small"
                      type="text"
                      disabled={page.offset === 0}
                      onClick={() => setOffset(Math.max(0, page.offset - page.limit))}
                    >
                      Anterior
                    </Button>
                    <Button
                      size="small"
                      type="text"
                      disabled={page.offset + page.limit >= page.total}
                      onClick={() => setOffset(page.offset + page.limit)}
                    >
                      Siguiente
                    </Button>
                  </Space>
                </div>
              </>
            ) : (
              <EmptyState title="No hay mensajes con estos filtros" />
            )
          }
        </QueryBoundary>
      </OperationsSection>
      <TemplatePreviewPanel />
      <MessageDetail id={openId} onClose={() => setOpenId(null)} />
    </PageContainer>
  );
}
