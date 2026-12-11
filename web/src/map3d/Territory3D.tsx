import { AimOutlined, CaretRightOutlined, CompassOutlined, PauseOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { Button, Segmented, Tooltip } from 'antd';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapGL, {
  Layer,
  NavigationControl,
  ScaleControl,
  Source,
  useMap,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import { api, unwrap } from '@/lib/api/client';
import type { PropertyFeature, RiskLevel, ZoneCollection } from '@/lib/api/types';
import { HAZARD_LABEL, LEVEL_LABEL } from '@/lib/labels';
import { HAZARD_HEX, RISK_HEX } from '@/lib/tokens';
import { useBasemap } from '@/map/basemap';
import { BasemapNotice } from '@/map/BasemapNotice';
import '@/map/workerUrl';
import { boundsOf, type Bounds } from '@/map/geo';
import { focusProperty } from '@/map/focusProperty';
import { prefersReducedMotion } from './capability';
import { RiskColumnsLayer, type ColumnInput } from './RiskColumnsLayer';
import styles from './Territory3D.module.css';

const COLUMNS_LAYER_ID = 'risk-columns';
const TILT = 55;
const FRAME_PADDING = { top: 70, bottom: 90, left: 50, right: 50 };
const BEARING = -17;
const INITIAL = { longitude: -74.8, latitude: 10.98, zoom: 11.6, pitch: TILT, bearing: BEARING };

const zoneHeight = [
  'interpolate',
  ['linear'],
  ['zoom'],
  ...[11, 12, 13, 14, 15, 16].flatMap((zoom) => [
    zoom,
    ['*', 2 ** (16 - zoom), ['+', 4, ['*', ['coalesce', ['get', 'riskShare'], 0], 40]]],
  ]),
] as unknown as number;

const hazardColor = [
  'match',
  ['get', 'hazardType'],
  'flood',
  HAZARD_HEX.flood,
  'landslide',
  HAZARD_HEX.landslide,
  HAZARD_HEX.wildfire,
] as unknown as string;

type FC = GeoJSON.FeatureCollection;
const subset = (zones: ZoneCollection, element: 'zone' | 'watercourse', stats?: Map<string, ZoneStats>): FC =>
  ({
    type: 'FeatureCollection',
    features: zones.features
      .filter((f) => f.properties.element === element)
      .map((f) =>
        stats
          ? { ...f, properties: { ...f.properties, riskShare: shareOf(stats.get(f.properties.zoneId)) } }
          : f,
      ),
  }) as unknown as FC;

export interface Territory3DProps {
  properties: PropertyFeature[];
  zones?: ZoneCollection | undefined;
  selectedId?: string | undefined;
  focusPoint?: [number, number] | undefined;
  zoneId?: string | undefined;
  onSelect: (propertyId: string | undefined) => void;
  onZoneSelect?: (zoneId: string) => void;
  /** Called when the 3D renderer cannot start so the page can fall back to the flat map. */
  onUnavailable: (reason: string) => void;
  fitBounds?: Bounds | null | undefined;
  fitKey?: string;
  showProperties: boolean;
  showZones: boolean;
  showWaterways: boolean;
  /** Planners can compare today's risk with the projected risk after the intervention plan. */
  canSimulate: boolean;
  /** Extruded basemap buildings; turned off on constrained devices. */
  buildings?: boolean;
}

/** Everything the tour needs to know about a zone. */
interface TourStop {
  zoneId: string;
  name: string;
  center: [number, number];
  critical: number;
  high: number;
}

interface ZoneStats {
  total: number;
  critical: number;
  high: number;
}

/** Per-zone counts from the displayed properties (the zone contract carries no risk totals). */
function zoneStats(properties: PropertyFeature[]): Map<string, ZoneStats> {
  const stats = new Map<string, ZoneStats>();
  for (const { properties: p } of properties) {
    if (!p.zoneId) continue;
    const entry = stats.get(p.zoneId) ?? { total: 0, critical: 0, high: 0 };
    entry.total += 1;
    if (p.level === 'critical') entry.critical += 1;
    if (p.level === 'high') entry.high += 1;
    stats.set(p.zoneId, entry);
  }
  return stats;
}

const shareOf = (s: ZoneStats | undefined) => (s && s.total > 0 ? (s.critical + s.high) / s.total : 0);

function tourStops(zones: ZoneCollection | undefined, stats: Map<string, ZoneStats>): TourStop[] {
  if (!zones) return [];
  const stops: (TourStop & { share: number })[] = [];
  for (const feature of zones.features) {
    const p = feature.properties;
    if (p.element !== 'zone') continue;
    const b = boundsOf([feature.geometry]);
    if (!b) continue;
    stops.push({
      zoneId: p.zoneId,
      name: p.zoneName || p.zoneId,
      center: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2],
      critical: stats.get(p.zoneId)?.critical ?? 0,
      high: stats.get(p.zoneId)?.high ?? 0,
      share: shareOf(stats.get(p.zoneId)),
    });
  }
  return stops.sort((a, b) => b.share - a.share).slice(0, 5);
}

const BUILDINGS_LAYER_ID = 'basemap-buildings-3d';

/**
 * Adds the Babylon.js layer, and (when the vector basemap is active) extruded OpenStreetMap buildings
 * underneath it. Re-runs after a basemap switch, because changing the style removes custom layers.
 */
function MapAttachments({ layer, buildings }: { layer: RiskColumnsLayer; buildings: boolean }) {
  const { current: ref } = useMap();
  useEffect(() => {
    const map = ref?.getMap();
    if (!map) return;
    const attach = () => {
      if (buildings && !map.getLayer(BUILDINGS_LAYER_ID) && map.getSource('openmaptiles')) {
        // Neutral, translucent volumes: context for the risk columns, never competition for them.
        map.addLayer({
          id: BUILDINGS_LAYER_ID,
          type: 'fill-extrusion',
          source: 'openmaptiles',
          'source-layer': 'building',
          minzoom: 14,
          paint: {
            'fill-extrusion-color': '#ddd3bf',
            'fill-extrusion-opacity': 0.62,
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-height': [
              'interpolate',
              ['linear'],
              ['zoom'],
              14,
              0,
              15.2,
              ['coalesce', ['get', 'render_height'], 7],
            ],
          },
        });
      }
      if (!map.getLayer(COLUMNS_LAYER_ID)) map.addLayer(layer);
    };
    if (map.isStyleLoaded()) attach();
    map.on('style.load', attach);
    return () => {
      map.off('style.load', attach);
      if (map.getStyle()) {
        if (map.getLayer(COLUMNS_LAYER_ID)) map.removeLayer(COLUMNS_LAYER_ID);
        if (map.getLayer(BUILDINGS_LAYER_ID)) map.removeLayer(BUILDINGS_LAYER_ID);
      }
    };
  }, [ref, layer, buildings]);
  return null;
}

export default function Territory3D({
  properties,
  zones,
  selectedId,
  focusPoint,
  zoneId,
  onSelect,
  onZoneSelect,
  onUnavailable,
  fitBounds,
  fitKey,
  showProperties,
  showZones,
  showWaterways,
  canSimulate,
  buildings = true,
}: Territory3DProps) {
  const mapRef = useRef<MapRef>(null);
  const basemap = useBasemap();
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const layer = useMemo(
    () =>
      new RiskColumnsLayer(COLUMNS_LAYER_ID, (error) =>
        onUnavailableRef.current(error instanceof Error ? error.message : 'webgl'),
      ),
    [],
  );
  const reduce = useMemo(prefersReducedMotion, []);

  const stats = useMemo(() => zoneStats(properties), [properties]);
  const zoneData = useMemo(() => (zones ? subset(zones, 'zone', stats) : undefined), [zones, stats]);
  const byId = useMemo(() => new Map(properties.map((f) => [f.properties.propertyId, f])), [properties]);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [scenario, setScenario] = useState<'today' | 'plan'>('today');
  const [tilted, setTilted] = useState(true);
  const [touring, setTouring] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const tourRef = useRef<{ cancelled: boolean } | null>(null);

  const simulation = useMutation({
    mutationFn: async () => unwrap(await api.POST('/simulations', { body: {} })),
  });
  const after = useMemo(
    () =>
      simulation.data
        ? new Map<string, RiskLevel>(simulation.data.changes?.map((c) => [c.propertyId, c.levelAfter]) ?? [])
        : null,
    [simulation.data],
  );

  // Data and state flow into the Babylon layer.
  useEffect(() => {
    const items: ColumnInput[] = properties.map((f) => ({
      id: f.properties.propertyId,
      lng: f.geometry.coordinates[0] as number,
      lat: f.geometry.coordinates[1] as number,
      level: f.properties.level,
      score: f.properties.score,
    }));
    layer.setData(items);
    layer.setScenario(scenario === 'plan' ? after : null);
  }, [layer, properties, after, scenario]);
  useEffect(() => layer.setVisible(showProperties), [layer, showProperties]);
  useEffect(() => layer.setSelected(selectedId ?? null), [layer, selectedId]);
  useEffect(() => layer.setPulse(!reduce), [layer, reduce]);

  const stopTour = useCallback(() => {
    if (tourRef.current) tourRef.current.cancelled = true;
    tourRef.current = null;
    setTouring(false);
    mapRef.current?.getMap().stop();
  }, []);
  useEffect(() => () => stopTour(), [stopTour]);

  /** Frames the bounds with the tilted camera (a flat fit leaves the tilted scene too small). */
  const frame = useCallback(
    (duration: number, pitched = tilted) => {
      const map = mapRef.current;
      if (!map || !fitBounds) return;
      const bearing = pitched ? BEARING : 0;
      const camera = map.cameraForBounds(fitBounds, { padding: FRAME_PADDING, bearing, maxZoom: 16 });
      if (!camera) return;
      map.easeTo({
        center: camera.center,
        zoom: Math.min((camera.zoom ?? 12) + (pitched ? 0.6 : 0), 16.5),
        pitch: pitched ? TILT : 0,
        bearing,
        duration,
      });
    },
    [fitBounds, tilted],
  );

  // Re-frame the camera when the filters change.
  useEffect(() => {
    if (!focusPoint) frame(reduce ? 0 : 900);
    // Only filter changes re-frame; tilting has its own handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, focusPoint]);
  useEffect(() => {
    if (!focusPoint || !mapRef.current) return;
    stopTour();
    focusProperty(mapRef.current, focusPoint, true);
  }, [focusPoint, stopTour]);

  const choosePlan = (value: 'today' | 'plan') => {
    setScenario(value);
    if (value === 'plan' && !simulation.data && !simulation.isPending) simulation.mutate();
  };

  const pointerMove = (event: MapLayerMouseEvent) => {
    const hit = layer.pickAt(event.point.x, event.point.y);
    layer.setHovered(hit?.id ?? null);
    const canvas = event.target.getCanvas();
    canvas.style.cursor = hit ? 'pointer' : '';
    setHover(hit ? { id: hit.id, x: hit.x, y: hit.y } : null);
  };

  const click = (event: MapLayerMouseEvent) => {
    const hit = layer.pickAt(event.point.x, event.point.y);
    if (hit) {
      onSelect(hit.id);
      setAnnouncement(`Inmueble ${hit.id} seleccionado.`);
      return;
    }
    const zone = event.features?.find((f) => f.layer.id === 'zone-extrusion');
    const id: unknown = zone?.properties?.zoneId;
    if (typeof id === 'string' && onZoneSelect) onZoneSelect(id);
  };

  const toggleTilt = () => {
    const next = !tilted;
    setTilted(next);
    mapRef.current?.easeTo({
      pitch: next ? TILT : 0,
      bearing: next ? BEARING : 0,
      duration: reduce ? 0 : 700,
    });
  };

  const resetView = () => {
    stopTour();
    frame(reduce ? 0 : 900);
  };

  const stops = useMemo(() => tourStops(zones, stats), [zones, stats]);
  const startTour = async () => {
    const map = mapRef.current;
    if (!map || stops.length === 0) return;
    const run = { cancelled: false };
    tourRef.current = run;
    setTouring(true);
    setTilted(true);
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    for (const [i, stop] of stops.entries()) {
      if (run.cancelled) return;
      setAnnouncement(
        `Recorrido ${i + 1} de ${stops.length}: ${stop.name}, ${stop.critical} inmuebles críticos y ${stop.high} altos.`,
      );
      const target = { center: stop.center, zoom: 14.9, pitch: 64, bearing: BEARING + i * 38 };
      if (reduce) map.jumpTo(target);
      else map.flyTo({ ...target, speed: 0.55, curve: 1.3, essential: false });
      await wait(reduce ? 3500 : 6500);
    }
    if (!run.cancelled) {
      stopTour();
      resetView();
      setAnnouncement('Recorrido terminado.');
    }
  };

  // Any manual camera gesture ends the tour.
  const onMoveStart = (event: { originalEvent?: unknown }) => {
    if (event.originalEvent && tourRef.current) stopTour();
  };

  const hovered = hover ? byId.get(hover.id) : undefined;
  const counts = simulation.data
    ? { before: simulation.data.levelCountsBefore, after: simulation.data.levelCountsAfter }
    : null;

  return (
    <div className={styles.stage}>
      <MapGL
        ref={mapRef}
        initialViewState={INITIAL}
        maxPitch={75}
        mapStyle={basemap.style}
        onError={basemap.onError}
        onSourceData={basemap.onSourceData}
        style={{ width: '100%', height: '100%' }}
        interactiveLayerIds={['zone-extrusion']}
        onMouseMove={pointerMove}
        onMouseOut={() => {
          layer.setHovered(null);
          setHover(null);
        }}
        onClick={click}
        onMoveStart={onMoveStart}
        onLoad={() => {
          if (focusPoint && mapRef.current) focusProperty(mapRef.current, focusPoint, false);
          else frame(0, true);
        }}
        attributionControl={{ compact: true }}
        locale={{
          'NavigationControl.ZoomIn': 'Acercar el mapa',
          'NavigationControl.ZoomOut': 'Alejar el mapa',
          'NavigationControl.ResetBearing': 'Volver a mirar hacia el norte',
          'AttributionControl.ToggleAttribution': 'Créditos cartográficos',
        }}
      >
        <NavigationControl showCompass visualizePitch position="top-right" />
        <ScaleControl position="bottom-right" />
        {zones && zoneData && (
          <>
            <Source id="zones-3d" type="geojson" data={zoneData}>
              <Layer
                id="zone-extrusion"
                type="fill-extrusion"
                layout={{ visibility: showZones ? 'visible' : 'none' }}
                paint={{
                  'fill-extrusion-color': hazardColor,
                  // Terraces are sized in screen-equivalent units: tall enough to read from the whole
                  // city (zoom 11) and still modest at street level (zoom 16).
                  'fill-extrusion-height': zoneHeight,
                  'fill-extrusion-base': 0,
                  'fill-extrusion-opacity': 0.42,
                }}
              />
              <Layer
                id="zone-outline-3d"
                type="line"
                layout={{ visibility: showZones ? 'visible' : 'none' }}
                paint={{ 'line-color': hazardColor, 'line-width': 1.6, 'line-opacity': 0.9 }}
              />
              <Layer
                id="zone-highlight-3d"
                type="line"
                filter={['==', ['get', 'zoneId'], zoneId ?? '']}
                layout={{ visibility: showZones ? 'visible' : 'none' }}
                paint={{ 'line-color': '#0b2e3a', 'line-width': 3 }}
              />
            </Source>
            <Source id="waterways-3d" type="geojson" data={subset(zones, 'watercourse')}>
              <Layer
                id="waterway-3d"
                type="line"
                layout={{ visibility: showWaterways ? 'visible' : 'none' }}
                paint={{ 'line-color': '#0a6b68', 'line-width': 3, 'line-opacity': 0.9 }}
              />
            </Source>
          </>
        )}
        <MapAttachments layer={layer} buildings={buildings} />
      </MapGL>
      <BasemapNotice basemap={basemap} />

      {hovered && hover && (
        <div className={styles.tooltip} style={{ left: hover.x, top: hover.y }} role="presentation">
          <strong>{hovered.properties.propertyId}</strong>
          <span>
            {LEVEL_LABEL[hovered.properties.level]} · puntaje {hovered.properties.score.toFixed(1)}
          </span>
          <span>{hovered.properties.neighborhood}</span>
        </div>
      )}

      <div className={styles.controls} role="group" aria-label="Controles de la vista 3D">
        <Tooltip title={touring ? 'Detener el recorrido' : 'Recorrer las zonas más críticas'}>
          <Button
            type={touring ? 'primary' : 'default'}
            icon={touring ? <PauseOutlined aria-hidden /> : <CaretRightOutlined aria-hidden />}
            disabled={stops.length === 0}
            aria-pressed={touring}
            onClick={() => (touring ? stopTour() : void startTour())}
          >
            {touring ? 'Detener' : 'Recorrido'}
          </Button>
        </Tooltip>
        <Tooltip title={tilted ? 'Mirar desde arriba' : 'Inclinar el mapa'}>
          <Button
            icon={<CompassOutlined aria-hidden />}
            aria-pressed={tilted}
            aria-label={tilted ? 'Mirar el mapa desde arriba' : 'Inclinar el mapa'}
            onClick={toggleTilt}
          />
        </Tooltip>
        <Tooltip title="Volver a la vista inicial">
          <Button
            icon={<AimOutlined aria-hidden />}
            aria-label="Volver a la vista inicial"
            onClick={resetView}
          />
        </Tooltip>
      </div>

      {canSimulate && (
        <div className={styles.scenario}>
          <Segmented
            aria-label="Escenario del mapa"
            value={scenario}
            onChange={choosePlan}
            options={[
              { value: 'today', label: 'Hoy' },
              { value: 'plan', label: 'Con el plan' },
            ]}
          />
          {scenario === 'plan' && (
            <p role="status" className={styles.scenarioNote}>
              {simulation.isPending && 'Calculando el escenario…'}
              {simulation.isError && 'No se pudo calcular el escenario.'}
              {counts?.before && counts.after && (
                <>
                  Críticos <strong>{counts.before.critical}</strong> →{' '}
                  <strong>{counts.after.critical}</strong> · Altos <strong>{counts.before.high}</strong> →{' '}
                  <strong>{counts.after.high}</strong>. Simulación, no medición.
                </>
              )}
            </p>
          )}
        </div>
      )}

      <div className={styles.legend}>
        <p className={styles.legendTitle}>Cómo leer el mapa</p>
        <ul>
          {(['critical', 'high', 'medium', 'low'] as const).map((level) => (
            <li key={level}>
              <span className={styles.swatch} style={{ backgroundColor: RISK_HEX[level] }} aria-hidden />
              {LEVEL_LABEL[level]}
            </li>
          ))}
        </ul>
        <p className={styles.legendNote}>Color = nivel de riesgo. Altura = puntaje (0–100).</p>
        <p className={styles.legendNote}>
          Terrazas = zonas de amenaza ({HAZARD_LABEL.flood.toLowerCase()},{' '}
          {HAZARD_LABEL.landslide.toLowerCase()}); más altas cuanto mayor la proporción de inmuebles altos o
          críticos.
        </p>
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
