import { ArrowRightOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Button, Descriptions, Statistic, Table, Tag, type TableColumnsType } from 'antd';
import { useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt, formatPct } from '@/config/format';
import { queries } from '@/lib/api/queries';
import type { Ingestion } from '@/lib/api/types';
import { ROLE_LABEL } from '@/lib/labels';
import { LevelDistribution } from '@/ui/LevelDistribution';
import shared from '@/ui/shared.module.css';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, QueryBoundary } from '@/ui/states';
import styles from './Operations.module.css';
import { STATUS } from './ingestions/model';
import { OperationsSection } from './OperationsSection';
import { QualityFunnel } from './QualityFunnel';

const INGESTIONS_PATH = '/admin/ingestions';

function IngestionErrors({ ingestionId }: { ingestionId: string }) {
  const q = useQuery(queries.ingestionErrors(ingestionId));
  return (
    <div className={styles.body} id="edition-errors">
      <h3>Registros con problemas · {ingestionId.slice(0, 8)}</h3>
      <QueryBoundary query={q}>
        {(data) =>
          data.records.length ? (
            <ul className={styles.rows}>
              {data.records.map((record) => (
                <li key={`${record.table}-${record.id}`}>
                  <strong>{record.id}</strong> · {record.problem}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Sin registros con problemas" />
          )
        }
      </QueryBoundary>
    </div>
  );
}

export default function AdminPage() {
  const kpis = useQuery(queries.adminKpis());
  const ingestions = useQuery(queries.ingestions());
  const [errorsFor, setErrorsFor] = useState<string | null>(null);
  const columns: TableColumnsType<Ingestion> = [
    {
      title: 'Cargada',
      key: 'created',
      render: (_, edition) => (
        <>
          {formatDateTime(edition.createdAt)}
          <span className={`${styles.block} ${styles.code}`}>{edition.id.slice(0, 8)}</span>
        </>
      ),
    },
    {
      title: 'Estado',
      dataIndex: 'status',
      render: (status: Ingestion['status'], edition) => {
        const tone = STATUS[status];
        return (
          <>
            <Tag color={tone.color}>{tone.label}</Tag>
            {edition.rejectionReason && <div className={styles.muted}>{edition.rejectionReason}</div>}
          </>
        );
      },
    },
    {
      title: 'Inmuebles válidos',
      key: 'properties',
      align: 'right',
      render: (_, edition) => (
        <Button
          type="link"
          size="small"
          onClick={() => setErrorsFor(errorsFor === edition.id ? null : edition.id)}
          aria-expanded={errorsFor === edition.id}
          aria-controls={errorsFor === edition.id ? 'edition-errors' : undefined}
        >
          {formatInt(edition.report?.summary?.propertiesValid)}
          <span className={shared.visuallyHidden}>
            {' '}
            válidos: ver registros con problemas de la edición {edition.id.slice(0, 8)}
          </span>
        </Button>
      ),
    },
    { title: 'Publicada', dataIndex: 'publishedAt', render: formatDateTime },
    {
      title: 'Acciones',
      key: 'actions',
      align: 'right',
      render: (_, edition) =>
        edition.status === 'in_review' && (
          <Button type="link" size="small" href={`${INGESTIONS_PATH}?id=${edition.id}`}>
            Revisar y publicar
          </Button>
        ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Calidad de datos y publicación"
        description="Consulte la edición vigente y el resultado de las validaciones."
        actions={
          <Button type="primary" href={INGESTIONS_PATH} icon={<ArrowRightOutlined />} iconPlacement="end">
            Carga de datos
          </Button>
        }
      />
      <QueryBoundary query={kpis}>
        {(k) => {
          const { platform } = k as typeof k & { platform?: { activeUsersByRole?: Record<string, number> } };
          const summary = k.quality?.summary;
          const metrics = [
            {
              label: 'Edición vigente',
              value: k.edition?.status ? STATUS[k.edition.status].label : 'Ninguna',
              help: k.edition
                ? `${k.edition.methodId ?? ''} · ${formatDateTime(k.edition.lastUploadAt)}`
                : 'Cargue la primera edición',
            },
            {
              label: 'Inmuebles válidos',
              value: formatInt(summary?.propertiesValid),
              help: `de ${formatInt(summary?.propertiesReceived)} recibidos`,
            },
            {
              label: 'Hogares · personas',
              value: `${formatInt(summary?.households)} · ${formatInt(summary?.people)}`,
              help: `${formatInt(summary?.zones)} zonas de amenaza`,
            },
            {
              label: 'Datos imputados',
              value: k.imputedPct == null ? '—' : formatPct(k.imputedPct / 100),
              help: 'Identificados en el reporte de calidad',
            },
          ];
          return (
            <>
              <div className={styles.metrics}>
                {metrics.map((metric) => (
                  <div key={metric.label} className={styles.metric}>
                    <Statistic title={metric.label} value={metric.value} />
                    <div className={styles.muted}>{metric.help}</div>
                  </div>
                ))}
              </div>
              <div className={styles.split}>
                <OperationsSection
                  title="Reporte del pipeline de calidad"
                  summary={
                    summary &&
                    `${formatInt(summary.duplicates)} duplicados · ${formatInt(summary.coordinatesCorrected)} coordenadas · ${formatInt(summary.neighborhoodsNormalized)} barrios · ${formatInt(summary.blanksHandled)} vacíos`
                  }
                >
                  <div className={styles.body}>
                    {k.quality ? (
                      <QualityFunnel report={k.quality} />
                    ) : (
                      <EmptyState title="Sin reporte todavía" />
                    )}
                  </div>
                </OperationsSection>
                <div className={styles.stack}>
                  {k.propertiesByLevel && (
                    <OperationsSection title="Riesgo calculado (edición vigente)">
                      <div className={styles.body}>
                        <LevelDistribution counts={k.propertiesByLevel} compact />
                      </div>
                    </OperationsSection>
                  )}
                  {platform?.activeUsersByRole && (
                    <OperationsSection title="Usuarios activos por rol">
                      <div className={styles.body}>
                        <Descriptions
                          size="small"
                          column={1}
                          items={Object.entries(platform.activeUsersByRole).map(([role, count]) => ({
                            key: role,
                            label: ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role,
                            children: formatInt(count),
                          }))}
                        />
                      </div>
                    </OperationsSection>
                  )}
                </div>
              </div>
            </>
          );
        }}
      </QueryBoundary>
      <OperationsSection title="Ediciones de datos">
        <QueryBoundary query={ingestions}>
          {(list) => (
            <Table
              rowKey="id"
              size="small"
              columns={columns}
              dataSource={list}
              pagination={false}
              scroll={{ x: 650 }}
              locale={{ emptyText: 'No hay ediciones cargadas' }}
            />
          )}
        </QueryBoundary>
        {errorsFor && <IngestionErrors ingestionId={errorsFor} />}
      </OperationsSection>
    </PageContainer>
  );
}
