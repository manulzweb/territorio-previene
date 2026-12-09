import { formatInt } from '@/config/format';
import type { ReductionTarget as Target } from '@/lib/api/types';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { Stat } from '@/ui/Stat';

const VULNERABLE = [
  ['childrenUnder5', 'Menores de 5'],
  ['olderAdults', 'Adultos mayores'],
  ['peopleWithDisability', 'Con discapacidad'],
] as const;

/** Reduction target of the plan: projected by the Intervention Engine, never measured. */
export function ReductionTargetView({
  target,
  title = 'Meta de reducción',
}: {
  target: Target;
  title?: string;
}) {
  return (
    <section aria-label={title} className="panel">
      <header className="panel-header">
        <div>
          <p className="eyebrow">Escenario proyectado</p>
          <h2 className="text-sm font-semibold">{title}</h2>
        </div>
        <ProvenanceTag provenance="projected_scenario" />
      </header>
      <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Críticos que bajan de nivel"
          value={formatInt(target.criticalLowered)}
          hint={`${formatInt(target.criticalBefore)} → ${formatInt(target.criticalAfter)} críticos`}
          tone="good"
        />
        <Stat
          label="Inmuebles que bajan de nivel"
          value={formatInt(target.propertiesLowered)}
          hint={`${formatInt(target.propertiesLoweredByMitigation)} por mitigación · ${formatInt(target.propertiesLoweredByRelocation)} por reubicación`}
        />
        <Stat
          label="Personas que salen de riesgo crítico"
          value={formatInt(target.criticalPeopleLowered)}
          hint={
            target.criticalPeopleBefore != null
              ? `En crítico: ${formatInt(target.criticalPeopleBefore)} → ${formatInt(target.criticalPeopleAfter)}`
              : undefined
          }
        />
        <div className="rounded-lg border border-ink-700/70 bg-ink-850/70 px-4 py-3">
          <p className="eyebrow">Vulnerables en crítico</p>
          <ul className="mt-1.5 space-y-1 text-xs">
            {VULNERABLE.map(([k, l]) => (
              <li key={k} className="flex justify-between gap-2">
                <span className="text-ink-300">{l}</span>
                <span className="num font-mono text-ink-100">
                  {formatInt(target.vulnerableCriticalBefore[k])} <span className="text-ink-400">→</span>{' '}
                  <span className="text-emerald-300">{formatInt(target.vulnerableCriticalAfter[k])}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
