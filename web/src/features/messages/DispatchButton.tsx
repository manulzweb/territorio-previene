import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Modal, Select } from 'antd';
import { useState } from 'react';
import styles from '@/features/admin/Operations.module.css';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { RiskLevel } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { NoticeDraft } from '@/features/plan/AiAssistant';
import { CHANNEL_LABEL, type Dispatch, type MessageChannel } from './types';

const CHANNELS: MessageChannel[] = ['email', 'sms', 'whatsapp', 'push'];
const LEVELS: RiskLevel[] = ['low', 'medium', 'high', 'critical'];

/** Queues one message per consenting household and channel of a zone (Ley 1581 is checked by the API). */
export function DispatchButton({ label = 'Nuevo envío' }: { label?: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [zoneId, setZoneId] = useState<string>();
  const [channels, setChannels] = useState<MessageChannel[]>(['email']);
  const [minLevel, setMinLevel] = useState<RiskLevel>('low');
  const zones = useQuery({ ...queries.zones(), enabled: open });
  const dispatch = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/messages/dispatch', { body: { zoneId: zoneId!, channels, minLevel } }),
      ) as unknown as Dispatch,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['messages'] }),
  });
  const close = () => {
    dispatch.reset();
    setOpen(false);
  };
  const zoneOptions = (zones.data?.features ?? []).map((f) => ({
    value: f.properties.zoneId,
    label: `${f.properties.zoneId} · ${f.properties.zoneName ?? ''}`,
  }));
  const result = dispatch.data;
  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal
        open={open}
        title="Enviar aviso a los hogares de una zona"
        onCancel={close}
        footer={
          result ? (
            <Button type="primary" onClick={close}>
              Cerrar
            </Button>
          ) : (
            <>
              <Button onClick={close}>Cancelar</Button>
              <Button
                type="primary"
                disabled={!zoneId || channels.length === 0}
                loading={dispatch.isPending}
                onClick={() => dispatch.mutate()}
              >
                Encolar mensajes
              </Button>
            </>
          )
        }
      >
        <div className={styles.stack}>
          <p>Solo se encolan mensajes para hogares con consentimiento vigente en cada canal.</p>
          <label htmlFor="dispatch-zone">Zona</label>
          <Select
            id="dispatch-zone"
            placeholder="Elija una zona"
            value={zoneId}
            onChange={setZoneId}
            loading={zones.isPending}
            options={zoneOptions}
          />
          <Checkbox.Group
            aria-label="Canales"
            value={channels}
            onChange={(v) => setChannels(v)}
            options={CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))}
          />
          <label htmlFor="dispatch-level">Nivel mínimo de riesgo</label>
          <Select
            id="dispatch-level"
            value={minLevel}
            onChange={setMinLevel}
            options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
          />
          {!result && <NoticeDraft zoneId={zoneId} />}
          {result && (
            <Alert
              type="success"
              showIcon
              title={`${formatInt(result.messagesQueued)} mensajes en cola para ${result.zoneName}`}
              description={`${formatInt(result.skippedWithoutConsent)} omitidos por no tener consentimiento.${result.simulated ? ' Modo simulación: ningún mensaje sale a un proveedor real.' : ''}`}
            />
          )}
          {dispatch.error && <Alert type="error" showIcon title={dispatch.error.message} />}
        </div>
      </Modal>
    </>
  );
}
