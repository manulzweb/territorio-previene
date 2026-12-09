import { Alert, Button, Descriptions, Drawer, Grid, Progress, Space, Statistic, Tag, Typography } from 'antd';
import { useState } from 'react';
import { describeError } from '@/shared/api/client';
import type { InmuebleFicha, SimulacionInmueble } from '@/shared/api/types';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { QueryBoundary } from '@/shared/ui/states';
import { formatScore } from '@/config/format';
import { useInmueble } from '../queries/inmuebles';
import { useSimularInmueble } from '../queries/simulacion';

const COMPONENTES: { key: 'A' | 'VF' | 'VS' | 'E'; label: string }[] = [
  { key: 'A', label: 'Amenaza' },
  { key: 'VF', label: 'Vulnerabilidad física' },
  { key: 'VS', label: 'Vulnerabilidad social' },
  { key: 'E', label: 'Exposición' },
];
const BANDERAS: Record<string, string> = {
  dato_imputado: 'Dato imputado',
  construccion_nueva_sin_visita: 'Construcción 2026 sin visita',
  coordenada_corregida: 'Coordenada corregida',
};
const PRESETS = [
  { key: 'coef_A', label: 'Obra de control (amenaza ×0,6)', value: 0.6 },
  { key: 'coef_VF', label: 'Mejoramiento estructural (VF ×0,5)', value: 0.5 },
  { key: 'coef_E', label: 'Reubicación (exposición = 0)', value: 0 },
] as const;

function WhatIf({ id }: { id: string }) {
  const sim = useSimularInmueble();
  const [result, setResult] = useState<SimulacionInmueble | null>(null);
  return (
    <section aria-label="Simulador what-if">
      <Typography.Title level={5}>¿Qué pasaría si…?</Typography.Title>
      <Space wrap>
        {PRESETS.map((p) => (
          <Button
            key={p.key}
            loading={sim.isPending && sim.variables?.body?.cambios?.[p.key] !== undefined}
            onClick={() =>
              sim.mutate(
                { params: { path: { id } }, body: { cambios: { [p.key]: p.value } } },
                { onSuccess: setResult },
              )
            }
          >
            {p.label}
          </Button>
        ))}
      </Space>
      {sim.isError && (
        <Alert style={{ marginTop: 8 }} type="warning" showIcon title={describeError(sim.error)} />
      )}
      {result && (
        <div style={{ marginTop: 12 }}>
          <Space size="large" align="start">
            <Statistic
              title="Antes"
              value={formatScore(result.puntajeAntes)}
              suffix={<RiskBadge level={result.nivelAntes} />}
            />
            <Statistic
              title="Después"
              value={formatScore(result.puntajeDespues)}
              suffix={<RiskBadge level={result.nivelDespues} />}
            />
          </Space>
          <div style={{ marginTop: 8 }}>
            <ProvenanceTag kind="escenario_simulado" />
          </div>
        </div>
      )}
    </section>
  );
}

function Body({ f, canSimulate }: { f: InmuebleFicha; canSimulate: boolean }) {
  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Space wrap>
        <RiskBadge level={f.nivel} score={f.puntaje} />
        <Tag>Posición {f.posicion}</Tag>
        <ProvenanceTag kind="calculado" />
        {f.methodId?.startsWith('FIXTURE') && <ProvenanceTag kind="fixture" />}
      </Space>
      {f.banderas.length > 0 && (
        <Space wrap aria-label="Banderas">
          {f.banderas.map((b) => (
            <Tag key={b} color="gold">
              {BANDERAS[b] ?? b}
            </Tag>
          ))}
        </Space>
      )}
      <Descriptions size="small" column={1} bordered>
        <Descriptions.Item label="Dirección aproximada">{f.direccion_aprox}</Descriptions.Item>
        <Descriptions.Item label="Barrio · localidad">
          {f.barrio} · {f.localidad}
        </Descriptions.Item>
        <Descriptions.Item label="Zona · amenaza">
          {f.id_zona} · {f.tipo_amenaza.replace('_', ' ')}
        </Descriptions.Item>
        <Descriptions.Item label="Personas">
          {f.personas} (menores de 5: {f.menores_5 ?? 0}, mayores: {f.adultos_mayores ?? 0}, discapacidad:{' '}
          {f.personas_discapacidad ?? 0})
        </Descriptions.Item>
      </Descriptions>
      <section aria-label="Componentes del riesgo">
        <Typography.Title level={5}>Componentes del riesgo</Typography.Title>
        {COMPONENTES.map((c) => {
          const v = f.componentes?.[c.key] ?? 0;
          return (
            <div key={c.key}>
              <Typography.Text>{c.label}</Typography.Text>
              <Progress
                percent={Math.round(v * 100)}
                size="small"
                strokeColor="var(--pv-primary)"
                aria-label={c.label}
              />
            </div>
          );
        })}
      </section>
      <section aria-label="Variables que más aportan">
        <Typography.Title level={5}>Qué más subió el puntaje</Typography.Title>
        <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
          Aporte marginal en puntos: puntaje actual menos el puntaje si esa variable valiera cero.
        </Typography.Paragraph>
        <ol style={{ paddingInlineStart: 20, margin: 0 }}>
          {(f.aportes ?? []).slice(0, 5).map((a) => (
            <li key={a.variable}>
              {a.variable}: <strong>+{formatScore(a.aporte ?? 0)}</strong>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="Datos de entrada">
        <Typography.Title level={5}>Datos de entrada</Typography.Title>
        <Descriptions size="small" column={1}>
          {f.variables.map((v) => (
            <Descriptions.Item key={v.nombre} label={v.nombre}>
              {v.valor}{' '}
              <Tag
                color={
                  v.naturaleza === 'imputado' ? 'gold' : v.naturaleza === 'estimado' ? 'blue' : 'default'
                }
              >
                {v.naturaleza}
              </Tag>
            </Descriptions.Item>
          ))}
        </Descriptions>
      </section>
      {canSimulate && <WhatIf id={f.id_inmueble ?? ''} />}
    </Space>
  );
}

export function InmuebleDrawer({
  id,
  onClose,
  canSimulate,
}: {
  id?: string;
  onClose: () => void;
  canSimulate: boolean;
}) {
  const q = useInmueble(id);
  const screens = Grid.useBreakpoint();
  const mobile = !screens.md;
  return (
    <Drawer
      open={Boolean(id)}
      onClose={onClose}
      title={id ? `Inmueble ${id}` : ''}
      placement={mobile ? 'bottom' : 'right'}
      size={mobile ? '70%' : 440}
      mask={false}
      destroyOnHidden
    >
      {id && <QueryBoundary query={q}>{(f) => <Body f={f} canSimulate={canSimulate} />}</QueryBoundary>}
    </Drawer>
  );
}
