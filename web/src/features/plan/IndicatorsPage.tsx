import { useQuery } from '@tanstack/react-query';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { queries } from '@/lib/api/queries';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { Stat } from '@/ui/Stat';
import { QueryBoundary } from '@/ui/states';
import { ReductionTargetView } from './ReductionTarget';

export default function IndicatorsPage() {
  const q = useQuery(queries.indicators());
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Indicadores"
        title="Situación actual y meta de reducción"
        description="Conteos calculados por el motor de riesgo sobre la edición publicada; la meta es la proyección del plan."
      />
      <QueryBoundary query={q}>
        {(d) => (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              <Panel title="Inmuebles por nivel" actions={<ProvenanceTag provenance={d.provenance} />}>
                <LevelDistribution counts={d.propertiesByLevel} />
              </Panel>
              <Panel title="Personas por nivel" actions={<ProvenanceTag provenance={d.provenance} />}>
                <LevelDistribution counts={d.peopleByLevel} unit="personas" />
              </Panel>
            </div>
            <Panel title="Población vulnerable en riesgo crítico">
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat
                  label="Menores de 5 años"
                  value={formatInt(d.vulnerableInCritical.childrenUnder5)}
                  tone="critical"
                />
                <Stat
                  label="Adultos mayores"
                  value={formatInt(d.vulnerableInCritical.olderAdults)}
                  tone="critical"
                />
                <Stat
                  label="Personas con discapacidad"
                  value={formatInt(d.vulnerableInCritical.peopleWithDisability)}
                  tone="critical"
                />
              </div>
            </Panel>
            {d.reductionTarget && <ReductionTargetView target={d.reductionTarget} />}
          </>
        )}
      </QueryBoundary>
    </PageContainer>
  );
}
