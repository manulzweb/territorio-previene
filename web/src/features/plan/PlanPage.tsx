import { Link } from '@tanstack/react-router';
import { Alert, Descriptions, Space, Table, Tag, Typography } from 'antd';
import { hazard } from '@/theme/tokens';
import { ZonaInmuebles } from './ZonaInmuebles';
import type { PlanZona } from '@/shared/api/types';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { QueryBoundary } from '@/shared/ui/states';
import { formatInt, formatScore } from '@/config/format';
import { usePlan } from '../territorio/queries/simulacion';

const MEDIDA: Record<PlanZona['medida'] & string, string> = {
  mitigar: 'Mitigar',
  reubicar: 'Reubicar',
  vigilar_controlar: 'Vigilar y controlar la ocupación',
  comunicar: 'Comunicar',
};

export default function PlanPage() {
  const q = usePlan();
  return (
    <Space orientation="vertical" size={12} style={{ width: '100%', padding: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Plan de prevención por zona
      </Typography.Title>
      <Space>
        <ProvenanceTag kind="calculado" />
        <ProvenanceTag kind="escenario_proyectado" />
      </Space>
      <Alert
        type="info"
        showIcon
        title="Orden de intervención"
        description="Zonas ordenadas por índice de prioridad (riesgo acumulado de inmuebles altos y críticos, ponderado por población vulnerable). Cada medida cita la regla que la justifica."
      />
      <QueryBoundary
        query={q}
        isEmpty={(d) => d.length === 0}
        emptyText="Aún no hay plan calculado para la edición vigente."
      >
        {(rows) => (
          <Table<PlanZona>
            size="small"
            rowKey="id_zona"
            dataSource={rows}
            pagination={false}
            scroll={{ x: 'max-content' }}
            columns={[
              { title: 'Orden', dataIndex: 'prioridad', width: 72 },
              {
                title: 'Zona',
                render: (_, r) => (
                  <Space orientation="vertical" size={0}>
                    <strong>{r.id_zona}</strong>
                    <span>{r.nombre_zona}</span>
                  </Space>
                ),
              },
              {
                title: 'Amenaza',
                render: (_, r) => (r.tipo_amenaza ? <Tag>{hazard[r.tipo_amenaza].label}</Tag> : '—'),
              },
              {
                title: 'Mapa',
                render: (_, r) => (
                  <Link
                    to="/planificador/territorio"
                    search={{ zona: r.id_zona }}
                    aria-label={`Ver la zona ${r.id_zona} en el mapa`}
                  >
                    Ver en el mapa
                  </Link>
                ),
              },
              {
                title: 'Medida',
                render: (_, r) => <Tag color="blue">{r.medida ? MEDIDA[r.medida] : '—'}</Tag>,
              },
              { title: 'Índice', align: 'right', render: (_, r) => formatScore(r.indicePrioridad ?? 0) },
              { title: 'Inmuebles', align: 'right', render: (_, r) => formatInt(r.inmuebles ?? 0) },
              { title: 'Personas', align: 'right', render: (_, r) => formatInt(r.personas ?? 0) },
              {
                title: 'Críticos antes → después',
                render: (_, r) => `${r.meta?.criticosAntes ?? 0} → ${r.meta?.criticosDespues ?? 0}`,
              },
            ]}
            expandable={{
              expandedRowRender: (r) => (
                <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                  <Descriptions size="small" column={1}>
                    <Descriptions.Item label="Regla">{r.regla}</Descriptions.Item>
                    <Descriptions.Item label="Personas que bajan de nivel">
                      {formatInt(r.meta?.personasQueBajan ?? 0)}
                    </Descriptions.Item>
                  </Descriptions>
                  <ZonaInmuebles idZona={r.id_zona ?? ''} />
                </Space>
              ),
            }}
          />
        )}
      </QueryBoundary>
    </Space>
  );
}
