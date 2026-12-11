import { SHOW_PEOPLE } from '@/config/privacy';
import {
  DownloadOutlined,
  FilterOutlined,
  AppstoreOutlined,
  CloseOutlined,
  OrderedListOutlined,
} from '@ant-design/icons';
import { Alert, Button, Popover, Segmented, Select as AntSelect } from 'antd';
import { Link } from '@tanstack/react-router';
import type { PickingInfo } from '@deck.gl/core';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useId, useMemo, useState } from 'react';
import type { TerritorySearch } from '@/app/router';
import { env } from '@/config/env';
import { formatScore } from '@/config/format';
import { ApiError, downloadFile } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { RISK_LEVELS, type LevelCounts, type PointFeature, type PropertyFeature } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL, MEASURE_LABEL } from '@/lib/labels';
import { boundsOf } from '@/map/geo';
import {
  DensityLayer,
  HazardZoneLayer,
  LAYER_IDS,
  PlanZoneLayer,
  WaterwayLayer,
  historicalEventLayer,
  newConstructionLayer,
  propertyRiskLayer,
  rainStationLayer,
  type DensityMetric,
} from '@/map/layers';
import { detectSupport3D, initialView, storeView, type MapView as MapViewMode } from '@/map3d/capability';
import { LayerControl } from '@/map/LayerControl';
import { Legend } from '@/map/Legend';
import { DENSITY_COLORS } from '@/map/palette';
import { useMapUi } from '@/map/store';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { PageHeader } from '@/ui/PageHeader';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { EmptyState, ErrorState, LoadingState } from '@/ui/states';
import { PriorityList } from './PriorityList';
import { PropertyPanel } from './PropertyPanel';
import styles from './Territory.module.css';

const MapView = lazy(() => import('@/map/MapView'));
const Territory3D = lazy(() => import('@/map3d/Territory3D'));
const MapboxTerritory = lazy(() => import('@/map3d/MapboxTerritory'));
const MAPBOX_TOKEN = env.VITE_MAPBOX_ACCESS_TOKEN.trim();
const HAS_MAPBOX = MAPBOX_TOKEN.startsWith('pk.');

export interface TerritoryPageProps {
  search: TerritorySearch;
  onSearchChange: (s: TerritorySearch) => void;
  canSimulate: boolean;
}

const DENSITY_OPTIONS: { value: DensityMetric; label: string }[] = [
  // Con SHOW_PEOPLE apagado se omite la opción «personas».
  ...(SHOW_PEOPLE ? [{ value: 'people' as const, label: 'Concentración de personas expuestas' }] : []),
  { value: 'risk', label: 'Concentración de puntajes de riesgo' },
  { value: 'critical', label: 'Concentración de inmuebles críticos' },
];

const DENSITY_NOTE: Record<DensityMetric, string> = {
  risk: 'Puntaje de riesgo de cada inmueble (0 a 100). Más intenso donde se concentran puntajes altos.',
  people: 'Personas por inmueble. Más intenso donde se concentra la población expuesta.',
  critical: 'Inmuebles en riesgo crítico. Más intenso donde se concentran más inmuebles críticos.',
};

function countLevels(features: PropertyFeature[]): LevelCounts {
  const c: LevelCounts = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const f of features) c[f.properties.level] += 1;
  return c;
}

function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (v: T | undefined) => void;
}) {
  const id = useId();
  return (
    <div className={styles.filter}>
      <label htmlFor={id}>{label}</label>
      <AntSelect<T>
        id={id}
        value={value}
        options={options}
        placeholder="Todos"
        allowClear
        virtual={false}
        showSearch={{ optionFilterProp: 'label' }}
        onChange={onChange}
      />
    </div>
  );
}

/** Territory view: real properties from the engine on the map, ranked list and property sheet. */
export function TerritoryPage({ search, onSearchChange, canSimulate }: TerritoryPageProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [density, setDensity] = useState<DensityMetric | undefined>();
  const [planVisible, setPlanVisible] = useState(false);
  const support3d = useMemo(detectSupport3D, []);
  const [view, setView] = useState<MapViewMode>(() => initialView(support3d, HAS_MAPBOX));
  const [fallbackNote, setFallbackNote] = useState<'mapbox' | '3d' | null>(null);
  const fallbackFromMapbox = useCallback(() => {
    setView('3d');
    setFallbackNote('mapbox');
  }, []);
  const chooseView = (next: MapViewMode) => {
    setView(next);
    setFallbackNote(null);
    storeView(next);
  };
  const all = useQuery(queries.properties());
  const zones = useQuery(queries.zones());
  const visibility = useMapUi((s) => s.visibility);
  const stations = useQuery({ ...queries.rainStations(), enabled: visibility.rainStations });
  const events = useQuery({ ...queries.historicalEvents(), enabled: visibility.historicalEvents });
  const plan = useQuery({ ...queries.plan(), enabled: canSimulate && (planVisible || !!search.zoneId) });
  const selectedZonePlan = canSimulate ? plan.data?.find((zone) => zone.zoneId === search.zoneId) : undefined;

  const filtered = useMemo(() => {
    const f = all.data?.features ?? [];
    return f.filter(
      (x) =>
        (!search.level || x.properties.level === search.level) &&
        (!search.hazardType || x.properties.hazardType === search.hazardType) &&
        (!search.zoneId || x.properties.zoneId === search.zoneId) &&
        (!search.locality || x.properties.locality === search.locality) &&
        (!search.neighborhood || x.properties.neighborhood === search.neighborhood),
    );
  }, [all.data, search.level, search.hazardType, search.zoneId, search.locality, search.neighborhood]);

  const ranked = useMemo(
    () => [...filtered].sort((a, b) => a.properties.rank - b.properties.rank),
    [filtered],
  );
  const counts = useMemo(() => countLevels(filtered), [filtered]);
  const focusPoint = useMemo<[number, number] | undefined>(() => {
    const coordinates = filtered.find((item) => item.properties.propertyId === search.sel)?.geometry
      .coordinates;
    const [longitude, latitude] = coordinates ?? [];
    if (longitude !== undefined && latitude !== undefined) return [longitude, latitude];
  }, [filtered, search.sel]);

  const zoneOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const { properties } of zones.data?.features ?? []) {
      if (properties.element === 'zone') options.set(properties.zoneId, properties.zoneName);
    }
    return [...options]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([value, name]) => ({ value, label: name ? `${value} · ${name}` : value }));
  }, [zones.data]);

  const placeOptions = useMemo(() => {
    const localities = new Set<string>();
    const neighborhoods = new Set<string>();
    for (const { properties } of all.data?.features ?? []) {
      if (properties.locality) localities.add(properties.locality);
      if (properties.neighborhood && (!search.locality || properties.locality === search.locality)) {
        neighborhoods.add(properties.neighborhood);
      }
    }
    const options = (values: Set<string>) =>
      [...values].sort((a, b) => a.localeCompare(b, 'es')).map((value) => ({ value, label: value }));
    return { localities: options(localities), neighborhoods: options(neighborhoods) };
  }, [all.data, search.locality]);

  const fit = useMemo(() => {
    if (search.zoneId) {
      const z = zones.data?.features.find((f) => f.properties.zoneId === search.zoneId);
      if (z) return boundsOf([z.geometry]);
    }
    return boundsOf(filtered.map((f) => f.geometry));
  }, [search.zoneId, zones.data, filtered]);

  const select = (id: string | undefined) => onSearchChange({ ...search, sel: id });

  const layers = [
    propertyRiskLayer({ data: filtered, visible: visibility.propertyRisk, selectedId: search.sel }),
    newConstructionLayer(filtered, visibility.newConstruction),
    rainStationLayer(stations.data?.features ?? [], visibility.rainStations),
    historicalEventLayer(events.data?.features ?? [], visibility.historicalEvents),
  ];

  const tooltip = (info: PickingInfo) => {
    const o = info.object as PropertyFeature | PointFeature | undefined;
    if (!o) return null;
    if (info.layer?.id === LAYER_IDS.property) {
      const p = (o as PropertyFeature).properties;
      return `${p.propertyId} · ${LEVEL_LABEL[p.level]} (${formatScore(p.score)})\n${p.neighborhood}${SHOW_PEOPLE ? ` · ${p.people} personas` : ''}`;
    }
    const props = o.properties as Record<string, unknown>;
    return Object.entries(props)
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join('\n');
  };

  if (all.isPending) return <LoadingState label="Cargando el mapa de riesgo…" />;
  // A field account without an assigned zone gets 403: that is a pending setup step, not a failure.
  if (all.error instanceof ApiError && all.error.status === 403)
    return (
      <div className={styles.noZone}>
        <PageHeader title="Mapa de campo" />
        <EmptyState title="Aún no tiene una zona asignada">
          <p>
            Pida a planeación que le asigne una. Cuando la tenga, aquí verá las viviendas de su zona y su
            nivel de riesgo.
          </p>
        </EmptyState>
      </div>
    );
  if (all.error || !all.data) return <ErrorState error={all.error} onRetry={() => void all.refetch()} />;

  const hasFilters = Boolean(
    search.level || search.hazardType || search.zoneId || search.locality || search.neighborhood,
  );
  const activeFilters = [
    ['level', search.level && LEVEL_LABEL[search.level]],
    ['hazardType', search.hazardType && HAZARD_LABEL[search.hazardType]],
    [
      'zoneId',
      search.zoneId && (zoneOptions.find((zone) => zone.value === search.zoneId)?.label ?? search.zoneId),
    ],
    ['locality', search.locality],
    ['neighborhood', search.neighborhood],
  ] as const;

  return (
    <section aria-label="Inteligencia territorial" className={styles.workspace}>
      <header className={styles.toolbar}>
        <div className={styles.titleRow}>
          <div className={styles.context}>
            <h1>Dónde está el riesgo</h1>
            <ProvenanceTag provenance={all.data.provenance} />
            <p className={styles.propertyCount} role="status">
              <strong>{filtered.length}</strong> de {all.data.total ?? all.data.features.length} inmuebles
            </p>
          </div>
          <div className={styles.actions}>
            {support3d.available && (
              <Segmented<MapViewMode>
                aria-label="Tipo de mapa"
                value={view}
                onChange={chooseView}
                options={[
                  ...(HAS_MAPBOX ? [{ value: 'mapbox' as const, label: 'Mapbox 3D' }] : []),
                  { value: '3d', label: HAS_MAPBOX ? '3D libre' : 'Vista 3D' },
                  { value: '2d', label: 'Mapa plano' },
                ]}
              />
            )}
            <Button
              icon={<FilterOutlined aria-hidden />}
              type={hasFilters ? 'primary' : 'default'}
              aria-expanded={filtersOpen}
              aria-controls="territory-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              Filtros
            </Button>
            <Button
              icon={<OrderedListOutlined aria-hidden />}
              type={rankingOpen ? 'primary' : 'default'}
              aria-expanded={rankingOpen}
              aria-controls="territory-ranking"
              onClick={() => setRankingOpen((open) => !open)}
            >
              Prioridades
            </Button>
            {canSimulate && (
              <Button
                icon={<DownloadOutlined aria-hidden />}
                onClick={() => void downloadFile('/results.csv', 'resultados_riesgo.csv')}
              >
                Resultados CSV
              </Button>
            )}
          </div>
        </div>
        {hasFilters && !filtersOpen && (
          <ul className={styles.filterChips} aria-label="Filtros activos">
            {activeFilters.map(
              ([key, label]) =>
                label && (
                  <li key={key}>
                    <button
                      type="button"
                      aria-label={`Quitar filtro: ${label}`}
                      onClick={() =>
                        onSearchChange({
                          ...search,
                          [key]: undefined,
                          ...(key === 'locality' && { neighborhood: undefined }),
                          sel: undefined,
                        })
                      }
                    >
                      {label} <CloseOutlined aria-hidden />
                    </button>
                  </li>
                ),
            )}
          </ul>
        )}
        <div id="territory-filters" hidden={!filtersOpen}>
          <div className={styles.filters}>
            <Select
              label="Nivel"
              value={search.level}
              options={RISK_LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
              onChange={(level) => onSearchChange({ ...search, level, sel: undefined })}
            />
            <Select
              label="Amenaza"
              value={search.hazardType}
              options={(['flood', 'landslide', 'wildfire'] as const).map((h) => ({
                value: h,
                label: HAZARD_LABEL[h],
              }))}
              onChange={(hazardType) => onSearchChange({ ...search, hazardType, sel: undefined })}
            />
            <Select
              label="Localidad"
              value={search.locality}
              options={placeOptions.localities}
              onChange={(locality) =>
                onSearchChange({ ...search, locality, neighborhood: undefined, sel: undefined })
              }
            />
            <Select
              label="Barrio"
              value={search.neighborhood}
              options={placeOptions.neighborhoods}
              onChange={(neighborhood) => onSearchChange({ ...search, neighborhood, sel: undefined })}
            />
            <Select
              label="Zona"
              value={search.zoneId}
              options={zoneOptions}
              onChange={(zoneId) => onSearchChange({ ...search, zoneId, sel: undefined })}
            />
            {hasFilters && (
              <Button type="link" onClick={() => onSearchChange({})}>
                Limpiar filtros
              </Button>
            )}
          </div>
        </div>
      </header>

      <div className={styles.layout}>
        <div className={styles.mapStage}>
          {view === 'mapbox' ? (
            <Suspense fallback={<LoadingState label="Cargando Mapbox 3D…" />}>
              <MapboxTerritory
                token={MAPBOX_TOKEN}
                properties={filtered}
                zones={zones.data}
                stations={stations.data?.features ?? []}
                events={events.data?.features ?? []}
                plan={planVisible ? plan.data : undefined}
                density={density}
                selectedId={search.sel}
                zoneId={search.zoneId}
                fit={fit}
                focusPoint={focusPoint}
                canSimulate={canSimulate}
                onSelect={select}
                onZoneSelect={(zoneId) => onSearchChange({ ...search, zoneId, sel: undefined })}
                onUnavailable={fallbackFromMapbox}
              />
            </Suspense>
          ) : view === '3d' ? (
            <Suspense fallback={<LoadingState label="Cargando el mapa 3D…" />}>
              <Territory3D
                properties={filtered}
                zones={zones.data}
                selectedId={search.sel}
                focusPoint={focusPoint}
                zoneId={search.zoneId}
                onSelect={select}
                onZoneSelect={(zoneId) => onSearchChange({ ...search, zoneId, sel: undefined })}
                onUnavailable={() => {
                  setView('2d');
                  setFallbackNote('3d');
                }}
                fitBounds={fit}
                fitKey={`${search.zoneId ?? ''}|${search.level ?? ''}|${search.hazardType ?? ''}|${search.locality ?? ''}|${search.neighborhood ?? ''}`}
                showProperties={visibility.propertyRisk}
                showZones={visibility.hazardZones}
                showWaterways={visibility.waterways}
                canSimulate={canSimulate}
                buildings={!support3d.constrained}
              />
            </Suspense>
          ) : (
            <Suspense fallback={<LoadingState label="Cargando mapa…" />}>
              <MapView
                ariaLabel="Mapa de riesgo por inmueble"
                deckLayers={layers}
                tooltip={tooltip}
                onPick={(info) => {
                  if (info.layer?.id === LAYER_IDS.property && info.object)
                    select((info.object as PropertyFeature).properties.propertyId);
                }}
                interactiveLayerIds={
                  canSimulate && planVisible && plan.data ? ['plan-zone-priority'] : undefined
                }
                onFeatureClick={(properties) => {
                  if (typeof properties.zoneId === 'string')
                    onSearchChange({ ...search, zoneId: properties.zoneId, sel: undefined });
                }}
                fitBounds={fit}
                fitKey={`${search.zoneId ?? ''}|${search.level ?? ''}|${search.hazardType ?? ''}|${search.locality ?? ''}|${search.neighborhood ?? ''}`}
                focusPoint={focusPoint}
              >
                {density && <DensityLayer features={filtered} metric={density} />}
                {zones.data && (
                  <>
                    <HazardZoneLayer
                      zones={zones.data}
                      visible={visibility.hazardZones}
                      highlightZoneId={search.zoneId}
                    />
                    <WaterwayLayer zones={zones.data} visible={visibility.waterways} />
                    {canSimulate && planVisible && plan.data && (
                      <PlanZoneLayer zones={zones.data} plan={plan.data} zoneId={search.zoneId} />
                    )}
                  </>
                )}
              </MapView>
            </Suspense>
          )}
          <div className={styles.mapTools}>
            <Popover
              trigger="click"
              placement="bottomLeft"
              title="Capas del mapa"
              content={
                <div className={styles.layerPanel}>
                  <LayerControl
                    available={[
                      'propertyRisk',
                      'hazardZones',
                      'waterways',
                      'newConstruction',
                      'rainStations',
                      'historicalEvents',
                    ]}
                    planVisible={canSimulate ? planVisible : undefined}
                    onPlanChange={setPlanVisible}
                  />
                  <Select
                    label="Mapa de calor"
                    value={density}
                    options={DENSITY_OPTIONS}
                    onChange={setDensity}
                  />
                </div>
              }
            >
              <Button icon={<AppstoreOutlined aria-hidden />}>Capas</Button>
            </Popover>
            <Popover
              trigger="click"
              placement="bottomLeft"
              title="Leyenda del mapa"
              content={
                <Legend
                  showHazards={visibility.hazardZones}
                  showRisk={visibility.propertyRisk}
                  plan={canSimulate && planVisible}
                />
              }
            >
              <Button>Leyenda</Button>
            </Popover>
          </div>
          {(fallbackNote || density || selectedZonePlan || (planVisible && plan.isError)) && (
            <div className={styles.mapSummary}>
              {fallbackNote && (
                <p role="status">
                  {fallbackNote === 'mapbox'
                    ? 'Mapbox no está disponible. Se muestra la vista 3D libre.'
                    : 'La vista 3D no está disponible. Se muestra el mapa plano con la misma información.'}
                </p>
              )}
              {density && (
                <>
                  <p>{DENSITY_NOTE[density]}</p>
                  <div className={styles.densityScale}>
                    <span>Baja</span>
                    <span className={styles.densitySwatches} aria-hidden>
                      {DENSITY_COLORS.map((color) => (
                        <span key={color} style={{ backgroundColor: color }} />
                      ))}
                    </span>
                    <span>Alta</span>
                  </div>
                </>
              )}
              {planVisible && plan.isError && (
                <Alert type="error" title="No se pudo cargar el plan territorial" />
              )}
              {selectedZonePlan && (
                <p>
                  Prioridad {selectedZonePlan.priority} · {MEASURE_LABEL[selectedZonePlan.measure]} ·{' '}
                  <Link to="/planner/plan" search={{ zoneId: selectedZonePlan.zoneId }}>
                    Ver plan de zona
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>

        <aside
          id="territory-ranking"
          aria-label="Atender primero"
          className={styles.ranking}
          hidden={!rankingOpen}
        >
          <header className={styles.rankingHead}>
            <h2>Atender primero</h2>

            {hasFilters && !filtersOpen && (
              <Button type="link" size="small" onClick={() => onSearchChange({})}>
                Limpiar filtros
              </Button>
            )}
            <LevelDistribution counts={counts} compact />
            <div className={styles.riskFilters} role="group" aria-label="Filtrar por nivel de riesgo">
              {RISK_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={search.level === level}
                  onClick={() =>
                    onSearchChange({
                      ...search,
                      level: search.level === level ? undefined : level,
                      sel: undefined,
                    })
                  }
                >
                  {LEVEL_LABEL[level]}
                </button>
              ))}
            </div>
          </header>
          <PriorityList items={ranked} selectedId={search.sel} onSelect={select} />
        </aside>
      </div>

      <PropertyPanel
        propertyId={search.sel}
        total={all.data.total ?? all.data.features.length}
        canSimulate={canSimulate}
        onClose={() => select(undefined)}
      />
    </section>
  );
}
