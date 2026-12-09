import { Alert, Form, Input, Modal, Steps, Typography, notification } from 'antd';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { $api, describeError } from '@/shared/api/client';
import type { AdminKpis } from '@/shared/api/types';
import { useConfig } from '@/app/config';

/** D-031: simulación → confirmación simple; producción → Steps con advertencias y justificación si hay graves. */
export function PublishModal({
  open,
  onClose,
  ingestaId,
  kpis,
}: {
  open: boolean;
  onClose: () => void;
  ingestaId: string;
  kpis: AdminKpis;
}) {
  const cfg = useConfig();
  const qc = useQueryClient();
  const publish = $api.useMutation('post', '/ingestas/{id}/publicar');
  const [step, setStep] = useState(0);
  const [form] = Form.useForm<{ justificacion?: string }>();
  const production = cfg.appMode === 'production';
  const imputados = kpis.imputadosPct ?? 0;
  const graves = imputados > 10;

  const done = async (justificacion?: string) => {
    try {
      await publish.mutateAsync({
        params: { path: { id: ingestaId } },
        body: { confirmar: true, justificacion },
      });
      notification.success({
        message: 'Edición publicada',
        description: 'Los resultados se recalculan con la nueva edición.',
      });
      await qc.invalidateQueries();
      onClose();
    } catch (e) {
      notification.error({ message: 'No se pudo publicar', description: describeError(e) });
    }
  };

  if (!production) {
    return (
      <Modal
        open={open}
        title="Publicar edición"
        okText="Publicar"
        cancelText="Cancelar"
        onCancel={onClose}
        onOk={() => void done()}
        confirmLoading={publish.isPending}
      >
        <Typography.Paragraph>¿Desea reemplazar los datos existentes?</Typography.Paragraph>
      </Modal>
    );
  }
  const items = [{ title: 'Resumen' }, { title: 'Advertencias' }, { title: 'Confirmación' }];
  return (
    <Modal
      open={open}
      title="Publicar edición (producción)"
      onCancel={() => {
        setStep(0);
        onClose();
      }}
      okText={step < 2 ? 'Continuar' : 'Publicar'}
      cancelText="Cancelar"
      confirmLoading={publish.isPending}
      onOk={async () => {
        if (step < 2) return setStep(step + 1);
        const v = await form.validateFields();
        await done(v.justificacion);
      }}
    >
      <Steps size="small" current={step} items={items} style={{ marginBottom: 16 }} />
      {step === 0 && (
        <Typography.Paragraph>
          Se publicarán {kpis.calidad.resumen?.inmuebles_validos} inmuebles válidos. Se conservará la edición
          anterior para poder restaurarla.
        </Typography.Paragraph>
      )}
      {step === 1 &&
        (graves ? (
          <Alert
            type="error"
            showIcon
            title={`Advertencia grave: ${imputados.toFixed(1)} % de inmuebles con dato imputado (> 10 %).`}
          />
        ) : (
          <Alert type="success" showIcon title="Sin advertencias graves." />
        ))}
      {step === 2 && (
        <Form form={form} layout="vertical">
          <Form.Item
            name="justificacion"
            label="Justificación"
            rules={graves ? [{ required: true, message: 'Obligatoria cuando hay advertencias graves.' }] : []}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
          <Typography.Text type="secondary">
            La acción queda registrada en auditoría con su usuario y hora.
          </Typography.Text>
        </Form>
      )}
    </Modal>
  );
}
