import {
  App,
  Alert,
  Button,
  Form,
  Modal,
  Progress,
  Radio,
  Select,
  Space,
  Steps,
  Tag,
  Typography,
} from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { describeError } from '@/shared/api/client';
import type { Notificacion, PlanZona } from '@/shared/api/types';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { formatInt, formatPercent } from '@/config/format';
import { useAprobarNotificacion, useCrearNotificacion } from './queries';

type Values = { id_zona: string; canal: Notificacion['canal']; tipo: Notificacion['tipo'] };

/** Flujo de comunicación: datos → vista previa (rotulada PRUEBA) → aprobación humana → envío simulado. */
export function NotificationWizard({
  open,
  onClose,
  zonas,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  zonas: PlanZona[];
  initial?: Partial<Values>;
}) {
  const { notification } = App.useApp();
  const qc = useQueryClient();
  const crear = useCrearNotificacion();
  const aprobar = useAprobarNotificacion();
  const [form] = Form.useForm<Values>();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Notificacion>();

  useEffect(() => {
    if (open) {
      setStep(0);
      setDraft(undefined);
      form.setFieldsValue({ canal: 'sms', tipo: 'alerta_zona', ...initial });
    }
  }, [open, initial, form]);

  const close = () => {
    void qc.invalidateQueries({ queryKey: ['get', '/notificaciones'] });
    onClose();
  };

  const preview = async () => {
    const v = await form.validateFields();
    try {
      setDraft(await crear.mutateAsync({ body: v }));
      setStep(1);
    } catch (e) {
      notification.error({ message: 'No se pudo crear el borrador', description: describeError(e) });
    }
  };
  const approve = async () => {
    if (!draft) return;
    try {
      setDraft(await aprobar.mutateAsync({ params: { path: { id: draft.id } } }));
      setStep(3);
    } catch (e) {
      notification.error({ message: 'No se pudo aprobar', description: describeError(e) });
    }
  };

  const footer =
    step === 0 ? (
      <Space>
        <Button onClick={close}>Cancelar</Button>
        <Button type="primary" loading={crear.isPending} onClick={() => void preview()}>
          Crear borrador y ver vista previa
        </Button>
      </Space>
    ) : step === 1 ? (
      <Space>
        <Button onClick={close}>Guardar como borrador</Button>
        <Button type="primary" onClick={() => setStep(2)}>
          Continuar a la aprobación
        </Button>
      </Space>
    ) : step === 2 ? (
      <Space>
        <Button onClick={() => setStep(1)}>Volver</Button>
        <Button type="primary" loading={aprobar.isPending} onClick={() => void approve()}>
          Aprobar y enviar (simulado)
        </Button>
      </Space>
    ) : (
      <Button type="primary" onClick={close}>
        Cerrar
      </Button>
    );

  const ratio = draft && draft.hogaresTotal > 0 ? draft.hogaresElegibles / draft.hogaresTotal : 0;
  return (
    <Modal
      open={open}
      onCancel={close}
      title="Nueva notificación"
      footer={footer}
      width={640}
      destroyOnHidden
    >
      <Steps
        size="small"
        current={step}
        style={{ marginBottom: 16 }}
        items={[
          { title: 'Datos' },
          { title: 'Vista previa' },
          { title: 'Aprobación' },
          { title: 'Envío simulado' },
        ]}
      />
      {step === 0 && (
        <Form form={form} layout="vertical">
          <Form.Item
            name="id_zona"
            label="Zona"
            rules={[{ required: true, message: 'Seleccione una zona.' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={zonas.map((z) => ({
                value: z.id_zona ?? '',
                label: `${z.id_zona} · ${z.nombre_zona ?? ''}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="tipo" label="Tipo">
            <Radio.Group
              options={[
                { value: 'alerta_zona', label: 'Alerta general de zona' },
                { value: 'mensaje_hogares', label: 'Mensaje a hogares (solo con consentimiento)' },
              ]}
            />
          </Form.Item>
          <Form.Item name="canal" label="Canal">
            <Radio.Group
              options={[
                { value: 'sms', label: 'SMS' },
                { value: 'whatsapp', label: 'WhatsApp' },
              ]}
            />
          </Form.Item>
        </Form>
      )}
      {draft && step >= 1 && (
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          <Space>
            <ProvenanceTag kind="simulacion_notificacion" />
            <Tag>{draft.canal.toUpperCase()}</Tag>
            <Tag>{draft.tipo === 'alerta_zona' ? 'Alerta de zona' : 'Mensaje a hogares'}</Tag>
          </Space>
          <blockquote
            style={{ margin: 0, padding: 12, border: '1px dashed var(--pv-border)', borderRadius: 6 }}
            aria-label="Vista previa del mensaje"
          >
            {draft.mensaje}
          </blockquote>
          <div>
            <Typography.Text>
              Hogares que aceptaron notificaciones: <strong>{formatInt(draft.hogaresElegibles)}</strong> de{' '}
              {formatInt(draft.hogaresTotal)} ({formatPercent(ratio)})
            </Typography.Text>
            <Progress
              percent={Math.round(ratio * 100)}
              size="small"
              strokeColor="var(--pv-primary)"
              aria-label="Hogares elegibles"
            />
          </div>
          {draft.tipo === 'mensaje_hogares' && (
            <Alert
              type="info"
              showIcon
              title="Solo se contactará a hogares con acepta_notificaciones = verdadero (Ley 1581 de 2012)."
            />
          )}
        </Space>
      )}
      {step === 2 && (
        <Alert
          style={{ marginTop: 12 }}
          type="warning"
          showIcon
          title="Aprobación humana"
          description="Confirma que revisó el mensaje y la zona. En modo simulación no se envía nada a ninguna persona."
        />
      )}
      {step === 3 && draft && (
        <Alert
          style={{ marginTop: 12 }}
          type="success"
          showIcon
          title={`Envío simulado registrado (${draft.id}). No se contactó a ninguna persona.`}
        />
      )}
    </Modal>
  );
}
