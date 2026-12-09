import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt } from '@/config/format';
import { api } from '@/lib/api/client';
import { RISK_LEVELS, type RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { Dialog } from '@/ui/Dialog';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { RiskBadge } from '@/ui/RiskBadge';
import { Segmented } from '@/ui/Segmented';
import { Stat } from '@/ui/Stat';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { messageQueries } from './queries';
import { CHANNEL_LABEL, STATUS_LABEL, type MessageChannel, type MessageStatus } from './types';

const CHANNELS: MessageChannel[] = ['email', 'sms', 'whatsapp'];
const STATUS_TONE: Record<MessageStatus, string> = {
  queued: 'text-sky-200',
  sending: 'text-accent-300',
  sent: 'text-emerald-300',
  sent_simulated: 'text-emerald-300',
  failed: 'text-rose-300',
  cancelled: 'text-ink-400',
};

/** Email rendered in a sandboxed iframe: no scripts, no same-origin access. */
function EmailFrame({ html, title }: { html: string; title: string }) {
  return (
    <iframe
      title={title}
      sandbox=""
      srcDoc={html}
      className="h-96 w-full rounded-lg border border-ink-700 bg-white"
    />
  );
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
    <Dialog
      open={id !== null}
      onClose={onClose}
      title="Detalle del mensaje"
      footer={
        <>
          {q.data?.status === 'failed' && id && (
            <Button variant="primary" loading={retry.isPending} onClick={() => retry.mutate(id)}>
              Reintentar envío
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        </>
      }
    >
      <QueryBoundary query={q}>
        {(m) => (
          <div className="space-y-3">
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="text-ink-400">Estado</dt>
              <dd className={STATUS_TONE[m.status]}>
                {STATUS_LABEL[m.status]} · {m.attempts} intento(s)
              </dd>
              <dt className="text-ink-400">Canal</dt>
              <dd>
                {CHANNEL_LABEL[m.channel]} → {m.recipientMasked ?? 'sin destinatario'}
              </dd>
              <dt className="text-ink-400">Zona</dt>
              <dd>
                {m.zoneName} <span className="font-mono text-ink-400">({m.zoneId})</span>
              </dd>
              <dt className="text-ink-400">Nivel</dt>
              <dd>
                <RiskBadge level={m.riskLevel} /> <span className="text-ink-400">prioridad {m.priority}</span>
              </dd>
              <dt className="text-ink-400">Plantilla</dt>
              <dd className="font-mono">
                {m.templateId} · v{m.templateVersion}
              </dd>
              {m.lastError && (
                <>
                  <dt className="text-ink-400">Último error</dt>
                  <dd className="text-rose-300">{m.lastError}</dd>
                </>
              )}
            </dl>
            {m.subject && <p className="text-sm font-medium text-ink-100">{m.subject}</p>}
            {m.html ? (
              <EmailFrame html={m.html} title="Vista del correo" />
            ) : (
              <pre className="rounded-lg border border-ink-700 bg-ink-950 p-3 font-mono text-xs whitespace-pre-wrap">
                {m.bodyText}
              </pre>
            )}
            {retry.error && <p className="text-xs text-rose-300">{retry.error.message}</p>}
            {retry.isSuccess && (
              <p className="text-xs text-emerald-300">Mensaje enviado de nuevo a la cola.</p>
            )}
          </div>
        )}
      </QueryBoundary>
    </Dialog>
  );
}

function TemplatePreviewPanel() {
  const [channel, setChannel] = useState<MessageChannel>('sms');
  const [level, setLevel] = useState<RiskLevel>('critical');
  const q = useQuery(messageQueries.preview(channel, level));
  return (
    <Panel title="Vista previa de plantillas">
      <div className="mb-3 flex flex-wrap gap-2">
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
          <div className="space-y-2">
            <p className="font-mono text-[11px] text-ink-400">
              {p.templateId} · v{p.version}
              {p.segments != null && ` · ${p.segments} segmento(s) SMS`}
            </p>
            {p.subject && <p className="text-sm font-medium">{p.subject}</p>}
            {p.html ? (
              <EmailFrame html={p.html} title="Vista previa del correo" />
            ) : (
              <pre className="rounded-lg border border-ink-700 bg-ink-950 p-3 font-mono text-xs whitespace-pre-wrap text-ink-100">
                {p.text}
              </pre>
            )}
          </div>
        )}
      </QueryBoundary>
    </Panel>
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
        eyebrow="Administración · cola de mensajes"
        title="Mensajes a hogares"
        description="Estado de los mensajes por correo, SMS y WhatsApp. Solo se envían a hogares con consentimiento vigente (Ley 1581), comprobado al encolar y al enviar."
      />
      <QueryBoundary query={dashboard}>
        {(d) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Pendientes"
                value={formatInt(d.totals.pending)}
                hint={`Cola ${d.queue.backend === 'bullmq' ? 'BullMQ' : 'en memoria'} · ${d.queue.ratePerMinute}/min`}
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
                hint={`${formatInt(d.lastHour.failed)} en la última hora · ${d.queue.attempts} intentos`}
                tone={d.totals.failed ? 'critical' : 'default'}
              />
              <Stat
                label="Cancelados"
                value={formatInt(d.totals.cancelled)}
                hint={
                  d.mode === 'simulation' ? 'Modo simulación: proveedores simulados' : 'Proveedores reales'
                }
              />
            </div>
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Por canal" bodyClassName="p-0">
                <table className={table.root}>
                  <thead>
                    <tr>
                      <th className={table.th}>Canal</th>
                      <th className={`${table.th} text-right`}>Pendientes</th>
                      <th className={`${table.th} text-right`}>Enviados</th>
                      <th className={`${table.th} text-right`}>Fallidos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {CHANNELS.map((c) => {
                      const s = d.byChannel[c];
                      return (
                        <tr key={c} className={table.tr}>
                          <td className={table.td}>{CHANNEL_LABEL[c]}</td>
                          <td className={`${table.td} num text-right`}>
                            {formatInt((s?.queued ?? 0) + (s?.sending ?? 0))}
                          </td>
                          <td className={`${table.td} num text-right`}>
                            {formatInt((s?.sent ?? 0) + (s?.sent_simulated ?? 0))}
                          </td>
                          <td className={`${table.td} num text-right`}>{formatInt(s?.failed ?? 0)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Panel>
              <Panel title="Envíos recientes" bodyClassName="p-0">
                {d.recentDispatches.length ? (
                  <ul className="divide-y divide-ink-800">
                    {d.recentDispatches.map((x) => (
                      <li key={x.id} className="flex items-center gap-3 px-4 py-2 text-xs">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm text-ink-100">{x.zoneName}</span>
                          <span className="text-ink-400">
                            {formatDateTime(x.createdAt)} ·{' '}
                            {x.channels.map((c) => CHANNEL_LABEL[c]).join(', ')}
                          </span>
                        </span>
                        <span className="num text-right">
                          {formatInt(x.messagesQueued)} mensajes
                          <span className="block text-ink-400">
                            {formatInt(x.skippedWithoutConsent)} sin consentimiento
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="Aún no hay envíos" />
                )}
              </Panel>
            </div>
          </>
        )}
      </QueryBoundary>
      <Panel
        title="Bandeja de salida"
        bodyClassName="p-0"
        actions={
          <div className="flex gap-2">
            <select
              aria-label="Filtrar por estado"
              className="field py-1 text-xs"
              value={status ?? ''}
              onChange={(e) => {
                setStatus((e.target.value || undefined) as MessageStatus | undefined);
                setOffset(0);
              }}
            >
              <option value="">Todos los estados</option>
              {(Object.keys(STATUS_LABEL) as MessageStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrar por canal"
              className="field py-1 text-xs"
              value={channel ?? ''}
              onChange={(e) => {
                setChannel((e.target.value || undefined) as MessageChannel | undefined);
                setOffset(0);
              }}
            >
              <option value="">Todos los canales</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <QueryBoundary query={list}>
          {(page) =>
            page.items.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className={table.root}>
                    <thead>
                      <tr>
                        <th className={table.th}>Prioridad</th>
                        <th className={table.th}>Zona · inmueble</th>
                        <th className={table.th}>Canal</th>
                        <th className={table.th}>Nivel</th>
                        <th className={table.th}>Estado</th>
                        <th className={table.th}>Actualizado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {page.items.map((m) => (
                        <tr
                          key={m.id}
                          className={cx(table.tr, 'cursor-pointer')}
                          onClick={() => setOpenId(m.id)}
                        >
                          <td className={`${table.td} num font-mono`}>{m.priority}</td>
                          <td className={table.td}>
                            <button
                              type="button"
                              className="text-left"
                              onClick={() => setOpenId(m.id)}
                              aria-label={`Ver mensaje para ${m.propertyId}`}
                            >
                              <span className="block text-ink-100">{m.zoneName}</span>
                              <span className="font-mono text-[11px] text-ink-400">{m.propertyId}</span>
                            </button>
                          </td>
                          <td className={table.td}>
                            {CHANNEL_LABEL[m.channel]}
                            <span className="block font-mono text-[11px] text-ink-400">
                              {m.recipientMasked}
                            </span>
                          </td>
                          <td className={table.td}>
                            <RiskBadge level={m.riskLevel} />
                          </td>
                          <td className={cx(table.td, STATUS_TONE[m.status])}>{STATUS_LABEL[m.status]}</td>
                          <td className={`${table.td} text-xs`}>{formatDateTime(m.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-ink-700 px-4 py-2 text-xs text-ink-300">
                  <span>
                    {page.offset + 1}–{page.offset + page.items.length} de {formatInt(page.total)}
                  </span>
                  <span className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={page.offset === 0}
                      onClick={() => setOffset(Math.max(0, page.offset - page.limit))}
                    >
                      Anterior
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={page.offset + page.limit >= page.total}
                      onClick={() => setOffset(page.offset + page.limit)}
                    >
                      Siguiente
                    </Button>
                  </span>
                </div>
              </>
            ) : (
              <EmptyState title="No hay mensajes con estos filtros" />
            )
          }
        </QueryBoundary>
      </Panel>
      <TemplatePreviewPanel />
      <MessageDetail id={openId} onClose={() => setOpenId(null)} />
    </PageContainer>
  );
}
