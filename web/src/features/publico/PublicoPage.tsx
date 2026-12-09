import { Alert, Descriptions, Select, Space, Table, Typography } from 'antd';
import { lazy, Suspense, useMemo, useState } from 'react';
import { $api } from '@/shared/api/client';
import type { PublicoAgregados } from '@/shared/api/types';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { LoadingState, QueryBoundary } from '@/shared/ui/states';
import { formatInt } from '@/config/format';
import styles from './PublicoPage.module.css';

const PublicoMap = lazy(() => import('./PublicoMap'));
type Unidad = PublicoAgregados['unidades'][number];

export default function PublicoPage() {
  const q = $api.useQuery('get', '/publico/agregados', { params: { query: { nivelTerritorial: 'zona' } } });
  const [sel, setSel] = useState<string>();
  const unidades = q.data?.unidades;
  const current = useMemo(() => unidades?.find((u) => u.codigo === sel), [unidades, sel]);
  return (
    <div className={styles.root}>
      <aside className={styles.side} aria-label="Consulta territorial">
        <Typography.Title level={3} style={{ marginTop: 0 }}>
          Riesgo por zona
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Información agregada por zona. No se muestran datos de hogares ni de inmuebles individuales.
        </Typography.Paragraph>
        <QueryBoundary
          query={q}
          isEmpty={(d) => d.unidades.length === 0}
          emptyText="No hay información pública disponible."
        >
          {(d) => (
            <Space orientation="vertical" size={12} style={{ width: '100%' }}>
              <ProvenanceTag kind={d.procedencia} />
              <Select
                showSearch
                allowClear
                style={{ width: '100%' }}
                placeholder="Buscar zona o barrio"
                aria-label="Buscar zona"
                optionFilterProp="label"
                value={sel}
                onChange={setSel}
                options={d.unidades.map((u) => ({ value: u.codigo, label: `${u.codigo} · ${u.nombre}` }))}
              />
              {current ? (
                <Detalle u={current} />
              ) : (
                <Alert type="info" showIcon title="Seleccione una zona en el mapa o en la lista." />
              )}
              <Table<Unidad>
                size="small"
                rowKey="codigo"
                pagination={false}
                dataSource={d.unidades}
                caption="Alternativa en tabla al mapa"
                onRow={(r) => ({ onClick: () => setSel(r.codigo) })}
                columns={[
                  { title: 'Zona', dataIndex: 'codigo', width: 72 },
                  { title: 'Nivel', render: (_, r) => <RiskBadge level={r.nivel} /> },
                  { title: 'Inmuebles', align: 'right', render: (_, r) => formatInt(r.inmuebles) },
                ]}
              />
            </Space>
          )}
        </QueryBoundary>
      </aside>
      <main className={styles.map}>
        <Suspense fallback={<LoadingState rows={2} />}>
          {q.data && <PublicoMap unidades={q.data.unidades} onSelect={setSel} />}
        </Suspense>
      </main>
    </div>
  );
}

function Detalle({ u }: { u: Unidad }) {
  return (
    <section aria-label={`Zona ${u.codigo}`}>
      <Descriptions size="small" column={1} bordered title={u.nombre}>
        <Descriptions.Item label="Nivel de riesgo de la zona">
          <RiskBadge level={u.nivel} />
        </Descriptions.Item>
        <Descriptions.Item label="Inmuebles en la zona">{formatInt(u.inmuebles)}</Descriptions.Item>
      </Descriptions>
      <Typography.Title level={5}>Recomendaciones generales</Typography.Title>
      <ul style={{ paddingInlineStart: 18, margin: 0 }}>
        {(u.recomendaciones ?? []).map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {u.alertaActiva && (
        <Alert
          style={{ marginTop: 8 }}
          type="warning"
          showIcon
          title="Alerta pública activa para esta zona."
        />
      )}
    </section>
  );
}
