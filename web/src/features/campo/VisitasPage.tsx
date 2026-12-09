import { Button, Space, Typography } from 'antd';
import { useState } from 'react';
import { ProvenanceTag } from '@/shared/ui/ProvenanceTag';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { QueryBoundary } from '@/shared/ui/states';
import { InmuebleDrawer } from '../territorio/components/InmuebleDrawer';
import { useVisitas } from '../territorio/queries/inmuebles';
import styles from './VisitasPage.module.css';

/** Inicio operativo: agenda de visitas pendientes ordenada por prioridad (mobile-first). */
export default function VisitasPage() {
  const q = useVisitas();
  const [sel, setSel] = useState<string>();
  return (
    <div style={{ padding: 12, maxWidth: 720, margin: '0 auto' }}>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Visitas pendientes
      </Typography.Title>
      <Space style={{ marginBottom: 8 }}>
        <ProvenanceTag kind="calculado" />
      </Space>
      <QueryBoundary
        query={q}
        isEmpty={(d) => d.length === 0}
        emptyText="No tiene visitas pendientes en su zona."
      >
        {(visitas) => (
          <ol className={styles.list} aria-label="Visitas pendientes por prioridad">
            {[...visitas]
              .sort((x, y) => x.prioridad - y.prioridad)
              .map((v) => (
                <li key={v.id} className={styles.item}>
                  <div>
                    <Typography.Text strong>
                      {v.id_inmueble} · {v.barrio ?? ''}
                    </Typography.Text>
                    <div>{v.direccion_aprox}</div>
                    <div>{v.motivo}</div>
                    {v.nivel && <RiskBadge level={v.nivel} />}
                  </div>
                  <Button onClick={() => setSel(v.id_inmueble)}>Ver ficha</Button>
                </li>
              ))}
          </ol>
        )}
      </QueryBoundary>
      <InmuebleDrawer id={sel} canSimulate={false} onClose={() => setSel(undefined)} />
    </div>
  );
}
