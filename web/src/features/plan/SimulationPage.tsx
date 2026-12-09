import { useMutation, useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useMemo, useState } from 'react';
import { PageContainer } from '@/app/Shell';
import { formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import {
  RISK_LEVELS,
  type LevelCounts,
  type PlanSimulationRequest,
  type PlanSimulationResult,
  type RiskLevel,
} from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { boundsOf } from '@/map/geo';
import { HazardZoneLayer, propertyRiskLayer, scenarioLayer } from '@/map/layers';
import { Legend } from '@/map/Legend';
import { Button } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { PageHeader } from '@/ui/PageHeader';
import { Panel } from '@/ui/Panel';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge, riskDotClass } from '@/ui/RiskBadge';
import { LoadingState, QueryBoundary } from '@/ui/states';
import { table } from '@/ui/table';
import { CostTable } from './CostTable';
import { MeasureTag } from './PlanPage';
import { ReductionTargetView } from './ReductionTarget';

const MapView = lazy(() => import('@/map/MapView'));

const SCENARIO_LABEL: Record<string, string> = {
  optimistic: 'Optimista',
  base: 'Base',
  conservative: 'Conservador',
};

function BeforeAfter({ before, after }: { before: LevelCounts; after: LevelCounts }) {
  const max = Math.max(...RISK_LEVELS.map((l) => Math.max(before[l], after[l])), 1);
  return (
    <ul className="space-y-3" aria-label="Inmuebles por nivel antes y después">
      {RISK_LEVELS.map((l) => {
        const delta = after[l] - before[l];
        return (
          <li key={l} className="grid grid-cols-[5.5rem_1fr_6.5rem] items-center gap-3 text-xs">
            <span className="text-ink-300">{LEVEL_LABEL[l]}</span>
            <span className="space-y-1">
              <span className="block h-1.5 rounded-full bg-ink-800">
                <span
                  className="block h-full rounded-full bg-ink-500"
                  style={{ width: `${(before[l] / max) * 100}%` }}
                />
              </span>
              <span className="block h-1.5 rounded-full bg-ink-800">
                <span
                  className={cx('block h-full rounded-full', riskDotClass(l))}
                  style={{ width: `${(after[l] / max) * 100}%` }}
                />
              </span>
            </span>
            <span className="num text-right font-mono">
              <span className="text-ink-400">{before[l]}</span> →{' '}
              <span className="text-ink-100">{after[l]}</span>
              {delta !== 0 && (
                <span
                  className={cx(
                    'ml-1',
                    delta < 0 === (l === 'critical' || l === 'high') ? 'text-emerald-300' : 'text-orange-200',
                  )}
                >
                  ({delta > 0 ? '+' : ''}
                  {delta})
                </span>
              )}
            </span>
          </li>
        );
      })}
      <li className="flex gap-4 pl-[6.25rem] text-[11px] text-ink-400">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-4 rounded-full bg-ink-500" />
          Antes
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-4 rounded-full bg-risk-low" />
          Después (color del nivel)
        </span>
      </li>
    </ul>
  );
}

function ScenarioMap({ result }: { result: PlanSimulationResult }) {
  const props = useQuery(queries.properties());
  const zones = useQuery(queries.zones());
  const after = useMemo(
    () => new Map<string, RiskLevel>(result.changes?.map((c) => [c.propertyId, c.levelAfter]) ?? []),
    [result],
  );
  const zoneIds = useMemo(() => new Set(result.zones.map((z) => z.zoneId)), [result]);
  const fit = useMemo(
    () =>
      boundsOf(
        (zones.data?.features ?? []).filter((z) => zoneIds.has(z.properties.zoneId)).map((z) => z.geometry),
      ),
    [zones.data, zoneIds],
  );
  if (!props.data) return <LoadingState label="Cargando mapa…" />;
  const dimmed = props.data.features.filter((f) => !after.has(f.properties.propertyId));
  return (
    <div className="relative h-[26rem] overflow-hidden rounded-lg border border-ink-700">
      <Suspense fallback={<LoadingState label="Cargando mapa…" />}>
        <MapView
          ariaLabel="Mapa del escenario simulado"
          deckLayers={[
            propertyRiskLayer({ data: dimmed, visible: true }),
            scenarioLayer(props.data.features, after),
          ]}
          fitBounds={fit}
          fitKey={[...zoneIds].join(',')}
        >
          {zones.data && <HazardZoneLayer zones={zones.data} visible />}
        </MapView>
      </Suspense>
      <div className="panel absolute bottom-8 left-3 w-52 space-y-2 p-3">
        <p className="text-[11px] text-ink-300">
          Anillo blanco: inmuebles que <strong className="text-ink-100">cambian de nivel</strong> (color =
          nivel proyectado).
        </p>
        <Legend showHazards={false} />
      </div>
    </div>
  );
}

function Result({ r }: { r: PlanSimulationResult }) {
  return (
    <div data-testid="sim-result" className="space-y-5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink-300">
        <ProvenanceTag provenance="projected_scenario" methodId={r.methodId} />
        <span>Escenario proyectado · {r.planId} · simulación hipotética, no se guarda.</span>
      </div>
      <ReductionTargetView target={r.summary.target} title="Resultado de la simulación" />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.3fr]">
        <Panel title="Inmuebles por nivel (todo el territorio)">
          {r.levelCountsBefore && r.levelCountsAfter && (
            <BeforeAfter before={r.levelCountsBefore} after={r.levelCountsAfter} />
          )}
          {r.summary.sensitivity && (
            <div className="mt-5">
              <p className="eyebrow mb-2">Sensibilidad ±20 % de los coeficientes</p>
              <table className={table.root}>
                <thead>
                  <tr>
                    <th className={table.th}>Escenario</th>
                    <th className={`${table.th} text-right`}>A × / VF ×</th>
                    <th className={`${table.th} text-right`}>Críticos después</th>
                    <th className={`${table.th} text-right`}>Personas que bajan</th>
                  </tr>
                </thead>
                <tbody>
                  {r.summary.sensitivity.map((s) => (
                    <tr key={s.label} className={table.tr}>
                      <td className={table.td}>{SCENARIO_LABEL[s.label] ?? s.label}</td>
                      <td className={`${table.td} num text-right font-mono text-xs`}>
                        {s.factors.hazard?.toFixed(2)} / {s.factors.physicalVulnerability?.toFixed(2)}
                      </td>
                      <td className={`${table.td} num text-right`}>{formatInt(s.criticalAfter)}</td>
                      <td className={`${table.td} num text-right`}>{formatInt(s.peopleLowered)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
        <Panel title="Dónde cambia el riesgo" bodyClassName="p-2">
          <ScenarioMap result={r} />
        </Panel>
      </div>
      <Panel title="Zonas del escenario" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className={table.root}>
            <thead>
              <tr>
                <th className={table.th}>Zona</th>
                <th className={table.th}>Medida</th>
                <th className={`${table.th} text-right`}>Inmuebles</th>
                <th className={`${table.th} text-right`}>Críticos antes → después</th>
                <th className={`${table.th} text-right`}>Personas que bajan</th>
              </tr>
            </thead>
            <tbody>
              {r.zones.map((z) => (
                <tr key={z.zoneId} className={table.tr}>
                  <td className={table.td}>
                    <span className="block text-ink-100">{z.zoneName ?? z.zoneId}</span>
                    <span className="font-mono text-[11px] text-ink-400">{z.zoneId}</span>
                  </td>
                  <td className={table.td}>
                    <MeasureTag measure={z.measure} />
                  </td>
                  <td className={`${table.td} num text-right`}>{formatInt(z.propertyCount)}</td>
                  <td className={`${table.td} num text-right`}>
                    {formatInt(z.target?.criticalBefore)} →{' '}
                    <span className="text-emerald-300">{formatInt(z.target?.criticalAfter)}</span>
                  </td>
                  <td className={`${table.td} num text-right`}>{formatInt(z.target?.peopleLowered)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {r.changes && r.changes.length > 0 && (
        <details className="panel px-4 py-3">
          <summary className="cursor-pointer text-sm text-ink-200">
            Inmuebles que cambian de nivel ({r.changes.length})
          </summary>
          <ul className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {r.changes.map((c) => (
              <li key={c.propertyId} className="flex items-center gap-2 text-xs">
                <span className="font-mono text-ink-200">{c.propertyId}</span>
                <RiskBadge level={c.levelBefore} />
                <span className="text-ink-400">→</span>
                <RiskBadge level={c.levelAfter} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {r.summary.cost && (
        <Panel title="Costo estimado del escenario">
          <CostTable cost={r.summary.cost} />
        </Panel>
      )}
    </div>
  );
}

export default function SimulationPage() {
  const plan = useQuery(queries.plan());
  const summary = useQuery(queries.planSummary());
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const [hazard, setHazard] = useState<number | null>(null);
  const [vf, setVf] = useState<number | null>(null);
  const [works, setWorks] = useState<Record<string, { linearMeters?: number; hectares?: number }>>({});
  const defaults = summary.data?.assumptions?.factors;
  const hazardValue = hazard ?? defaults?.hazard ?? 0.6;
  const vfValue = vf ?? defaults?.physicalVulnerability ?? 0.5;

  const sim = useMutation({
    mutationFn: async (body: PlanSimulationRequest) => unwrap(await api.POST('/simulations', { body })),
  });

  const toggle = (id: string) => setZoneIds((z) => (z.includes(id) ? z.filter((x) => x !== id) : [...z, id]));
  const run = () => {
    const workQuantities = Object.fromEntries(
      Object.entries(works).filter(([id]) => zoneIds.length === 0 || zoneIds.includes(id)),
    );
    sim.mutate({
      ...(zoneIds.length ? { zoneIds } : {}),
      factors: { hazard: hazardValue, physicalVulnerability: vfValue },
      ...(Object.keys(workQuantities).length ? { workQuantities } : {}),
    });
  };

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Simulación what-if · Intervention Engine"
        title="Simular intervención"
        description="Elija zonas y ajuste los coeficientes del plan. El motor recalcula el riesgo de cada inmueble con OFICIAL-1 y proyecta la meta de reducción. Nada se guarda."
      />
      <div className="grid gap-5 lg:grid-cols-[22rem_1fr]">
        <Panel title="Parámetros del escenario" className="self-start">
          <QueryBoundary query={plan}>
            {(zones) => (
              <div className="space-y-5">
                <fieldset>
                  <legend className="eyebrow mb-2 flex w-full justify-between">
                    <span>Zonas ({zoneIds.length || 'todas'})</span>
                    {zoneIds.length > 0 && (
                      <button
                        type="button"
                        className="text-accent-300 normal-case"
                        onClick={() => setZoneIds([])}
                      >
                        Todas
                      </button>
                    )}
                  </legend>
                  <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
                    {zones.map((z) => (
                      <li key={z.zoneId}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-ink-850">
                          <input
                            type="checkbox"
                            className="size-3.5 accent-accent-400"
                            checked={zoneIds.includes(z.zoneId)}
                            onChange={() => toggle(z.zoneId)}
                          />
                          <span className="font-mono text-ink-400">{z.zoneId}</span>
                          <span className="min-w-0 flex-1 truncate text-ink-200">{z.zoneName}</span>
                          <span className="text-[10px] text-ink-400">
                            {z.hazardType ? HAZARD_LABEL[z.hazardType] : ''}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
                <div className="space-y-3">
                  <label className="block text-xs">
                    <span className="flex justify-between text-ink-300">
                      Obra de control: amenaza ×
                      <span className="num font-mono text-ink-100">{hazardValue.toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={hazardValue}
                      onChange={(e) => setHazard(Number(e.target.value))}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="flex justify-between text-ink-300">
                      Mejoramiento: vulnerabilidad física ×
                      <span className="num font-mono text-ink-100">{vfValue.toFixed(2)}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={vfValue}
                      onChange={(e) => setVf(Number(e.target.value))}
                      className="mt-1 w-full"
                    />
                  </label>
                  <p className="text-[11px] text-ink-400">
                    Valores por defecto: supuestos declarados del plan (A × {defaults?.hazard ?? '—'}, VF ×{' '}
                    {defaults?.physicalVulnerability ?? '—'}).
                  </p>
                </div>
                {zoneIds.length > 0 && (
                  <details className="rounded-lg border border-ink-700 px-3 py-2">
                    <summary className="cursor-pointer text-xs text-ink-300">
                      Cantidades de obra (para completar el costo)
                    </summary>
                    <div className="mt-2 space-y-2">
                      {zoneIds.map((id) => (
                        <div key={id} className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 text-xs">
                          <span className="font-mono text-ink-400">{id}</span>
                          <input
                            type="number"
                            min={0}
                            placeholder="m lineales"
                            aria-label={`Metros lineales en ${id}`}
                            className="field py-1 text-xs"
                            value={works[id]?.linearMeters ?? ''}
                            onChange={(e) =>
                              setWorks({
                                ...works,
                                [id]: {
                                  ...works[id],
                                  linearMeters: e.target.value === '' ? undefined : Number(e.target.value),
                                },
                              })
                            }
                          />
                          <input
                            type="number"
                            min={0}
                            placeholder="hectáreas"
                            aria-label={`Hectáreas en ${id}`}
                            className="field py-1 text-xs"
                            value={works[id]?.hectares ?? ''}
                            onChange={(e) =>
                              setWorks({
                                ...works,
                                [id]: {
                                  ...works[id],
                                  hectares: e.target.value === '' ? undefined : Number(e.target.value),
                                },
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </details>
                )}
                <Button variant="primary" className="w-full" loading={sim.isPending} onClick={run}>
                  Simular intervención
                </Button>
                {sim.error && (
                  <p role="alert" className="text-xs text-rose-300">
                    {sim.error.message}
                  </p>
                )}
              </div>
            )}
          </QueryBoundary>
        </Panel>
        <div className="min-w-0">
          {sim.data ? (
            <Result r={sim.data} />
          ) : (
            <div className="panel flex min-h-80 flex-col items-center justify-center gap-2 p-8 text-center">
              <p className="text-sm text-ink-200">Configure el escenario y pulse «Simular intervención».</p>
              <p className="max-w-md text-xs text-ink-400">
                Sin zonas seleccionadas, el motor simula el plan completo (las 14 zonas con medida).
              </p>
            </div>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
