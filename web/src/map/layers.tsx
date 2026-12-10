import { ScatterplotLayer } from '@deck.gl/layers';
import { useMemo } from 'react';
import { Layer, Source } from 'react-map-gl/maplibre';
import type { PlanZone, PointFeature, PropertyFeature, RiskLevel, ZoneCollection } from '@/lib/api/types';
import { HAZARD_HEX, MAP_HEX, RISK_HEX, hexToRgba } from '@/lib/tokens';
import { DENSITY_COLORS, MAP_INTERVENTION_COLOR } from './palette';

const DARK = hexToRgba('#070b12');
const levelColor = (l: RiskLevel, a = 235) => hexToRgba(RISK_HEX[l], a);
const RADIUS: Record<RiskLevel, number> = { low: 5, medium: 6, high: 7.5, critical: 9.5 };

export const LAYER_IDS = {
  property: 'property-risk',
  station: 'rain-stations',
  event: 'historical-events',
  newConstruction: 'new-construction',
  scenario: 'scenario',
} as const;

/** Properties coloured by level; critical points are larger. Selection gets a white ring. */
const LEVEL_ORDER: Record<RiskLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};
const drawOrder = new WeakMap<PropertyFeature[], PropertyFeature[]>();
/** deck.gl paints in data order: sort by level so critical properties are never hidden under low ones. */
export function byLevelForDrawing(data: PropertyFeature[]): PropertyFeature[] {
  let sorted = drawOrder.get(data);
  if (!sorted) {
    sorted = [...data].sort((x, y) => LEVEL_ORDER[x.properties.level] - LEVEL_ORDER[y.properties.level]);
    drawOrder.set(data, sorted);
  }
  return sorted;
}

export function propertyRiskLayer(p: {
  data: PropertyFeature[];
  visible: boolean;
  selectedId?: string | undefined;
}) {
  return new ScatterplotLayer<PropertyFeature>({
    id: LAYER_IDS.property,
    data: byLevelForDrawing(p.data),
    visible: p.visible,
    pickable: true,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: (d) => levelColor(d.properties.level),
    getRadius: (d) => RADIUS[d.properties.level],
    radiusUnits: 'meters',
    radiusMinPixels: 3,
    radiusMaxPixels: 14,
    stroked: true,
    getLineColor: (d) => (d.properties.propertyId === p.selectedId ? hexToRgba(MAP_HEX.selection) : DARK),
    getLineWidth: (d) => (d.properties.propertyId === p.selectedId ? 3 : 1),
    lineWidthUnits: 'pixels',
    updateTriggers: { getLineColor: [p.selectedId], getLineWidth: [p.selectedId] },
  });
}

function contextLayer(id: string, data: PointFeature[], visible: boolean, color: string, r: number) {
  return new ScatterplotLayer<PointFeature>({
    id,
    data,
    visible,
    pickable: true,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: hexToRgba(color, 60),
    getLineColor: hexToRgba(color, 230),
    stroked: true,
    getLineWidth: 1.5,
    lineWidthUnits: 'pixels',
    getRadius: r,
    radiusUnits: 'pixels',
  });
}
export const rainStationLayer = (data: PointFeature[], visible: boolean) =>
  contextLayer(LAYER_IDS.station, data, visible, MAP_HEX.rainStation, 10);
export const historicalEventLayer = (data: PointFeature[], visible: boolean) =>
  contextLayer(LAYER_IDS.event, data, visible, MAP_HEX.historicalEvent, 4);

/** Empty ring around properties built in 2026 that have not been visited. */
export function newConstructionLayer(data: PropertyFeature[], visible: boolean) {
  return new ScatterplotLayer<PropertyFeature>({
    id: LAYER_IDS.newConstruction,
    data: data.filter((d) => d.properties.flags.includes('new_construction_unvisited')),
    visible,
    pickable: false,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    filled: false,
    stroked: true,
    getLineColor: hexToRgba(MAP_HEX.newConstruction, 220),
    getLineWidth: 1.5,
    lineWidthUnits: 'pixels',
    getRadius: 11,
    radiusUnits: 'pixels',
  });
}

/** Projected level after a plan simulation (only properties whose level changes). */
export function scenarioLayer(data: PropertyFeature[], after: Map<string, RiskLevel>) {
  return new ScatterplotLayer<PropertyFeature>({
    id: LAYER_IDS.scenario,
    data: data.filter((d) => after.has(d.properties.propertyId)),
    pickable: false,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: (d) => levelColor(after.get(d.properties.propertyId) ?? d.properties.level),
    getLineColor: hexToRgba('#ffffff', 220),
    stroked: true,
    getLineWidth: 1.5,
    lineWidthUnits: 'pixels',
    getRadius: 9,
    radiusUnits: 'meters',
    radiusMinPixels: 4,
    radiusMaxPixels: 12,
    updateTriggers: { getFillColor: [after] },
  });
}

type FC = GeoJSON.FeatureCollection;
const subset = (z: ZoneCollection, element: 'zone' | 'watercourse'): FC =>
  ({
    type: 'FeatureCollection',
    features: z.features.filter((f) => f.properties.element === element),
  }) as unknown as FC;

const hazardColor = [
  'match',
  ['get', 'hazardType'],
  'flood',
  HAZARD_HEX.flood,
  'landslide',
  HAZARD_HEX.landslide,
  HAZARD_HEX.wildfire,
] as unknown as string;

/** Hazard zones: translucent fill + dashed outline coloured by hazard type; optional highlighted zone. */
export function HazardZoneLayer({
  zones,
  visible,
  highlightZoneId,
}: {
  zones: ZoneCollection;
  visible: boolean;
  highlightZoneId?: string | undefined;
}) {
  const vis = visible ? 'visible' : 'none';
  return (
    <Source id="hazard-zones" type="geojson" data={subset(zones, 'zone')}>
      <Layer
        id="hazard-fill"
        type="fill"
        layout={{ visibility: vis }}
        paint={{ 'fill-color': hazardColor, 'fill-opacity': 0.08 }}
      />
      <Layer
        id="hazard-line"
        type="line"
        layout={{ visibility: vis }}
        paint={{
          'line-color': hazardColor,
          'line-opacity': 0.7,
          'line-width': 1.2,
          'line-dasharray': [3, 2],
        }}
      />
      <Layer
        id="hazard-highlight"
        type="line"
        filter={['==', ['get', 'zoneId'], highlightZoneId ?? '']}
        layout={{ visibility: vis }}
        paint={{ 'line-color': '#e6edf5', 'line-width': 2.5 }}
      />
    </Source>
  );
}

export function WaterwayLayer({ zones, visible }: { zones: ZoneCollection; visible: boolean }) {
  return (
    <Source id="waterways" type="geojson" data={subset(zones, 'watercourse')}>
      <Layer
        id="waterway-line"
        type="line"
        layout={{ visibility: visible ? 'visible' : 'none' }}
        paint={{ 'line-color': MAP_HEX.waterway, 'line-width': 2.5, 'line-opacity': 0.85 }}
      />
    </Source>
  );
}

/** Density is a relative screen-space aggregation of the filtered source, with no modeled probability. */
export type DensityMetric = 'risk' | 'people' | 'critical';

export function DensityLayer({ features, metric }: { features: PropertyFeature[]; metric: DensityMetric }) {
  const source = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point, { weight: number }>>(
    () => ({
      type: 'FeatureCollection',
      features: features.flatMap(({ geometry, properties }) => {
        const weight =
          metric === 'risk'
            ? properties.score / 100
            : metric === 'people'
              ? properties.people / 10
              : Number(properties.level === 'critical');
        return weight > 0 ? [{ type: 'Feature', geometry, properties: { weight } }] : [];
      }),
    }),
    [features, metric],
  );
  return (
    <Source id="territory-density" type="geojson" data={source}>
      <Layer
        id="territory-density-layer"
        type="heatmap"
        paint={{
          'heatmap-weight': ['get', 'weight'],
          'heatmap-radius': 24,
          'heatmap-opacity': 0.67,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(25,74,145,0)',
            0.2,
            DENSITY_COLORS[0],
            0.45,
            DENSITY_COLORS[1],
            0.7,
            DENSITY_COLORS[2],
            1,
            DENSITY_COLORS[3],
          ],
        }}
      />
    </Source>
  );
}

/** Zone-level priorities and recommendations from the published intervention plan. */
export function PlanZoneLayer({
  zones,
  plan,
  zoneId,
}: {
  zones: ZoneCollection;
  plan: PlanZone[];
  zoneId?: string | undefined;
}) {
  const source = useMemo(() => {
    const byZone = new Map(plan.map((entry) => [entry.zoneId, entry]));
    return {
      type: 'FeatureCollection' as const,
      features: subset(zones, 'zone').features.flatMap((feature) => {
        const featureZoneId: unknown = feature.properties?.zoneId;
        const entry = typeof featureZoneId === 'string' ? byZone.get(featureZoneId) : undefined;
        return entry
          ? [
              {
                ...feature,
                properties: { zoneId: entry.zoneId, priority: entry.priority, measure: entry.measure },
              },
            ]
          : [];
      }),
    };
  }, [zones, plan]);
  return (
    <Source id="zone-intervention-plan" type="geojson" data={source}>
      <Layer
        id="plan-zone-priority"
        type="fill"
        paint={{
          'fill-color': [
            'match',
            ['get', 'measure'],
            'relocate',
            MAP_INTERVENTION_COLOR.relocate,
            'mitigate',
            MAP_INTERVENTION_COLOR.mitigate,
            'monitor_control',
            MAP_INTERVENTION_COLOR.monitor_control,
            MAP_INTERVENTION_COLOR.communicate,
          ],
          'fill-opacity': ['case', ['==', ['get', 'zoneId'], zoneId ?? ''], 0.35, 0.2],
        }}
      />
      <Layer
        id="plan-zone-outline"
        type="line"
        paint={{
          'line-color': '#15394b',
          'line-width': ['interpolate', ['linear'], ['get', 'priority'], 1, 3, 14, 1],
        }}
      />
    </Source>
  );
}
