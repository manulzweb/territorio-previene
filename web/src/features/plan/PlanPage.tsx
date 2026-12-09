import { useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { PageContainer } from '@/app/Shell';
import { formatInt, formatPct, formatScore } from '@/config/format';
import { downloadFile } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { Measure, PlanZone } from '@/lib/api/types';
import { HAZARD_LABEL, MEASURE_LABEL } from '@/lib/labels';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { CostTable } from './CostTable';
import { ReductionTargetView } from './ReductionTarget';

const route = getRouteApi('/planner/plan');

const MEASURE_STYLE: Record<Measure, string> = {
  relocate: 'border-rose-400/50 text-rose-200',
  mitigate: 'border-orange-400/50 text-orange-200',
  monitor_control: 'border-sky-400/50 text-sky-200',
  communicate: 'border-ink-500 text-ink-200',
};

export function MeasureTag({ measure }: { measure: Measure }) {
  return (
    <span
      className={cx(
        'inline-flex rounded border px-1.5 py-0.5 text-[11px] font-medium',
        MEASURE_STYLE[measure],
      )}
    >
      {MEASURE_LABEL[measure]}
    </span>
  );
}

function ZoneDetail({ zoneId }: { zoneId: string }) {
  const q = useQuery(queries.planZone(zoneId));
  return (
    <QueryBoundary query={q}>
      {(z) => (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">
                Prioridad {z.priority} · {z.hazardType ? HAZARD_LABEL[z.hazardType] : ''}
              </p>
              <h2 className="text-lg font-semibold">{z.zoneName ?? z.zoneId}</h2>
              <p className="mt-1 max-w-3xl text-sm text-ink-300">{z.rule}</p>
            </div>
            <Link
              to="/planner/territory"
              search={{ zoneId: z.zoneId }}
              className="text-sm text-accent-300 hover:underline"
              aria-label={`Ver la zona ${z.zoneId} en el mapa`}
            >
              Ver en el mapa →
            </Link>
          </div>
          {z.rules && z.rules.length > 0 && (
            <ul className="grid gap-2 md:grid-cols-2">
              {z.rules.map((r) => (
                <li key={r.id} className="rounded-lg border border-ink-700/70 bg-ink-850/60 p-3 text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-mono text-xs text-ink-400">{r.id}</span>
                    <MeasureTag measure={r.measure} />
                    <span className="num ml-auto text-xs text-ink-300">
                      {formatInt(r.propertyCount)} inm. · {formatInt(r.peopleCount)} pers.
                    </span>
                  </div>
                  <p className="text-xs text-ink-300">{r.description}</p>
                </li>
              ))}
            </ul>
          )}
          {z.target && <ReductionTargetView target={z.target} title={`Meta de reducción en ${z.zoneId}`} />}
          <Panel
            title={`Inmuebles cubiertos en ${z.zoneId}`}
            eyebrow={`${z.details.length} inmuebles`}
            bodyClassName="p-0"
          >
            <div className="max-h-[28rem] overflow-auto">
              <table className={table.root}>
                <thead className={table.head}>
                  <tr>
                    <th className={table.th}>#</th>
                    <th className={table.th}>Inmueble</th>
                    <th className={table.th}>Medida</th>
                    <th className={table.th}>Antes</th>
                    <th className={table.th}>Después</th>
                    <th className={`${table.th} text-right`}>Personas</th>
                  </tr>
                </thead>
                <tbody>
                  {z.details.map((d) => (
                    <tr key={d.propertyId} className={table.tr}>
                      <td className={`${table.td} num font-mono text-xs text-ink-400`}>{d.order}</td>
                      <td className={table.td}>
                        <Link
                          to="/planner/territory"
                          search={{ zoneId: z.zoneId, sel: d.propertyId }}
                          className="font-mono text-xs text-accent-300 hover:underline"
                          aria-label={`Ver ${d.propertyId} en el mapa`}
                        >
                          {d.propertyId}
                        </Link>
                        {d.physicalRiskPersists && (
                          <span className="block text-[10px] text-ink-400">
                            Riesgo físico del sitio persiste
                          </span>
                        )}
                      </td>
                      <td className={table.td}>
                        <MeasureTag measure={d.mainMeasure} />
                      </td>
                      <td className={table.td}>
                        <span className="flex items-center gap-2">
                          <RiskBadge level={d.levelBefore} />
                          <span className="num font-mono text-xs text-ink-400">
                            {formatScore(d.scoreBefore)}
                          </span>
                        </span>
                      </td>
                      <td className={table.td}>
                        <span className="flex items-center gap-2">
                          <RiskBadge level={d.levelAfter} />
                          <span className="num font-mono text-xs text-ink-400">
                            {formatScore(d.scoreAfter)}
                          </span>
                        </span>
                      </td>
                      <td className={`${table.td} num text-right`}>{d.people}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          {z.cost && (
            <Panel title="Costo estimado de la zona">
              <CostTable cost={z.cost} />
            </Panel>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}

function ZoneTable({
  zones,
  selected,
  onSelect,
}: {
  zones: PlanZone[];
  selected?: string | undefined;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={table.root}>
        <thead>
          <tr>
            <th className={table.th}>Prioridad</th>
            <th className={table.th}>Zona</th>
            <th className={table.th}>Medida principal</th>
            <th className={`${table.th} text-right`}>Inmuebles</th>
            <th className={`${table.th} text-right`}>Personas</th>
            <th className={`${table.th} text-right`}>Alto + crítico</th>
            <th className={`${table.th} text-right`}>Críticos que bajan</th>
          </tr>
        </thead>
        <tbody>
          {zones.map((z) => (
            <tr
              key={z.zoneId}
              className={cx(table.tr, 'cursor-pointer', selected === z.zoneId && 'bg-ink-800/80')}
              onClick={() => onSelect(z.zoneId)}
            >
              <td className={`${table.td} num font-mono`}>{z.priority}</td>
              <td className={table.td}>
                <button
                  type="button"
                  className="text-left"
                  onClick={() => onSelect(z.zoneId)}
                  aria-label={`Ver plan de la zona ${z.zoneId}`}
                >
                  <span className="block font-medium text-ink-100">{z.zoneName ?? z.zoneId}</span>
                  <span className="font-mono text-[11px] text-ink-400">
                    {z.zoneId} · {z.hazardType ? HAZARD_LABEL[z.hazardType] : ''}
                  </span>
                </button>
              </td>
              <td className={table.td}>
                <MeasureTag measure={z.measure} />
              </td>
              <td className={`${table.td} num text-right`}>{formatInt(z.propertyCount)}</td>
              <td className={`${table.td} num text-right`}>{formatInt(z.peopleCount)}</td>
              <td className={`${table.td} num text-right`}>
                {formatInt(z.highCriticalProperties)}{' '}
                <span className="text-ink-400">({formatPct(z.highCriticalShare)})</span>
              </td>
              <td className={`${table.td} num text-right text-emerald-300`}>
                {formatInt(z.target?.criticalLowered)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PlanPage() {
  const { zoneId } = route.useSearch();
  const navigate = route.useNavigate();
  const plan = useQuery(queries.plan());
  const summary = useQuery(queries.planSummary());
  const select = (id: string) => void navigate({ search: { zoneId: id === zoneId ? undefined : id } });

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Intervention Engine · PLAN-1"
        title="Plan de prevención por zona"
        description="Medidas priorizadas por el motor a partir del riesgo calculado (OFICIAL-1). Coeficientes y umbrales son supuestos declarados."
        actions={
          <Button size="sm" onClick={() => void downloadFile('/plan.csv', 'plan_prevencion.csv')}>
            ↓ Descargar plan (CSV)
          </Button>
        }
      />
      <QueryBoundary query={summary}>
        {(s) => (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="panel px-4 py-3">
                <p className="eyebrow">Zonas con medida</p>
                <p className="num mt-1 text-2xl font-semibold">{formatInt(s.zoneCount)}</p>
              </div>
              <div className="panel px-4 py-3">
                <p className="eyebrow">Inmuebles en el plan</p>
                <p className="num mt-1 text-2xl font-semibold">{formatInt(s.propertyCount)}</p>
              </div>
              <div className="panel px-4 py-3">
                <p className="eyebrow">Personas cubiertas</p>
                <p className="num mt-1 text-2xl font-semibold">{formatInt(s.peopleCount)}</p>
              </div>
            </div>
            <ReductionTargetView target={s.target} />
            {s.assumptions?.note && (
              <p className="rounded-lg border border-violet-400/30 bg-violet-500/5 px-4 py-2 text-xs text-violet-100">
                <span className="font-medium">Supuestos declarados: </span>
                {s.assumptions.note}
              </p>
            )}
          </>
        )}
      </QueryBoundary>
      <Panel
        title="Zonas priorizadas"
        actions={<ProvenanceTag provenance="calculated" />}
        bodyClassName="p-0"
      >
        <QueryBoundary query={plan}>
          {(zones) => <ZoneTable zones={zones} selected={zoneId} onSelect={select} />}
        </QueryBoundary>
      </Panel>
      {zoneId && (
        <div className="panel p-4">
          <ZoneDetail zoneId={zoneId} />
        </div>
      )}
      <QueryBoundary query={summary}>
        {(s) =>
          s.cost ? (
            <Panel title="Costo estimado del plan (todas las zonas)">
              <CostTable cost={s.cost} />
            </Panel>
          ) : null
        }
      </QueryBoundary>
    </PageContainer>
  );
}
