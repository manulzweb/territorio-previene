import { Col, Row, Space, Statistic, Table, Typography } from 'antd';
import { lazy, Suspense } from 'react';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { LoadingState, QueryBoundary } from '@/shared/ui/states';
import { formatInt } from '@/config/format';
import { useIndicadores } from '../territorio/queries/simulacion';

const LevelsChart = lazy(() => import('@/shared/ui/LevelsChart'));

export default function IndicadoresPage() {
  const q = useIndicadores();
  return (
    <Space orientation="vertical" size={12} style={{ width: '100%', padding: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Indicadores
      </Typography.Title>
      <QueryBoundary query={q}>
        {(d) => (
          <>
            <ProvenanceTag kind={d.procedencia} />
            <Row gutter={[16, 16]}>
              {(['bajo', 'medio', 'alto', 'critico'] as const).map((n) => (
                <Col key={n} xs={12} md={6}>
                  <Statistic title={`Inmuebles · ${n}`} value={formatInt(d.inmueblesPorNivel[n])} />
                  <Typography.Text type="secondary">
                    {formatInt(d.personasPorNivel[n])} personas
                  </Typography.Text>
                </Col>
              ))}
            </Row>
            <Suspense fallback={<LoadingState rows={3} />}>
              <LevelsChart series={[{ serie: 'Inmuebles', conteo: d.inmueblesPorNivel }]} />
            </Suspense>
            {d.metaReduccion && (
              <section aria-label="Meta de reducción">
                <Typography.Title level={4}>Meta de reducción con el plan de prevención</Typography.Title>
                <Space style={{ marginBottom: 8 }}>
                  <ProvenanceTag kind="escenario_proyectado" />
                </Space>
                <Row gutter={[16, 16]}>
                  <Col xs={12} md={6}>
                    <Statistic
                      title="Inmuebles críticos hoy"
                      value={formatInt(d.metaReduccion.criticosAntes)}
                    />
                  </Col>
                  <Col xs={12} md={6}>
                    <Statistic
                      title="Críticos tras el plan"
                      value={formatInt(d.metaReduccion.criticosDespues)}
                    />
                  </Col>
                  <Col xs={12} md={6}>
                    <Statistic
                      title="Críticos que bajan de nivel"
                      value={formatInt(d.metaReduccion.criticosQueBajan)}
                    />
                  </Col>
                  <Col xs={12} md={6}>
                    <Statistic
                      title="Personas que bajan de nivel"
                      value={formatInt(d.metaReduccion.personasQueBajan)}
                    />
                  </Col>
                </Row>
                <Table
                  size="small"
                  style={{ marginTop: 12 }}
                  pagination={false}
                  rowKey="grupo"
                  caption="Población vulnerable en inmuebles críticos, antes y después del plan"
                  dataSource={[
                    {
                      grupo: 'Menores de 5 años',
                      a: d.metaReduccion.vulnerablesCriticoAntes.menores5,
                      d: d.metaReduccion.vulnerablesCriticoDespues.menores5,
                    },
                    {
                      grupo: 'Adultos mayores',
                      a: d.metaReduccion.vulnerablesCriticoAntes.adultosMayores,
                      d: d.metaReduccion.vulnerablesCriticoDespues.adultosMayores,
                    },
                    {
                      grupo: 'Personas con discapacidad',
                      a: d.metaReduccion.vulnerablesCriticoAntes.discapacidad,
                      d: d.metaReduccion.vulnerablesCriticoDespues.discapacidad,
                    },
                  ]}
                  columns={[
                    { title: 'Grupo', dataIndex: 'grupo' },
                    { title: 'Antes', dataIndex: 'a', align: 'right' },
                    { title: 'Después', dataIndex: 'd', align: 'right' },
                  ]}
                />
              </section>
            )}
            <Typography.Title level={5}>Población vulnerable en riesgo crítico</Typography.Title>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={8}>
                <Statistic title="Menores de 5 años" value={formatInt(d.vulnerablesEnCritico.menores5)} />
              </Col>
              <Col xs={24} md={8}>
                <Statistic title="Adultos mayores" value={formatInt(d.vulnerablesEnCritico.adultosMayores)} />
              </Col>
              <Col xs={24} md={8}>
                <Statistic
                  title="Personas con discapacidad"
                  value={formatInt(d.vulnerablesEnCritico.discapacidad)}
                />
              </Col>
            </Row>
          </>
        )}
      </QueryBoundary>
    </Space>
  );
}
