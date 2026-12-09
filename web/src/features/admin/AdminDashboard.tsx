import { Alert, Button, Col, Descriptions, Row, Space, Statistic, Steps, Table, Typography } from 'antd';
import { lazy, Suspense } from 'react';
import { $api } from '@/shared/api/client';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { LoadingState, QueryBoundary } from '@/shared/ui/states';
import { formatDateTime, formatInt } from '@/config/format';
import { PublishModal } from './PublishModal';
import { useState } from 'react';

const LevelsChart = lazy(() => import('@/shared/ui/LevelsChart'));

export default function AdminDashboard() {
  const kpis = $api.useQuery('get', '/admin/kpis', {});
  const [open, setOpen] = useState(false);
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%', padding: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Calidad de datos y operación
      </Typography.Title>
      <QueryBoundary query={kpis}>
        {(d) => {
          const r = d.calidad.resumen;
          return (
            <>
              <Space>
                <ProvenanceTag kind="sintetico_reto" />
                <ProvenanceTag kind="calculado" />
              </Space>
              <Row gutter={[16, 16]}>
                <Col xs={12} md={6}>
                  <Statistic title="Inmuebles recibidos" value={formatInt(r?.inmuebles_recibidos ?? 0)} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="Inmuebles válidos" value={formatInt(r?.inmuebles_validos ?? 0)} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="Duplicados" value={formatInt(r?.duplicados ?? 0)} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic
                    title="Coordenadas corregidas"
                    value={formatInt(r?.coordenadas_corregidas ?? 0)}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="Barrios normalizados" value={formatInt(r?.barrios_normalizados ?? 0)} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="Vacíos tratados" value={formatInt(r?.vacios_tratados ?? 0)} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic
                    title="Construcciones 2026"
                    value={formatInt(r?.construcciones_2026 ?? 0)}
                    suffix={`(${formatInt(r?.construcciones_2026_sin_visita ?? 0)} sin visita)`}
                  />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic
                    title="Inmuebles con dato imputado"
                    value={d.imputadosPct ?? 0}
                    suffix="%"
                    precision={1}
                  />
                </Col>
              </Row>
              <Steps
                size="small"
                orientation="horizontal"
                current={(d.calidad.pasos?.length ?? 1) - 1}
                items={(d.calidad.pasos ?? []).map((p) => ({
                  title: String(p.nombre ?? ''),
                  content: `${formatInt(Number(p.filas_despues ?? 0))} filas`,
                }))}
              />
              <Descriptions size="small" bordered column={{ xs: 1, md: 2 }} title="Edición">
                <Descriptions.Item label="Estado vigente">{d.edicion.estado}</Descriptions.Item>
                <Descriptions.Item label="Última carga">
                  {d.edicion.ultimaCarga ? formatDateTime(d.edicion.ultimaCarga) : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Perfil de riesgo">{d.edicion.methodId}</Descriptions.Item>
                <Descriptions.Item label="Edición en revisión">
                  {d.pendiente
                    ? `${d.pendiente.estado} · ${d.pendiente.creadaEn ? formatDateTime(d.pendiente.creadaEn) : ''}`
                    : 'Ninguna'}
                </Descriptions.Item>
              </Descriptions>
              {d.pendiente ? (
                <>
                  <Alert
                    type="info"
                    showIcon
                    title="Hay una edición pendiente de revisión"
                    action={
                      <Button type="primary" onClick={() => setOpen(true)}>
                        Revisar y publicar
                      </Button>
                    }
                  />
                  <PublishModal
                    open={open}
                    onClose={() => setOpen(false)}
                    ingestaId={d.pendiente.id ?? ''}
                    kpis={d}
                  />
                </>
              ) : null}
              {d.inmueblesPorNivel && (
                <Suspense fallback={<LoadingState rows={3} />}>
                  <LevelsChart series={[{ serie: 'Inmuebles', conteo: d.inmueblesPorNivel }]} />
                </Suspense>
              )}
              <ErroresTable ingestaId={d.edicion.id} />
            </>
          );
        }}
      </QueryBoundary>
    </Space>
  );
}

function ErroresTable({ ingestaId }: { ingestaId?: string }) {
  const q = $api.useQuery(
    'get',
    '/ingestas/{id}/errores',
    { params: { path: { id: ingestaId ?? '' } } },
    { enabled: Boolean(ingestaId) },
  );
  return (
    <section aria-label="Registros con error">
      <Typography.Title level={5}>Registros con error (solo campos mínimos)</Typography.Title>
      <QueryBoundary
        query={q}
        isEmpty={(d) => d.registros.length === 0}
        emptyText="No hay registros con error."
      >
        {(d) => (
          <Table
            size="small"
            rowKey={(r) => `${r.tabla}-${r.id}`}
            dataSource={d.registros}
            pagination={{ pageSize: 8, size: 'small' }}
            columns={[
              { title: 'Tabla', dataIndex: 'tabla', width: 100 },
              { title: 'ID', dataIndex: 'id', width: 120 },
              { title: 'Problema', dataIndex: 'problema' },
              {
                title: 'Campos',
                render: (_, r) =>
                  Object.entries(r.campos ?? {})
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · '),
              },
            ]}
          />
        )}
      </QueryBoundary>
    </section>
  );
}
