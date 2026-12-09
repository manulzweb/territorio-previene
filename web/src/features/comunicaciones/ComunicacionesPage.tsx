import { PlusOutlined } from '@ant-design/icons';
import { Alert, Badge, Button, Space, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useSesion } from '@/features/auth/useSesion';
import type { AlertaLluvia, Notificacion } from '@/shared/api/types';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { QueryBoundary } from '@/shared/ui/states';
import { formatDateTime, formatInt } from '@/config/format';
import { usePlan } from '../territorio/queries/simulacion';
import { NotificationWizard } from './NotificationWizard';
import { useAlertas, useNotificaciones } from './queries';

const ESTADO: Record<Notificacion['estado'], { label: string; color: string }> = {
  borrador: { label: 'Borrador', color: 'default' },
  aprobada: { label: 'Aprobada', color: 'blue' },
  enviada_simulada: { label: 'Enviada (simulada)', color: 'purple' },
  fallida: { label: 'Fallida', color: 'red' },
};

export default function ComunicacionesPage() {
  const sesion = useSesion();
  const canCreate = sesion?.rol === 'planificador';
  const alertas = useAlertas();
  const notifs = useNotificaciones();
  const plan = usePlan();
  const [wizard, setWizard] = useState<{
    open: boolean;
    initial?: { id_zona?: string; tipo?: 'alerta_zona' };
  }>({ open: false });

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%', padding: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Comunicaciones y alertas
      </Typography.Title>
      <Alert
        type="warning"
        showIcon
        title="Modo de prueba: los mensajes son simulados y se rotulan «PRUEBA». No se envía nada a ninguna persona."
        action={<ProvenanceTag kind="simulacion_notificacion" />}
      />

      <section aria-label="Alertas por lluvia">
        <Typography.Title level={4}>Alertas por lluvia</Typography.Title>
        <Typography.Paragraph type="secondary">
          Lluvia horaria de la estación que cubre cada zona frente al umbral de la zona (septiembre de 2026,
          datos sintéticos del reto).
        </Typography.Paragraph>
        <QueryBoundary
          query={alertas}
          isEmpty={(d) => d.length === 0}
          emptyText="Ninguna zona superó su umbral de lluvia."
        >
          {(rows) => (
            <Table<AlertaLluvia>
              size="small"
              rowKey={(r) => `${r.id_zona}-${r.id_estacion}`}
              dataSource={rows}
              pagination={{ pageSize: 8, size: 'small' }}
              scroll={{ x: 'max-content' }}
              columns={[
                {
                  title: 'Estado',
                  render: (_, r) =>
                    r.activa ? (
                      <Badge status="error" text="Activa" />
                    ) : (
                      <Badge status="default" text="Histórica" />
                    ),
                },
                { title: 'Zona', render: (_, r) => `${r.id_zona} · ${r.nombre_zona}` },
                { title: 'Estación', dataIndex: 'id_estacion' },
                { title: 'Umbral (mm/h)', align: 'right', dataIndex: 'umbral_mm_h' },
                { title: 'Pico (mm/h)', align: 'right', dataIndex: 'pico_mm_h' },
                { title: 'Última superación', render: (_, r) => r.fechaPico },
                { title: 'Superaciones', align: 'right', render: (_, r) => formatInt(r.superaciones) },
                {
                  title: 'Acción',
                  render: (_, r) =>
                    canCreate ? (
                      <Button
                        size="small"
                        onClick={() =>
                          setWizard({ open: true, initial: { id_zona: r.id_zona, tipo: 'alerta_zona' } })
                        }
                      >
                        Preparar alerta
                      </Button>
                    ) : null,
                },
              ]}
            />
          )}
        </QueryBoundary>
      </section>

      <section aria-label="Notificaciones">
        <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
          <Typography.Title level={4} style={{ margin: 0 }}>
            Notificaciones
          </Typography.Title>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setWizard({ open: true })}>
              Nueva notificación
            </Button>
          )}
        </Space>
        <QueryBoundary
          query={notifs}
          isEmpty={(d) => d.length === 0}
          emptyText="Aún no hay notificaciones. Cree la primera con «Nueva notificación»."
        >
          {(rows) => (
            <Table<Notificacion>
              style={{ marginTop: 8 }}
              size="small"
              rowKey="id"
              dataSource={rows}
              pagination={{ pageSize: 8, size: 'small' }}
              scroll={{ x: 'max-content' }}
              columns={[
                { title: 'ID', dataIndex: 'id' },
                { title: 'Zona', render: (_, r) => `${r.id_zona} · ${r.nombre_zona}` },
                {
                  title: 'Tipo',
                  render: (_, r) => (r.tipo === 'alerta_zona' ? 'Alerta de zona' : 'Mensaje a hogares'),
                },
                { title: 'Canal', render: (_, r) => r.canal.toUpperCase() },
                {
                  title: 'Hogares elegibles',
                  align: 'right',
                  render: (_, r) => `${formatInt(r.hogaresElegibles)} / ${formatInt(r.hogaresTotal)}`,
                },
                {
                  title: 'Estado',
                  render: (_, r) => <Tag color={ESTADO[r.estado].color}>{ESTADO[r.estado].label}</Tag>,
                },
                { title: 'Creada', render: (_, r) => formatDateTime(r.creadaEn) },
              ]}
            />
          )}
        </QueryBoundary>
      </section>

      <QueryBoundary query={plan}>
        {(zonas) => (
          <NotificationWizard
            open={wizard.open}
            onClose={() => setWizard({ open: false })}
            zonas={zonas}
            initial={wizard.initial}
          />
        )}
      </QueryBoundary>
    </Space>
  );
}
