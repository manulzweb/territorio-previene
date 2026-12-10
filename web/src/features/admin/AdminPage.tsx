import { SHOW_PEOPLE } from '@/config/privacy';
import { ArrowRightOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Alert, Descriptions, Statistic } from 'antd';
import { PageContainer } from '@/app/Shell';
import { formatDateTime, formatInt, formatPct } from '@/config/format';
import { queries } from '@/lib/api/queries';
import { ROLE_LABEL } from '@/lib/labels';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { PageHeader } from '@/ui/PageHeader';
import { EmptyState, QueryBoundary } from '@/ui/states';
import styles from './Operations.module.css';
import { OperationsSection } from './OperationsSection';
import { QualityFunnel } from './QualityFunnel';

/** Admin home: which data the team is using, whether new data waits for review, and one clear next action. */
export default function AdminPage() {
  const kpis = useQuery(queries.adminKpis());
  const ingestions = useQuery(queries.ingestions());
  const pending = (ingestions.data ?? []).find((i) => i.status === 'in_review');

  return (
    <PageContainer>
      <PageHeader
        title="Estado de los datos"
        description="Qué datos está usando hoy el equipo y si están en orden."
        actions={
          <Link to="/admin/ingestions" className={styles.primaryLink}>
            Cargar datos nuevos <ArrowRightOutlined aria-hidden />
          </Link>
        }
      />
      {pending && (
        <Alert
          type="warning"
          showIcon
          title="Hay datos nuevos esperando su revisión"
          description={`Se subieron el ${formatDateTime(pending.createdAt)}. El equipo no los verá hasta que los publique.`}
          action={
            <Link to="/admin/ingestions" search={{ id: pending.id }} className={styles.primaryLink}>
              Revisar y publicar
            </Link>
          }
        />
      )}
      <QueryBoundary query={kpis}>
        {(k) => {
          const { platform } = k as typeof k & { platform?: { activeUsersByRole?: Record<string, number> } };
          const summary = k.quality?.summary;
          if (!k.edition) {
            return (
              <EmptyState title="Todavía no hay datos">
                Suba los archivos de inmuebles, hogares y zonas para que el equipo pueda empezar.{' '}
                <Link to="/admin/ingestions">Cargar datos</Link>
              </EmptyState>
            );
          }
          const metrics = [
            {
              label: 'Datos en uso',
              value: k.edition.status === 'published' ? 'Publicados' : 'Sin publicar',
              help: `Subidos el ${formatDateTime(k.edition.lastUploadAt)}`,
            },
            {
              label: 'Viviendas',
              value: formatInt(summary?.propertiesValid),
              help: `de ${formatInt(summary?.propertiesReceived)} que venían en el archivo`,
            },
            {
              label: SHOW_PEOPLE ? 'Hogares · personas' : 'Hogares',
              value: SHOW_PEOPLE
                ? `${formatInt(summary?.households)} · ${formatInt(summary?.people)}`
                : formatInt(summary?.households),
              help: `en ${formatInt(summary?.zones)} zonas de amenaza`,
            },
            {
              label: 'Datos completados',
              value: k.imputedPct == null ? '—' : formatPct(k.imputedPct / 100),
              help: 'Venían en blanco; se verifican en campo',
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
                <div className={styles.stack}>
                  {k.propertiesByLevel && (
                    <OperationsSection title="Nivel de riesgo de las viviendas">
                      <div className={styles.body}>
                        <LevelDistribution counts={k.propertiesByLevel} compact />
                      </div>
                    </OperationsSection>
                  )}
                  <OperationsSection
                    title="Qué se corrigió en los datos"
                    summary={
                      summary &&
                      `${formatInt(summary.duplicates)} repetidas · ${formatInt(summary.coordinatesCorrected)} ubicaciones · ${formatInt(summary.neighborhoodsNormalized)} barrios · ${formatInt(summary.blanksHandled)} datos en blanco`
                    }
                  >
                    <div className={styles.body}>
                      {k.quality ? (
                        <details className={styles.details}>
                          <summary>Ver el detalle</summary>
                          <QualityFunnel report={k.quality} />
                        </details>
                      ) : (
                        <EmptyState title="Sin revisión todavía" />
                      )}
                    </div>
                  </OperationsSection>
                </div>
                {platform?.activeUsersByRole && (
                  <OperationsSection title="Personas con acceso">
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
            </>
          );
        }}
      </QueryBoundary>
    </PageContainer>
  );
}
