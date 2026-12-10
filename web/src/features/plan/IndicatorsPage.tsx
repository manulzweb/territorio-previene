import { useQuery } from '@tanstack/react-query';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { SHOW_PEOPLE } from '@/config/privacy';
import { queries } from '@/lib/api/queries';
import { PageHeader } from '@/ui/PageHeader';
import { QueryBoundary } from '@/ui/states';
import { Metric, PlanningSection } from './PlanningSection';
import { RiskDistribution } from './RiskDistribution';
import { ReductionTargetView } from './ReductionTarget';
import styles from './Planning.module.css';

/** Current published risk: properties and people by level, and vulnerable people in critical risk. */
export function CurrentSituation() {
  const q = useQuery(queries.indicators());
  return (
    <QueryBoundary query={q}>{(d) => <CurrentSituationView data={d} withTarget={false} />}</QueryBoundary>
  );
}

function CurrentSituationView({
  data: d,
  withTarget,
}: {
  data: NonNullable<ReturnType<typeof useIndicators>['data']>;
  withTarget: boolean;
}) {
  return (
    <>
      <div className={styles.pair}>
        <PlanningSection title="Inmuebles por nivel">
          <RiskDistribution counts={d.propertiesByLevel} unit="Inmuebles" />
        </PlanningSection>
        {SHOW_PEOPLE && (
          <PlanningSection title="Personas por nivel">
            <RiskDistribution counts={d.peopleByLevel} unit="Personas" />
          </PlanningSection>
        )}
      </div>
      {SHOW_PEOPLE && (
        <PlanningSection title="Personas vulnerables en riesgo crítico hoy" flush>
          <dl className={`${styles.kpis} ${styles.three}`}>
            <Metric label="Menores de 5 años" value={formatInt(d.vulnerableInCritical.childrenUnder5)} />
            <Metric label="Adultos mayores" value={formatInt(d.vulnerableInCritical.olderAdults)} />
            <Metric
              label="Personas con discapacidad"
              value={formatInt(d.vulnerableInCritical.peopleWithDisability)}
            />
          </dl>
        </PlanningSection>
      )}
      {withTarget && d.reductionTarget && <ReductionTargetView target={d.reductionTarget} />}
    </>
  );
}

const useIndicators = () => useQuery(queries.indicators());

export default function IndicatorsPage() {
  const q = useIndicators();
  return (
    <PageContainer>
      <PageHeader
        title="Situación actual y meta de reducción"
        description={
          SHOW_PEOPLE
            ? 'Cuántos inmuebles y personas hay en cada nivel de riesgo hoy, y cuánto bajaría con el plan.'
            : 'Cuántos inmuebles hay en cada nivel de riesgo hoy, y cuánto bajaría con el plan.'
        }
      />
      <QueryBoundary query={q}>{(d) => <CurrentSituationView data={d} withTarget />}</QueryBoundary>
    </PageContainer>
  );
}
