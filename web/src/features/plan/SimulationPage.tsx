import { PlayCircleOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Checkbox, Empty, InputNumber, Segmented, Slider } from 'antd';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useMap, type MapRef } from 'react-map-gl/maplibre';
import { PageContainer } from '@/app/Shell';
import { formatFactor, formatInt } from '@/config/format';
import { api, unwrap } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import type { PlanSimulationRequest, PlanSimulationResult, RiskLevel } from '@/lib/api/types';
import { HAZARD_LABEL } from '@/lib/labels';
import { boundsOf } from '@/map/geo';
import { HazardZoneLayer, propertyRiskLayer, scenarioLayer } from '@/map/layers';
import { PageHeader } from '@/ui/PageHeader';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { RiskBadge } from '@/ui/RiskBadge';
import { LoadingState, QueryBoundary } from '@/ui/states';
import { CostTable } from './CostTable';
import { MeasureTag } from './MeasureTag';
import { PlanningSection, ScrollTable } from './PlanningSection';
import { ReductionTargetView } from './ReductionTarget';
import { RiskDistribution } from './RiskDistribution';
import styles from './Planning.module.css';

const MapView = lazy(() => import('@/map/MapView'));

const SCENARIO_LABEL: Record<string, string> = {
  optimistic: 'Optimista',
  base: 'Base',
  conservative: 'Conservador',
};

type CameraPair = {
  maps: Set<MapRef>;
  updating: boolean;
};

function copyCamera(source: MapRef, target: MapRef) {
  target.jumpTo({
    center: source.getCenter(),
    zoom: source.getZoom(),
    bearing: source.getBearing(),
    pitch: source.getPitch(),
  });
}

function LinkedCamera({ pair }: { pair: CameraPair }) {
  const { current: map } = useMap();
  useEffect(() => {
    if (!map) return;
    const source = pair.maps.values().next().value;
    if (source) copyCamera(source, map);
    pair.maps.add(map);
    const sync = () => {
      if (pair.updating) return;
      pair.updating = true;
      try {
        for (const target of pair.maps) {
          if (target !== map) copyCamera(map, target);
        }
      } finally {
        pair.updating = false;
      }
    };
    map.on('move', sync);
    return () => {
      map.off('move', sync);
      pair.maps.delete(map);
    };
  }, [map, pair]);
  return null;
}

const STAGES = ['Antes', 'Proyección', 'Lado a lado'] as const;

function ScenarioMap({ result }: { result: PlanSimulationResult }) {
  const props = useQuery(queries.properties());
  const zones = useQuery(queries.zones());
  const [stage, setStage] = useState<(typeof STAGES)[number]>('Proyección');
  const pair = useRef<CameraPair>({ maps: new Set(), updating: false });
  const after = useMemo(
    () =>
      new Map<string, RiskLevel>(
        result.changes?.map((change) => [change.propertyId, change.levelAfter]) ?? [],
      ),
    [result.changes],
  );
  const zoneIds = useMemo(() => new Set(result.zones.map((zone) => zone.zoneId)), [result.zones]);
  const fit = useMemo(
    () =>
      boundsOf(
        (zones.data?.features ?? [])
          .filter((zone) => zoneIds.has(zone.properties.zoneId))
          .map((zone) => zone.geometry),
      ),
    [zones.data, zoneIds],
  );
  const fitKey = fit ? [...zoneIds].join(',') : '';
  const allProperties = props.data?.features;
  const beforeLayers = useMemo(
    () => (allProperties ? [propertyRiskLayer({ data: allProperties, visible: true })] : []),
    [allProperties],
  );
  const afterLayers = useMemo(
    () =>
      allProperties
        ? [
            propertyRiskLayer({
              data: allProperties.filter((feature) => !after.has(feature.properties.propertyId)),
              visible: true,
            }),
            scenarioLayer(allProperties, after),
          ]
        : [],
    [allProperties, after],
  );

  return (
    <QueryBoundary query={props} loading={<LoadingState label="Cargando mapa…" />}>
      {() => (
        <div className={styles.stack}>
          <div className={styles.toolbar}>
            <Segmented
              aria-label="Comparación cartográfica del escenario"
              options={[...STAGES]}
              value={stage}
              onChange={setStage}
            />
          </div>
          <div className={stage === 'Lado a lado' ? styles.mapPair : styles.stack}>
            <div>
              {stage === 'Lado a lado' && <h3 className={styles.mapHeading}>Antes</h3>}
              <div className={styles.map}>
                <Suspense fallback={<LoadingState label="Cargando mapa…" />}>
                  <MapView
                    ariaLabel={
                      stage === 'Proyección'
                        ? 'Mapa del escenario simulado'
                        : 'Mapa del riesgo antes de intervenir'
                    }
                    deckLayers={stage === 'Proyección' ? afterLayers : beforeLayers}
                    fitBounds={fit}
                    fitKey={fitKey}
                  >
                    {zones.data && <HazardZoneLayer zones={zones.data} visible />}
                    <LinkedCamera pair={pair.current} />
                  </MapView>
                </Suspense>
              </div>
            </div>
            {stage === 'Lado a lado' && (
              <div>
                <h3 className={styles.mapHeading}>Proyección</h3>
                <div className={styles.map}>
                  <Suspense fallback={<LoadingState label="Cargando mapa proyectado…" />}>
                    <MapView ariaLabel="Mapa del escenario simulado" deckLayers={afterLayers}>
                      {zones.data && <HazardZoneLayer zones={zones.data} visible />}
                      <LinkedCamera pair={pair.current} />
                    </MapView>
                  </Suspense>
                </div>
              </div>
            )}
          </div>
          <p className={styles.metadata}>
            {stage === 'Antes'
              ? 'El color de cada inmueble indica su nivel de riesgo en la edición publicada.'
              : 'En la proyección, el anillo blanco identifica inmuebles que cambian de nivel. El color indica el nivel proyectado.'}
          </p>
        </div>
      )}
    </QueryBoundary>
  );
}

function Result({ result }: { result: PlanSimulationResult }) {
  return (
    <div data-testid="sim-result" className={styles.stack}>
      <div className={styles.line}>
        <ProvenanceTag provenance="projected_scenario" methodId={result.methodId} />
        <span className={styles.metadata}>{result.planId} · resultado hipotético</span>
      </div>
      <ReductionTargetView target={result.summary.target} title="Resultado de la simulación" />
      <PlanningSection title="Dónde cambia el riesgo">
        <ScenarioMap result={result} />
      </PlanningSection>
      {result.levelCountsBefore && result.levelCountsAfter && (
        <PlanningSection title="Inmuebles por nivel en todo el territorio">
          <RiskDistribution
            counts={result.levelCountsBefore}
            projected={result.levelCountsAfter}
            unit="Inmuebles"
          />
        </PlanningSection>
      )}
      {result.summary.sensitivity && (
        <PlanningSection title="Sensibilidad de los coeficientes (±20 %)" flush>
          <ScrollTable label="Comparación de sensibilidad">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Escenario</th>
                  <th scope="col" className={styles.right}>
                    Amenaza / vulnerabilidad física
                  </th>
                  <th scope="col" className={styles.right}>
                    Críticos después
                  </th>
                  <th scope="col" className={styles.right}>
                    Personas que bajan
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.summary.sensitivity.map((scenario) => (
                  <tr key={scenario.label}>
                    <td>{SCENARIO_LABEL[scenario.label] ?? scenario.label}</td>
                    <td className={styles.right}>
                      {formatFactor(scenario.factors.hazard)} /{' '}
                      {formatFactor(scenario.factors.physicalVulnerability)}
                    </td>
                    <td className={styles.right}>{formatInt(scenario.criticalAfter)}</td>
                    <td className={styles.right}>{formatInt(scenario.peopleLowered)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </PlanningSection>
      )}
      <PlanningSection title="Zonas del escenario" flush>
        <ScrollTable label="Resultados de simulación por zona">
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Zona</th>
                <th scope="col">Medida</th>
                <th scope="col" className={styles.right}>
                  Inmuebles
                </th>
                <th scope="col" className={styles.right}>
                  Críticos antes → después
                </th>
                <th scope="col" className={styles.right}>
                  Personas que bajan
                </th>
              </tr>
            </thead>
            <tbody>
              {result.zones.map((zone) => (
                <tr key={zone.zoneId}>
                  <td>
                    {zone.zoneName ?? zone.zoneId}
                    <div className={styles.code}>{zone.zoneId}</div>
                  </td>
                  <td>
                    <MeasureTag measure={zone.measure} />
                  </td>
                  <td className={styles.right}>{formatInt(zone.propertyCount)}</td>
                  <td className={styles.right}>
                    {formatInt(zone.target?.criticalBefore)} → {formatInt(zone.target?.criticalAfter)}
                  </td>
                  <td className={styles.right}>{formatInt(zone.target?.peopleLowered)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollTable>
      </PlanningSection>
      {result.changes && result.changes.length > 0 && (
        <div className={`${styles.section} ${styles.body}`}>
          <details className={styles.details}>
            <summary>Inmuebles que cambian de nivel ({formatInt(result.changes.length)})</summary>
            <ul className={styles.changes}>
              {result.changes.map((change) => (
                <li key={change.propertyId} className={styles.line}>
                  <span className={styles.code}>{change.propertyId}</span>
                  <RiskBadge level={change.levelBefore} />
                  <span aria-label="a">→</span>
                  <RiskBadge level={change.levelAfter} />
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
      {result.summary.cost && (
        <PlanningSection title="Costo estimado del escenario">
          <CostTable cost={result.summary.cost} />
        </PlanningSection>
      )}
    </div>
  );
}

/** A factor of 0.6 means the component keeps 60 %: shown to people as "−40 %". */
const reductionLabel = (factor: number) => `−${Math.round((1 - factor) * 100)}\u00a0%`;

type WorkQuantity = { linearMeters?: number | undefined; hectares?: number | undefined };

function Coefficient({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className={styles.factorLabel}>
        <span>{label}</span>
        <output className={styles.numeric}>{reductionLabel(value)}</output>
      </div>
      <Slider
        ariaLabelForHandle={label}
        ariaValueTextFormatterForHandle={(v) => `Reduce ${Math.round((1 - (v ?? 0)) * 100)} %`}
        min={0}
        max={1}
        step={0.05}
        value={value}
        onChange={onChange}
        tooltip={{ open: false }}
      />
    </div>
  );
}

export default function SimulationPage() {
  const plan = useQuery(queries.plan());
  const summary = useQuery(queries.planSummary());
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const [hazard, setHazard] = useState<number | null>(null);
  const [vf, setVf] = useState<number | null>(null);
  const [works, setWorks] = useState<Record<string, WorkQuantity>>({});
  const defaults = summary.data?.assumptions?.factors;
  const hazardValue = hazard ?? defaults?.hazard ?? 0.6;
  const vfValue = vf ?? defaults?.physicalVulnerability ?? 0.5;

  const autoRun = useRef(false);
  const sim = useMutation({
    mutationFn: async (body: PlanSimulationRequest) => unwrap(await api.POST('/simulations', { body })),
  });

  const toggle = (id: string) =>
    setZoneIds((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]));
  const updateWork = (id: string, key: keyof WorkQuantity, value: number | null) => {
    setWorks((previous) => ({
      ...previous,
      [id]: { ...previous[id], [key]: value ?? undefined },
    }));
  };
  const run = () => {
    autoRun.current = true;
    const workQuantities = Object.fromEntries(
      Object.entries(works).filter(([id]) => zoneIds.length === 0 || zoneIds.includes(id)),
    );
    sim.mutate({
      ...(zoneIds.length ? { zoneIds } : {}),
      factors: { hazard: hazardValue, physicalVulnerability: vfValue },
      ...(Object.keys(workQuantities).length ? { workQuantities } : {}),
    });
  };

  // Show the full-plan scenario as soon as the page opens; the button recalculates with new parameters.
  useEffect(() => {
    if (autoRun.current || summary.isPending) return;
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once, after the plan defaults load
  }, [summary.isPending]);

  return (
    <PageContainer>
      <PageHeader
        title="Simular intervención"
        description="Qué pasa con el riesgo si se ejecutan las medidas del plan. Al abrir se muestra el plan completo; cambie zonas o parámetros y vuelva a calcular."
      />
      <div className={styles.controlsLayout}>
        <PlanningSection title="Parámetros del escenario">
          <QueryBoundary query={plan}>
            {(zones) => (
              <div className={styles.stack}>
                <fieldset className={styles.fieldset}>
                  <legend>
                    <span className={styles.toolbar}>
                      <strong>Zonas ({zoneIds.length || 'todas'})</strong>
                      {zoneIds.length > 0 && (
                        <Button type="link" size="small" onClick={() => setZoneIds([])}>
                          Todas
                        </Button>
                      )}
                    </span>
                  </legend>
                  <ul className={styles.zoneOptions}>
                    {zones.map((zone) => (
                      <li key={zone.zoneId}>
                        <Checkbox
                          checked={zoneIds.includes(zone.zoneId)}
                          onChange={() => toggle(zone.zoneId)}
                        >
                          <span className={styles.zoneOption}>
                            <span>{zone.zoneName ?? zone.zoneId}</span>
                            <span className={styles.metadata}>
                              {zone.zoneId}
                              {zone.hazardType && ` · ${HAZARD_LABEL[zone.hazardType]}`}
                            </span>
                          </span>
                        </Checkbox>
                      </li>
                    ))}
                  </ul>
                </fieldset>
                <div className={styles.stack}>
                  <Coefficient
                    label="Obra de mitigación: reduce la amenaza"
                    value={hazardValue}
                    onChange={setHazard}
                  />
                  <Coefficient
                    label="Mejoramiento de vivienda: reduce la vulnerabilidad física"
                    value={vfValue}
                    onChange={setVf}
                  />
                  <p className={styles.metadata}>
                    Valores del plan: amenaza {reductionLabel(defaults?.hazard ?? 0.6)}, vulnerabilidad física{' '}
                    {reductionLabel(defaults?.physicalVulnerability ?? 0.5)}.
                  </p>
                </div>
                {zoneIds.length > 0 && (
                  <details className={styles.details}>
                    <summary>Cantidades de obra para estimar el costo</summary>
                    {zoneIds.map((id) => (
                      <div className={styles.workRow} key={id}>
                        <span className={styles.code}>{id}</span>
                        <InputNumber
                          min={0}
                          placeholder="m lineales"
                          aria-label={`Metros lineales en ${id}`}
                          value={works[id]?.linearMeters ?? null}
                          onChange={(value) => updateWork(id, 'linearMeters', value)}
                        />
                        <InputNumber
                          min={0}
                          placeholder="hectáreas"
                          aria-label={`Hectáreas en ${id}`}
                          value={works[id]?.hectares ?? null}
                          onChange={(value) => updateWork(id, 'hectares', value)}
                        />
                      </div>
                    ))}
                  </details>
                )}
                <Button
                  type="primary"
                  block
                  icon={<PlayCircleOutlined />}
                  loading={sim.isPending}
                  onClick={run}
                >
                  Simular intervención
                </Button>
                {sim.isPending && (
                  <p role="status" className={styles.metadata}>
                    Calculando escenario…
                  </p>
                )}
                {sim.isSuccess && (
                  <p role="status" className={styles.metadata}>
                    Escenario calculado.
                  </p>
                )}
                {sim.error && <Alert type="error" showIcon title={sim.error.message} />}
              </div>
            )}
          </QueryBoundary>
        </PlanningSection>
        {sim.data ? (
          <Result result={sim.data} />
        ) : (
          <PlanningSection title="Resultado">
            {sim.error ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No se pudo calcular el escenario. Revise los parámetros y vuelva a intentarlo."
              />
            ) : (
              <LoadingState label="Calculando el plan completo…" />
            )}
          </PlanningSection>
        )}
      </div>
    </PageContainer>
  );
}
