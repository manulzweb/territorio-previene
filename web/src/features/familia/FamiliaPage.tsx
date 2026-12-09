import { PrinterOutlined } from '@ant-design/icons';
import { $api, describeError } from '@/shared/api/client';
import { App, Button, Descriptions, Modal, Space, Switch, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { QueryBoundary } from '@/shared/ui/states';
import { formatDate } from '@/config/format';
import styles from './FamiliaPage.module.css';

const AMENAZA = {
  inundacion: 'Inundación',
  deslizamiento: 'Deslizamiento',
  incendio_forestal: 'Incendio forestal',
} as const;
const CANALES = [['sms', 'SMS'], ['whatsapp', 'WhatsApp']] as const;
type Canal = (typeof CANALES)[number][0];

/** Ficha del hogar: nivel con etiqueta e icono, qué hacer en lista corta y consentimiento. Imprimible. */
export default function FamiliaPage() {
  const q = $api.useQuery('get', '/familia/ficha', {});
  const consent = $api.useMutation('put', '/familia/consentimiento');
  const qc = useQueryClient();
  const { notification } = App.useApp();
  const [pending, setPending] = useState<{ canal: Canal; acepta: boolean } | null>(null);

  return (
    <main className={styles.page}>
      <QueryBoundary query={q}>
        {(f) => (
          <article aria-label="Ficha para la familia" className={styles.sheet}>
            <Typography.Title level={2} style={{ marginTop: 0 }}>
              Ficha para la familia
            </Typography.Title>
            <Space wrap className="no-print">
              <ProvenanceTag kind={f.procedencia} />
            </Space>
            <Descriptions column={1} size="small" bordered className={styles.block}>
              <Descriptions.Item label="Nivel de riesgo de su vivienda">
                <RiskBadge level={f.nivel} />
              </Descriptions.Item>
              <Descriptions.Item label="Amenaza principal">{AMENAZA[f.tipo_amenaza]}</Descriptions.Item>
              <Descriptions.Item label="Zona">{f.nombre_zona}</Descriptions.Item>
              <Descriptions.Item label="Barrio">{f.barrio}</Descriptions.Item>
              {f.actualizadaEn && (
                <Descriptions.Item label="Actualizada">{formatDate(f.actualizadaEn)}</Descriptions.Item>
              )}
            </Descriptions>
            <section aria-label="Qué hacer" className={styles.block}>
              <Typography.Title level={4}>Qué hacer</Typography.Title>
              <ol className={styles.todo}>
                {f.queHacer.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
            </section>
            <section aria-label="Consentimiento" className={`${styles.block} no-print`}>
              <Typography.Title level={4}>Mensajes de aviso</Typography.Title>
              <Space orientation="vertical">
                {CANALES.map(([canal, label]) => (
                  <Space key={canal}>
                    <Switch
                      checked={f.consentimientos?.find((item) => item.canal === canal)?.acepta ??
                        (canal === 'sms' && !f.consentimientos && f.aceptaNotificaciones)}
                      loading={consent.isPending && pending?.canal === canal}
                      disabled={consent.isPending}
                      onChange={(acepta) => setPending({ canal, acepta })}
                      aria-label={`Aceptar mensajes de aviso por ${label}`}
                    />
                    <Typography.Text>{label}</Typography.Text>
                  </Space>
                ))}
              </Space>
              <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
                Puede cambiar esta decisión cuando quiera. Solo se le escribirá si usted lo acepta (Ley 1581
                de 2012).
              </Typography.Paragraph>
            </section>
            <Button className="no-print" icon={<PrinterOutlined />} onClick={() => window.print()}>
              Imprimir ficha
            </Button>
            <Modal
              open={pending !== null}
              title={pending?.acepta ? 'Aceptar mensajes de aviso' : 'Dejar de recibir mensajes de aviso'}
              okText="Confirmar"
              cancelText="Cancelar"
              confirmLoading={consent.isPending}
              onCancel={() => setPending(null)}
              onOk={async () => {
                try {
                  if (!pending) return;
                  const upd = await consent.mutateAsync({ body: pending });
                  qc.setQueryData(['get', '/familia/ficha', {}], upd);
                  setPending(null);
                } catch (e) {
                  notification.error({
                    message: 'No se pudo guardar su decisión',
                    description: describeError(e),
                  });
                }
              }}
            >
              {pending?.acepta
                ? `Autoriza avisos de prevención por ${pending.canal === 'sms' ? 'SMS' : 'WhatsApp'}.`
                : `Dejará de recibir avisos por ${pending?.canal === 'sms' ? 'SMS' : 'WhatsApp'}.`}
            </Modal>
          </article>
        )}
      </QueryBoundary>
    </main>
  );
}
