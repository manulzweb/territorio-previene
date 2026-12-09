import { Button, Table, type TableColumnsType } from 'antd';
import type { InmuebleFeature } from '@/shared/api/types';
import { RiskBadge } from '@/shared/ui/RiskBadge';
import { formatScore } from '@/config/format';

/** Tabla priorizada: también es la alternativa accesible (teclado y lector de pantalla) al mapa. */
export function PriorityTable({
  data,
  selectedId,
  onSelect,
  loading,
}: {
  data: InmuebleFeature[];
  selectedId?: string;
  onSelect: (id: string) => void;
  loading?: boolean;
}) {
  const columns: TableColumnsType<InmuebleFeature> = [
    {
      title: '#',
      width: 56,
      dataIndex: ['properties', 'posicion'],
      sorter: (a, b) => a.properties.posicion - b.properties.posicion,
      defaultSortOrder: 'ascend',
    },
    {
      title: 'Inmueble',
      width: 112,
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          onClick={() => onSelect(r.properties.id_inmueble)}
          aria-label={`Abrir ficha de ${r.properties.id_inmueble}`}
        >
          {r.properties.id_inmueble}
        </Button>
      ),
    },
    {
      title: 'Barrio',
      dataIndex: ['properties', 'barrio'],
      ellipsis: true,
      sorter: (a, b) => a.properties.barrio.localeCompare(b.properties.barrio, 'es'),
    },
    { title: 'Zona', width: 72, dataIndex: ['properties', 'id_zona'] },
    {
      title: 'Nivel',
      width: 120,
      render: (_, r) => <RiskBadge level={r.properties.nivel} />,
      sorter: (a, b) => a.properties.puntaje - b.properties.puntaje,
    },
    {
      title: 'Puntaje',
      width: 80,
      align: 'right',
      render: (_, r) => formatScore(r.properties.puntaje),
      sorter: (a, b) => a.properties.puntaje - b.properties.puntaje,
    },
  ];
  return (
    <Table<InmuebleFeature>
      size="small"
      rowKey={(r) => r.properties.id_inmueble}
      columns={columns}
      dataSource={data}
      loading={loading}
      pagination={{ pageSize: 15, showSizeChanger: false, size: 'small', showTotal: (t) => `${t} inmuebles` }}
      rowClassName={(r) => (r.properties.id_inmueble === selectedId ? 'ant-table-row-selected' : '')}
      scroll={{ x: 'max-content' }}
      aria-label="Inmuebles priorizados"
    />
  );
}
