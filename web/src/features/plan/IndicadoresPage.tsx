import { Col, Row, Space, Statistic, Typography } from 'antd';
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
