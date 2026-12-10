import { DownloadOutlined } from '@ant-design/icons';
import { Button, Space, Table, Tag, type TableColumnsType } from 'antd';
import { PageContainer } from '@/app/Shell';
import { formatInt, formatPct } from '@/config/format';
import { OperationsSection } from '@/features/admin/OperationsSection';
import { PageHeader } from '@/ui/PageHeader';
import { QueryBoundary } from '@/ui/states';
import { allZonesReportUrl, useZones, zoneReportUrl } from './api';

const MEASURE_LABEL = {
  relocate: 'Reubicar',
  mitigate: 'Mitigar',
  monitor_control: 'Vigilar y controlar',
  communicate: 'Comunicar',
} as const;

type ReportZone = NonNullable<ReturnType<typeof useZones>['data']>[number];

const COLUMNS: TableColumnsType<ReportZone> = [
  { title: 'Prioridad', dataIndex: 'priority', align: 'right', width: 84 },
  {
    title: 'Zona',
    key: 'zone',
    render: (_, zone) => <strong>{zone.zoneName ?? zone.zoneId}</strong>,
  },
  {
    title: 'Medida',
    dataIndex: 'measure',
    render: (measure: ReportZone['measure']) => <Tag>{MEASURE_LABEL[measure]}</Tag>,
  },
  {
    title: 'Críticos con el plan',
    key: 'critical',
    render: (_, zone) =>
      `${formatInt(zone.target?.criticalBefore ?? 0)} → ${formatInt(zone.target?.criticalAfter ?? 0)}`,
  },
  {
    title: 'Altos o críticos',
    key: 'share',
    align: 'right',
    render: (_, zone) => formatPct(zone.highCriticalShare ?? 0),
  },
  {
    title: 'Reporte',
    key: 'report',
    render: (_, zone) => (
      <Space wrap>
        <Button
          icon={<DownloadOutlined />}
          href={zoneReportUrl(zone.zoneId)}
          download
          aria-label={`Descargar PDF de ${zone.zoneId}`}
        >
          PDF
        </Button>
        <Button
          href={zoneReportUrl(zone.zoneId, true)}
          download
          aria-label={`Descargar PDF de ${zone.zoneId} con resumen de IA local`}
          title="Agrega un resumen en lenguaje claro escrito por QVAC (puede tardar). Si QVAC no está disponible, sale sin resumen."
        >
          PDF con IA
        </Button>
      </Space>
    ),
  },
];

export default function ReportsPage() {
  const zones = useZones();
  return (
    <PageContainer>
      <PageHeader
        title="Reportes para imprimir"
        description="Descargue en PDF el riesgo y el plan de cada zona, o todas juntas. Sirven para reuniones y comités."
        actions={
          <Button type="primary" icon={<DownloadOutlined />} href={allZonesReportUrl()} download>
            Descargar todas las zonas
          </Button>
        }
      />
      <OperationsSection title="Zonas en orden de intervención">
        <QueryBoundary query={zones}>
          {(data) => (
            <Table
              size="small"
              rowKey="zoneId"
              columns={COLUMNS}
              dataSource={[...data].sort((a, b) => a.priority - b.priority)}
              pagination={false}
              scroll={{ x: 760 }}
              locale={{ emptyText: 'No hay zonas con plan de prevención' }}
            />
          )}
        </QueryBoundary>
      </OperationsSection>
    </PageContainer>
  );
}
