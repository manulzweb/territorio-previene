import { Alert, Button, Checkbox, Col, Row, Space, Statistic, Table, Typography } from 'antd';
import { lazy, Suspense, useState } from 'react';
import type { SimulacionPlan } from '@/shared/api/types';
import { describeError } from '@/shared/api/client';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { LoadingState, QueryBoundary } from '@/shared/ui/states';
import { formatInt } from '@/config/format';
import { usePlan, useSimularPlan } from '../territorio/queries/simulacion';

const LevelsChart = lazy(() => import('@/shared/ui/LevelsChart'));

function Result({ r }: { r: SimulacionPlan }) {
  const goal = r.criticosQueBajan;
  const v0 = r.vulnerablesCriticoAntes;
  const v1 = r.vulnerablesCriticoDespues;
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }} data-testid="sim-result">
      <ProvenanceTag kind="escenario_proyectado" />
      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}>
          <Statistic title="Críticos antes" value={formatInt(r.antes.critico)} />
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="Críticos después" value={formatInt(r.despues.critico)} />
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="Críticos que bajan de nivel" value={formatInt(goal)} />
        </Col>
        <Col xs={12} md={6}>
          <Statistic title="Personas que bajan de nivel" value={formatInt(r.personasQueBajan)} />
        </Col>
      </Row>
      <Suspense fallback={<LoadingState rows={3} />}>
        <LevelsChart
          series={[
            { serie: 'Antes', conteo: r.antes },
            { serie: 'Después', conteo: r.despues },
          ]}
        />
      </Suspense>
      {v0 && v1 && (
        <Table
          size="small"
          pagination={false}
          rowKey="grupo"
          caption="Población vulnerable en inmuebles críticos"
          dataSource={[
            { grupo: 'Menores de 5 años', a: v0.menores5, d: v1.menores5 },
            { grupo: 'Adultos mayores', a: v0.adultosMayores, d: v1.adultosMayores },
            { grupo: 'Personas con discapacidad', a: v0.discapacidad, d: v1.discapacidad },
          ]}
          columns={[
            { title: 'Grupo', dataIndex: 'grupo' },
            { title: 'Antes', dataIndex: 'a', align: 'right' },
            { title: 'Después', dataIndex: 'd', align: 'right' },
          ]}
        />
      )}
      <Alert
        type="warning"
        showIcon
        title="Supuestos declarados"
        description={
          <ul style={{ margin: 0, paddingInlineStart: 18 }}>
            {r.supuestos.map((s) => (
              <li key={s.nombre}>
                {s.nombre}: {s.valor}
              </li>
            ))}
          </ul>
        }
      />
    </Space>
  );
}

export default function SimulacionPage() {
  const plan = usePlan();
  const sim = useSimularPlan();
  const [zonas, setZonas] = useState<string[]>([]);
  return (
    <Space orientation="vertical" size={12} style={{ width: '100%', padding: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Simulación de intervenciones y meta de reducción
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
        El Risk Engine del servidor recalcula el puntaje con las medidas aplicadas. Esta pantalla solo
        presenta el resultado.
      </Typography.Paragraph>
      <QueryBoundary query={plan} isEmpty={(d) => d.length === 0}>
        {(rows) => (
          <fieldset style={{ border: '1px solid var(--pv-border)', borderRadius: 6 }}>
            <legend style={{ fontSize: 13 }}>Zonas a intervenir (vacío = todas)</legend>
            <Checkbox.Group
              value={zonas}
              onChange={(v) => setZonas(v)}
              options={rows.map((r) => ({ value: r.id_zona ?? '', label: r.id_zona ?? '' }))}
            />
          </fieldset>
        )}
      </QueryBoundary>
      <Button type="primary" loading={sim.isPending} onClick={() => sim.mutate({ body: { zonas } })}>
        Simular intervención
      </Button>
      {sim.isError && <Alert type="error" showIcon title={describeError(sim.error)} />}
      {sim.data && <Result r={sim.data} />}
    </Space>
  );
}
