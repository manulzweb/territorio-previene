import { useQuery } from '@tanstack/react-query';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import { PageHeader } from '@/ui/PageHeader';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { QueryBoundary } from '@/ui/states';
import { Metric, PlanningSection } from './PlanningSection';
import { RiskDistribution } from './RiskDistribution';
import { ReductionTargetView } from './ReductionTarget';
import styles from './Planning.module.css';

export default function IndicatorsPage() {
  const q = useQuery(queries.indicators());
  return (
    <PageContainer>
      <PageHeader
        title="Situación actual y meta de reducción"
        description="Distribución del riesgo en la edición publicada y reducción proyectada con las medidas del plan."
      />
      <QueryBoundary query={q}>
        {(d) => (
          <>
            <div className={styles.pair}>
              <PlanningSection
                title="Inmuebles por nivel"
                actions={<ProvenanceTag provenance={d.provenance} />}
              >
                <RiskDistribution counts={d.propertiesByLevel} unit="Inmuebles" />
              </PlanningSection>
              <PlanningSection
                title="Personas por nivel"
                actions={<ProvenanceTag provenance={d.provenance} />}
              >
                <RiskDistribution counts={d.peopleByLevel} unit="Personas" />
              </PlanningSection>
            </div>
            <PlanningSection title="Población vulnerable en riesgo crítico" flush>
              <dl className={`${styles.kpis} ${styles.three}`}>
                <Metric label="Menores de 5 años" value={formatInt(d.vulnerableInCritical.childrenUnder5)} />
                <Metric label="Adultos mayores" value={formatInt(d.vulnerableInCritical.olderAdults)} />
                <Metric
                  label="Personas con discapacidad"
                  value={formatInt(d.vulnerableInCritical.peopleWithDisability)}
                />
              </dl>
            </PlanningSection>
            {d.reductionTarget && <ReductionTargetView target={d.reductionTarget} />}
          </>
        )}
      </QueryBoundary>
    </PageContainer>
  );
}
