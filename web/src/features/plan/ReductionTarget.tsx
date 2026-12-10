import { formatInt } from '@/config/format';
import { SHOW_PEOPLE } from '@/config/privacy';
import type { ReductionTarget as Target } from '@/lib/api/types';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { Metric, PlanningSection } from './PlanningSection';
import styles from './Planning.module.css';

const VULNERABLE = [
  ['childrenUnder5', 'Menores de 5 años'],
  ['olderAdults', 'Adultos mayores'],
  ['peopleWithDisability', 'Personas con discapacidad'],
] as const;

/** Reduction target projected for the plan (a projection, not a measurement). */
export function ReductionTargetView({
  target,
  title = 'Meta de reducción',
}: {
  target: Target;
  title?: string;
}) {
  return (
    <PlanningSection title={title} actions={<ProvenanceTag provenance="projected_scenario" />} flush>
      <dl className={`${styles.kpis} ${SHOW_PEOPLE ? styles.four : styles.three}`}>
        <Metric
          label="Críticos atendidos"
          value={formatInt(target.criticalBefore)}
          detail={`${formatInt(target.criticalMitigated)} se mitigan con obras · ${formatInt(target.criticalRelocated)} se reubican`}
        />
        <Metric
          label="Críticos que bajan de nivel"
          value={formatInt(target.criticalLowered)}
          detail={`${formatInt(target.criticalBefore)} → ${formatInt(target.criticalAfter)} críticos`}
        />
        <Metric
          label="Inmuebles que bajan de nivel"
          value={formatInt(target.propertiesLowered)}
          detail={`${formatInt(target.propertiesLoweredByMitigation)} con obras · ${formatInt(target.propertiesLoweredByRelocation)} con reubicación`}
        />
        {SHOW_PEOPLE && (
          <Metric
            label="Personas que salen de riesgo crítico"
            value={formatInt(target.criticalPeopleLowered)}
            {...(target.criticalPeopleBefore != null && {
              detail: `En crítico: ${formatInt(target.criticalPeopleBefore)} → ${formatInt(target.criticalPeopleAfter)}`,
            })}
          />
        )}
      </dl>
      {SHOW_PEOPLE && (
        <div className={styles.body}>
          <table className={styles.table} aria-label="Población vulnerable en riesgo crítico">
            <thead>
              <tr>
                <th scope="col">Personas vulnerables en riesgo crítico</th>
                <th scope="col" className={styles.right}>
                  Antes
                </th>
                <th scope="col" className={styles.right}>
                  Con el plan
                </th>
              </tr>
            </thead>
            <tbody>
              {VULNERABLE.map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  <td className={styles.right}>{formatInt(target.vulnerableCriticalBefore[key])}</td>
                  <td className={styles.right}>{formatInt(target.vulnerableCriticalAfter[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PlanningSection>
  );
}
