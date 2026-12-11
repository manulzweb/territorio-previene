import { ArrowRightOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { MeasureTag } from './MeasureTag';
import styles from './SummaryPage.module.css';

export default function SummaryPage() {
  const summary = useQuery(queries.planSummary());
  const plan = useQuery(queries.plan());
  const indicators = useQuery(queries.indicators());

  return (
    <PageContainer>
      <header className={styles.hero}>
        <h1>Resumen del territorio</h1>
        <QueryBoundary query={summary}>
          {({ target }) => (
            <p className={styles.outcome}>
              Con el plan, las viviendas en riesgo crítico pasarían de{' '}
              <strong>
                {formatInt(target.criticalBefore)} a {formatInt(target.criticalAfter)}
              </strong>
              .
            </p>
          )}
        </QueryBoundary>
        <div className={styles.actions}>
          <Link to="/planner/plan" className={styles.primary}>
            Ver el plan <ArrowRightOutlined aria-hidden />
          </Link>
          <Link to="/planner/territory" className={styles.secondary}>
            <EnvironmentOutlined aria-hidden /> Abrir mapa
          </Link>
        </div>
      </header>
      <div className={styles.grid}>
        <section className={styles.card} aria-labelledby="summary-priorities">
          <h2 id="summary-priorities">Dónde actuar primero</h2>
          <QueryBoundary query={plan}>
            {(zones) =>
              zones.length ? (
                <ol className={styles.priorities}>
                  {[...zones]
                    .sort((a, b) => a.priority - b.priority)
                    .slice(0, 5)
                    .map((zone) => (
                      <li key={zone.zoneId}>
                        <Link
                          to="/planner/territory"
                          search={{ zoneId: zone.zoneId }}
                          className={styles.zone}
                        >
                          <span className={styles.rank}>{zone.priority}</span>
                          <strong>{zone.zoneName || zone.zoneId}</strong>
                          <MeasureTag measure={zone.measure} />
                          <ArrowRightOutlined aria-hidden />
                        </Link>
                      </li>
                    ))}
                </ol>
              ) : (
                <EmptyState title="Aún no hay zonas priorizadas" />
              )
            }
          </QueryBoundary>
        </section>
        <section className={styles.card} aria-labelledby="summary-risk">
          <h2 id="summary-risk">Riesgo actual</h2>
          <QueryBoundary query={indicators}>
            {({ propertiesByLevel: counts }) => (
              <>
                <p className={styles.total}>
                  <strong>{formatInt(counts.low + counts.medium + counts.high + counts.critical)}</strong>{' '}
                  viviendas analizadas
                </p>
                <LevelDistribution counts={counts} />
              </>
            )}
          </QueryBoundary>
        </section>
      </div>
    </PageContainer>
  );
}
