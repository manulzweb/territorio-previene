import type { PickingInfo } from '@deck.gl/core';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useMemo } from 'react';
import type { TerritorySearch } from '@/app/router';
import { downloadFile } from '@/lib/api/client';
import { queries } from '@/lib/api/queries';
import { RISK_LEVELS, type LevelCounts, type PointFeature, type PropertyFeature } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { boundsOf } from '@/map/geo';
import {
  HazardZoneLayer,
  LAYER_IDS,
  WaterwayLayer,
  historicalEventLayer,
  newConstructionLayer,
  propertyRiskLayer,
  rainStationLayer,
} from '@/map/layers';
import { LayerControl } from '@/map/LayerControl';
import { Legend } from '@/map/Legend';
import { useMapUi } from '@/map/store';
import { Button } from '@/ui/Button';
import { LevelDistribution } from '@/ui/LevelDistribution';
import { ProvenanceTag } from '@/ui/ProvenanceTag';
import { ErrorState, LoadingState } from '@/ui/states';
import { PriorityList } from './PriorityList';
import { PropertyPanel } from './PropertyPanel';

const MapView = lazy(() => import('@/map/MapView'));

export interface TerritoryPageProps {
  search: TerritorySearch;
  onSearchChange: (s: TerritorySearch) => void;
  canSimulate: boolean;
}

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
  const id = `f-${label}`;
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="eyebrow mb-1 block">
        {label}
      </label>
      <select
        id={id}
        className="field py-1.5 text-xs"
        value={value ?? ''}
        onChange={(e) => onChange((e.target.value || undefined) as T | undefined)}
      >
        <option value="">Todos</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Territory view: real properties from the engine on the map, ranked list and property sheet. */
export function TerritoryPage({ search, onSearchChange, canSimulate }: TerritoryPageProps) {
  const all = useQuery(queries.properties());
  const zones = useQuery(queries.zones());
  const visibility = useMapUi((s) => s.visibility);
  const stations = useQuery({ ...queries.rainStations(), enabled: visibility.rainStations });
  const events = useQuery({ ...queries.historicalEvents(), enabled: visibility.historicalEvents });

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
    newConstructionLayer(all.data?.features ?? [], visibility.newConstruction),
    rainStationLayer(stations.data?.features ?? [], visibility.rainStations),
    historicalEventLayer(events.data?.features ?? [], visibility.historicalEvents),
  ];

  const tooltip = (info: PickingInfo) => {
    const o = info.object as PropertyFeature | PointFeature | undefined;
    if (!o) return null;
    if (info.layer?.id === LAYER_IDS.property) {
      const p = (o as PropertyFeature).properties;
      return `${p.propertyId} · ${LEVEL_LABEL[p.level]} (${p.score.toFixed(1)})\n${p.neighborhood} · ${p.people} personas`;
    }
    const props = o.properties as Record<string, unknown>;
    return Object.entries(props)
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join('\n');
  };

  if (all.isPending) return <LoadingState label="Cargando inmuebles calculados por el motor…" />;
  if (all.error || !all.data) return <ErrorState error={all.error} onRetry={() => void all.refetch()} />;

  const hasFilters = Boolean(
    search.level || search.hazardType || search.zoneId || search.locality || search.neighborhood,
  );

  return (
    <div className="flex h-full min-h-[640px] flex-col lg:flex-row">
      <aside
        aria-label="Filtros y ranking"
        className="flex shrink-0 flex-col border-ink-700/80 bg-ink-950/70 lg:w-[22rem] lg:border-r"
      >
        <div className="space-y-4 border-b border-ink-700/70 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow">Territorio</p>
              <h1 className="text-lg font-semibold tracking-tight">Riesgo por inmueble</h1>
            </div>
            <ProvenanceTag provenance={all.data.provenance} methodId={all.data.methodId} />
          </div>
          <div className="flex gap-2">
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
          </div>
          <div className="flex gap-2">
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
          </div>
          <Select
            label="Zona"
            value={search.zoneId}
            options={zoneOptions}
            onChange={(zoneId) => onSearchChange({ ...search, zoneId, sel: undefined })}
          />
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="text-xs text-ink-300">
                <span className="num font-semibold text-ink-100">{filtered.length}</span> de{' '}
                <span className="num">{all.data.total ?? all.data.features.length}</span> inmuebles
              </p>
              {hasFilters && (
                <button
                  type="button"
                  className="text-xs text-accent-300 hover:underline"
                  onClick={() => onSearchChange({})}
                >
                  Limpiar filtros
                </button>
              )}
            </div>
            <LevelDistribution counts={counts} compact />
          </div>
          {canSimulate && (
            <Button
              size="sm"
              variant="ghost"
              className="w-full justify-start"
              onClick={() => void downloadFile('/results.csv', 'resultados_riesgo.csv')}
            >
              ↓ Descargar resultados (CSV oficial)
            </Button>
          )}
        </div>
        <PriorityList items={ranked} selectedId={search.sel} onSelect={select} />
      </aside>

      <div className="relative min-h-[420px] flex-1">
        <Suspense fallback={<LoadingState label="Cargando mapa…" />}>
          <MapView
            ariaLabel="Mapa de riesgo por inmueble"
            deckLayers={layers}
            tooltip={tooltip}
            onPick={(info) => {
              if (info.layer?.id === LAYER_IDS.property && info.object)
                select((info.object as PropertyFeature).properties.propertyId);
            }}
            fitBounds={fit}
            fitKey={`${search.zoneId ?? ''}|${search.level ?? ''}|${search.hazardType ?? ''}|${search.locality ?? ''}|${search.neighborhood ?? ''}`}
          >
            {zones.data && (
              <>
                <HazardZoneLayer
                  zones={zones.data}
                  visible={visibility.hazardZones}
                  highlightZoneId={search.zoneId}
                />
                <WaterwayLayer zones={zones.data} visible={visibility.waterways} />
              </>
            )}
          </MapView>
        </Suspense>
        <div className="panel absolute bottom-8 left-3 w-56 space-y-4 p-3 shadow-xl">
          <LayerControl
            available={[
              'propertyRisk',
              'hazardZones',
              'waterways',
              'newConstruction',
              'rainStations',
              'historicalEvents',
            ]}
          />
          <Legend />
        </div>
      </div>

      {search.sel && (
        <PropertyPanel propertyId={search.sel} canSimulate={canSimulate} onClose={() => select(undefined)} />
      )}
    </div>
  );
}
