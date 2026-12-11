import { ArrowRightOutlined, EnvironmentOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PageContainer } from '@/app/Shell';
import { RiskGlyph } from '@/brand/RiskGlyph';
import { formatInt, formatPct } from '@/config/format';
import { queries } from '@/lib/api/queries';
import { RISK_LEVELS, type LevelCounts } from '@/lib/api/types';
import { LEVEL_LABEL } from '@/lib/labels';
import { RISK_HEX } from '@/lib/tokens';
import { EmptyState, QueryBoundary } from '@/ui/states';
import { MeasureTag } from './MeasureTag';
import styles from './SummaryPage.module.css';

function RiskProfile({ counts }: { counts: LevelCounts }) {
  const total = RISK_LEVELS.reduce((sum, level) => sum + counts[level], 0);
  return (
    <>
      <p className={styles.total}>
        <strong>{formatInt(total)}</strong> viviendas analizadas
      </p>
      <ul className={styles.riskProfile}>
        {RISK_LEVELS.map((level) => {
          const share = total ? counts[level] / total : 0;
          return (
            <li key={level}>
              <Link to="/planner/territory" search={{ level }} className={styles.riskRow}>
                <span className={styles.riskLabel}>
                  <RiskGlyph level={level} size={12} /> {LEVEL_LABEL[level]}
                </span>
                <strong>{formatInt(counts[level])}</strong>
                <span className={styles.share}>{formatPct(share)}</span>
                <span className={styles.track} aria-hidden>
                  <span style={{ width: `${share * 100}%`, backgroundColor: RISK_HEX[level] }} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function SummaryPage() {
  const summary = useQuery(queries.planSummary());
  const plan = useQuery(queries.plan());
  const indicators = useQuery(queries.indicators());

  return (
    <PageContainer>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1>Resumen del territorio</h1>
          <QueryBoundary query={summary}>
            {({ target }) => (
              <p className={styles.outcome}>
                El plan proyecta que <strong>{formatInt(target.criticalLowered)} viviendas</strong> saldrían
                de riesgo crítico.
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
        </div>
        {summary.data && (
          <div className={styles.impact}>
            <h2>Viviendas en riesgo crítico</h2>
            <dl className={styles.impactValues}>
              <div>
                <dt>Actual</dt>
                <dd>{formatInt(summary.data.target.criticalBefore)}</dd>
              </div>
              <div>
                <dt>Proyección</dt>
                <dd>{formatInt(summary.data.target.criticalAfter)}</dd>
              </div>
            </dl>
          </div>
        )}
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
            {({ propertiesByLevel }) => <RiskProfile counts={propertiesByLevel} />}
          </QueryBoundary>
        </section>
      </div>
    </PageContainer>
  );
}
