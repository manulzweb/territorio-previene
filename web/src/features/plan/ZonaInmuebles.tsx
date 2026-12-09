import { Link } from '@tanstack/react-router';
import { Table } from 'antd';
import type { InmuebleFeature } from '@/shared/api/types';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { QueryBoundary } from '@/shared/ui/states';
import { formatInt, formatScore } from '@/config/format';
import { useInmuebles } from '../territorio/queries/inmuebles';

/** Inmuebles cubiertos por la zona (ordenados por prioridad), con enlace a su ubicación en el mapa. */
export function ZonaInmuebles({ idZona }: { idZona: string }) {
  const q = useInmuebles({ zona: idZona });
  return (
    <QueryBoundary
      query={q}
      isEmpty={(d) => d.features.length === 0}
      emptyText="La zona no tiene inmuebles en la edición vigente."
    >
      {(d) => (
        <Table<InmuebleFeature>
          size="small"
          rowKey={(r) => r.properties.id_inmueble}
          dataSource={d.features}
          pagination={{ pageSize: 8, size: 'small', showTotal: (t) => `${formatInt(t)} inmuebles cubiertos` }}
          caption={`Inmuebles cubiertos en ${idZona}`}
          columns={[
            { title: '#', width: 56, render: (_, r) => r.properties.posicion },
            { title: 'Inmueble', render: (_, r) => r.properties.id_inmueble },
            { title: 'Barrio', render: (_, r) => r.properties.barrio },
            { title: 'Personas', align: 'right', render: (_, r) => formatInt(r.properties.personas) },
            {
              title: 'Nivel',
              render: (_, r) => <RiskBadge level={r.properties.nivel} score={r.properties.puntaje} />,
            },
            { title: 'Puntaje', align: 'right', render: (_, r) => formatScore(r.properties.puntaje) },
            {
              title: 'Mapa',
              render: (_, r) => (
                <Link
                  to="/planificador/territorio"
                  search={{ zona: idZona, sel: r.properties.id_inmueble }}
                  aria-label={`Ver ${r.properties.id_inmueble} en el mapa`}
                >
                  Ver en el mapa
                </Link>
              ),
            },
          ]}
        />
      )}
    </QueryBoundary>
  );
}
