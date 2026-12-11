import { useMutation } from '@tanstack/react-query';
import { Segmented } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import MapGL, { AttributionControl, Layer, ScaleControl, Source, type MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { api, unwrap } from '@/lib/api/client';
import type { PlanZone, PointFeature, PropertyFeature, RiskLevel, ZoneCollection } from '@/lib/api/types';
import { HAZARD_HEX, MAP_HEX, RISK_HEX } from '@/lib/tokens';
import { focusProperty } from '@/map/focusProperty';
import type { Bounds } from '@/map/geo';
import { DENSITY_COLORS, MAP_INTERVENTION_COLOR } from '@/map/palette';
import type { DensityMetric } from '@/map/layers';
import { useMapUi } from '@/map/store';
import { prefersReducedMotion } from './capability';
import { MapcnControls } from './MapcnControls';
import styles from './MapboxTerritory.module.css';

const STANDARD_STYLE = 'mapbox://styles/mapbox/standard';
const INITIAL = { longitude: -74.8, latitude: 10.98, zoom: 12, pitch: 49, bearing: -16 };
const PADDING = 52;
type FeatureCollection<G extends GeoJSON.Geometry = GeoJSON.Geometry> = GeoJSON.FeatureCollection<G>;
const HAZARD_PAINT = [
  'match',
  ['get', 'hazardType'],
  'flood',
  HAZARD_HEX.flood,
  'landslide',
  HAZARD_HEX.landslide,
  HAZARD_HEX.wildfire,
] as const;

interface Props {
  token: string;
  properties: PropertyFeature[];
  zones: ZoneCollection | undefined;
  stations: PointFeature[];
  events: PointFeature[];
  plan: PlanZone[] | undefined;
  density: DensityMetric | undefined;
  selectedId: string | undefined;
  zoneId: string | undefined;
  fit: Bounds | null;
  focusPoint: [number, number] | undefined;
  canSimulate: boolean;
  onSelect: (id: string) => void;
  onZoneSelect: (id: string) => void;
  onUnavailable: () => void;
}

/** Risk markers occupy a small square around each reported point. They are not building footprints. */
function footprint([lng = 0, lat = 0]: GeoJSON.Position): GeoJSON.Polygon {
  const dy = 0.000038;
  const dx = dy / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
  return {
    type: 'Polygon',
    coordinates: [
      [
        [lng - dx, lat - dy],
        [lng + dx, lat - dy],
        [lng + dx, lat + dy],
        [lng - dx, lat + dy],
        [lng - dx, lat - dy],
      ],
    ],
  };
}

function zoneGeometry(zones: ZoneCollection | undefined, plan: PlanZone[] | undefined): FeatureCollection {
  const actions = new Map(plan?.map((zone) => [zone.zoneId, zone.measure]));
  return {
    type: 'FeatureCollection',
    features: (zones?.features ?? []).map(({ geometry, properties }) => {
      const measure = actions.get(properties.zoneId);
      return {
        type: 'Feature',
        geometry: geometry as GeoJSON.Geometry,
        properties: {
          zoneId: properties.zoneId,
          hazardType: properties.hazardType,
          element: properties.element,
          measureColor: measure ? MAP_INTERVENTION_COLOR[measure] : null,
        },
      };
    }),
  };
}

function pointContext(features: PointFeature[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: features.map(({ geometry }) => ({
      type: 'Feature',
      geometry,
      properties: {},
    })),
  };
}

export default function MapboxTerritory({
  token,
  properties,
  zones,
  stations,
  events,
  plan,
  density,
  selectedId,
  zoneId,
  fit,
  focusPoint,
  canSimulate,
  onSelect,
  onZoneSelect,
  onUnavailable,
}: Props) {
  const visibility = useMapUi((state) => state.visibility);
  const [map, setMap] = useState<MapRef | null>(null);
  const [ready, setReady] = useState(false);
  const [tilted, setTilted] = useState(true);
  const [scenario, setScenario] = useState<'today' | 'plan'>('today');
  const simulation = useMutation({
    mutationFn: async () => unwrap(await api.POST('/simulations', { body: {} })),
  });
  const projected = useMemo(
    () =>
      new Map<string, RiskLevel>(
        simulation.data?.changes?.map((change) => [change.propertyId, change.levelAfter]),
      ),
    [simulation.data],
  );
  const riskColumns = useMemo<FeatureCollection<GeoJSON.Polygon>>(
    () => ({
      type: 'FeatureCollection',
      features: properties.map(({ geometry, properties: property }) => ({
        type: 'Feature',
        geometry: footprint(geometry.coordinates),
        properties: {
          propertyId: property.propertyId,
          color: RISK_HEX[(scenario === 'plan' && projected.get(property.propertyId)) || property.level],
          height: 3 + 0.24 * property.score,
        },
      })),
    }),
    [properties, projected, scenario],
  );
  const points = useMemo<FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: properties.map(({ geometry, properties: property }) => ({
        type: 'Feature',
        geometry,
        properties: {
          newConstruction: property.flags.includes('new_construction_unvisited'),
          weight:
            density === 'people'
              ? property.people
              : density === 'critical'
                ? Number(property.level === 'critical')
                : property.score / 100,
        },
      })),
    }),
    [properties, density],
  );
  const zoneData = useMemo(() => zoneGeometry(zones, plan), [zones, plan]);
  const stationData = useMemo(() => pointContext(stations), [stations]);
  const eventData = useMemo(() => pointContext(events), [events]);

  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(onUnavailable, 16_000);
    return () => window.clearTimeout(timer);
  }, [ready, onUnavailable]);

  const reset = useCallback(
    (animate: boolean) => {
      if (!map) return;
      const duration = animate && !prefersReducedMotion() ? 700 : 0;
      const orientation = { pitch: tilted ? INITIAL.pitch : 0, bearing: tilted ? INITIAL.bearing : 0 };
      if (fit) map.fitBounds(fit, { ...orientation, padding: PADDING, duration, maxZoom: 16.5 });
      else
        map.easeTo({
          ...orientation,
          center: [INITIAL.longitude, INITIAL.latitude],
          zoom: INITIAL.zoom,
          duration,
        });
    },
    [map, fit, tilted],
  );

  useEffect(() => {
    if (!map || !ready) return;
    if (focusPoint) focusProperty(map, focusPoint, true);
    else reset(true);
  }, [map, ready, focusPoint, reset]);

  return (
    <div className={styles.stage} role="region" aria-label="Mapa 3D de riesgo por inmueble">
      <MapGL
        ref={setMap}
        mapboxAccessToken={token}
        mapStyle={STANDARD_STYLE}
        projection="mercator"
        config={{
          basemap: {
            lightPreset: 'day',
            theme: 'faded',
            show3dObjects: true,
            showPointOfInterestLabels: false,
          },
        }}
        initialViewState={INITIAL}
        maxPitch={72}
        style={{ width: '100%', height: '100%' }}
        onLoad={() => setReady(true)}
        onError={({ error }) => {
          if (!ready || ('status' in error && (error.status === 401 || error.status === 403)))
            onUnavailable();
        }}
        onMouseEnter={() => {
          if (map) map.getCanvas().style.cursor = 'pointer';
        }}
        onMouseLeave={() => {
          if (map) map.getCanvas().style.cursor = '';
        }}
        interactiveLayerIds={[
          ...(visibility.propertyRisk ? ['mapbox-risk-columns'] : []),
          ...(plan || visibility.hazardZones ? ['mapbox-hazards'] : []),
        ]}
        onClick={({ features }) => {
          const found = features?.find((feature) => typeof feature.properties?.propertyId === 'string');
          const propertyId: unknown = found?.properties?.propertyId;
          const zone: unknown = features?.find((feature) => feature.layer?.id === 'mapbox-hazards')
            ?.properties?.zoneId;
          if (typeof propertyId === 'string') onSelect(propertyId);
          else if (typeof zone === 'string') onZoneSelect(zone);
        }}
        attributionControl={false}
      >
        <AttributionControl compact position="bottom-right" />
        <ScaleControl position="bottom-right" />
        <Source id="mapbox-zones" type="geojson" data={zoneData}>
          <Layer
            id="mapbox-hazards"
            type="fill"
            slot="middle"
            filter={['==', ['get', 'element'], 'zone']}
            layout={{ visibility: visibility.hazardZones || plan ? 'visible' : 'none' }}
            paint={{
              'fill-color': ['coalesce', ['get', 'measureColor'], [...HAZARD_PAINT]],
              'fill-opacity': 0.1,
            }}
          />
          <Layer
            id="mapbox-zone-border"
            type="line"
            slot="middle"
            filter={['all', ['==', ['get', 'element'], 'zone'], ['==', ['get', 'zoneId'], zoneId ?? '']]}
            paint={{ 'line-color': MAP_HEX.selection, 'line-width': 2.5 }}
          />
          <Layer
            id="mapbox-waterways"
            type="line"
            slot="middle"
            filter={['==', ['get', 'element'], 'watercourse']}
            layout={{ visibility: visibility.waterways ? 'visible' : 'none' }}
            paint={{ 'line-color': MAP_HEX.waterway, 'line-width': 2.5 }}
          />
        </Source>
        <Source id="mapbox-points" type="geojson" data={points}>
          <Layer
            id="mapbox-density"
            type="heatmap"
            slot="middle"
            layout={{ visibility: density ? 'visible' : 'none' }}
            paint={{
              'heatmap-weight': ['get', 'weight'],
              'heatmap-opacity': 0.7,
              'heatmap-color': [
                'interpolate',
                ['linear'],
                ['heatmap-density'],
                0,
                'rgba(0,0,0,0)',
                0.2,
                DENSITY_COLORS[0],
                1,
                DENSITY_COLORS[DENSITY_COLORS.length - 1]!,
              ],
            }}
          />
          <Layer
            id="mapbox-new"
            type="circle"
            slot="top"
            filter={['==', ['get', 'newConstruction'], true]}
            layout={{ visibility: visibility.newConstruction ? 'visible' : 'none' }}
            paint={{
              'circle-radius': 10,
              'circle-opacity': 0,
              'circle-stroke-color': MAP_HEX.newConstruction,
              'circle-stroke-width': 2,
            }}
          />
        </Source>
        <Source id="mapbox-risk" type="geojson" data={riskColumns}>
          <Layer
            id="mapbox-risk-columns"
            type="fill-extrusion"
            slot="top"
            layout={{ visibility: visibility.propertyRisk ? 'visible' : 'none' }}
            paint={{
              'fill-extrusion-color': ['get', 'color'],
              'fill-extrusion-height': [
                'interpolate',
                ['linear'],
                ['zoom'],
                11,
                ['*', 4, ['get', 'height']],
                16,
                ['get', 'height'],
              ],
              'fill-extrusion-opacity': 0.88,
            }}
          />
          <Layer
            id="mapbox-selection"
            type="line"
            slot="top"
            filter={['==', ['get', 'propertyId'], selectedId ?? '']}
            layout={{ visibility: visibility.propertyRisk ? 'visible' : 'none' }}
            paint={{ 'line-color': MAP_HEX.selection, 'line-width': 3 }}
          />
        </Source>
        <Source id="mapbox-stations" type="geojson" data={stationData}>
          <Layer
            id="mapbox-station-markers"
            type="circle"
            slot="top"
            layout={{ visibility: visibility.rainStations ? 'visible' : 'none' }}
            paint={{
              'circle-radius': 7,
              'circle-color': MAP_HEX.rainStation,
              'circle-stroke-color': MAP_HEX.surface,
              'circle-stroke-width': 2,
            }}
          />
        </Source>
        <Source id="mapbox-events" type="geojson" data={eventData}>
          <Layer
            id="mapbox-event-markers"
            type="circle"
            slot="top"
            layout={{ visibility: visibility.historicalEvents ? 'visible' : 'none' }}
            paint={{
              'circle-radius': 5,
              'circle-color': MAP_HEX.historicalEvent,
              'circle-stroke-color': MAP_HEX.surface,
              'circle-stroke-width': 2,
            }}
          />
        </Source>
      </MapGL>
      {ready && map && (
        <MapcnControls
          map={map}
          tilted={tilted}
          onTilt={() => setTilted((value) => !value)}
          onReset={() => reset(true)}
        />
      )}
      <div className={`${styles.legend} material-chrome`}>
        <p>Color: nivel de riesgo. Altura de las columnas: puntaje actual.</p>
        {canSimulate && (
          <Segmented<'today' | 'plan'>
            aria-label="Escenario del mapa"
            value={scenario}
            options={[
              { value: 'today', label: 'Hoy' },
              { value: 'plan', label: 'Con el plan' },
            ]}
            onChange={(value) => {
              setScenario(value);
              if (value === 'plan' && !simulation.data && !simulation.isPending) simulation.mutate();
            }}
          />
        )}
        {scenario === 'plan' && (
          <p role="status">
            {simulation.isPending && 'Calculando el escenario…'}
            {simulation.isError && 'No se pudo calcular el escenario.'}
            {simulation.data &&
              `Críticos: ${simulation.data.summary.target.criticalBefore} → ${simulation.data.summary.target.criticalAfter}. Proyección del plan.`}
          </p>
        )}
      </div>
    </div>
  );
}
