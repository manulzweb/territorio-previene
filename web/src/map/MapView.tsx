import type { Layer as DeckLayer, PickingInfo } from '@deck.gl/core';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import MapGL, {
  NavigationControl,
  ScaleControl,
  useControl,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import styles from './Map.module.css';
import { useBasemap } from './basemap';
import { BasemapNotice } from './BasemapNotice';
import './workerUrl';
import { focusProperty } from './focusProperty';
import type { Bounds } from './geo';

function DeckOverlay({
  layers,
  onClick,
  getTooltip,
}: {
  layers: DeckLayer[];
  onClick?: (info: PickingInfo) => void;
  getTooltip?: (info: PickingInfo) => string | null;
}) {
  const overlay = useControl<MapLibreOverlay>(() => new MapLibreOverlay({ layers, onClick, getTooltip }));
  overlay.setProps({ layers, onClick, getTooltip });
  return null;
}

export interface MapViewProps {
  ariaLabel: string;
  deckLayers?: DeckLayer[];
  onPick?: (info: PickingInfo) => void;
  tooltip?: (info: PickingInfo) => string | null;
  /** Fits the map to these bounds whenever `fitKey` changes. */
  fitBounds?: Bounds | null;
  fitKey?: string;
  focusPoint?: [number, number] | undefined;
  interactiveLayerIds?: string[] | undefined;
  onFeatureClick?: (properties: Record<string, unknown>) => void;
  children?: ReactNode;
  className?: string;
  /** Tilts the camera (degrees) for 3D layers; 0 keeps the flat map. */
  pitch?: number;
}

const INITIAL = { longitude: -74.8, latitude: 10.98, zoom: 11.6 };

/** MapLibre (base and native vector layers) + deck.gl (WebGL points with picking). */
export default function MapView({
  ariaLabel,
  deckLayers = [],
  onPick,
  tooltip,
  fitBounds,
  fitKey,
  focusPoint,
  interactiveLayerIds,
  onFeatureClick,
  children,
  className,
  pitch = 0,
}: MapViewProps) {
  const ref = useRef<MapRef>(null);
  const basemap = useBasemap();
  const camera = useMemo(() => ({ pitch, bearing: pitch ? -17 : 0 }), [pitch]);
  useEffect(() => {
    if (!fitBounds || !ref.current || focusPoint) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current.fitBounds(fitBounds, { ...camera, padding: 48, duration: reduce ? 0 : 280, maxZoom: 16.5 });
    // `camera` changes only with `pitch`, which has its own effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitBounds, fitKey, focusPoint]);
  useEffect(() => {
    if (focusPoint && ref.current) focusProperty(ref.current, focusPoint, true);
  }, [focusPoint]);
  useEffect(() => {
    const map = ref.current;
    if (!map) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduce ? 0 : 600;
    if (fitBounds) map.fitBounds(fitBounds, { ...camera, padding: 48, duration, maxZoom: 16.5 });
    else map.easeTo({ ...camera, duration });
    // Only a pitch change re-frames here; bounds changes are handled by the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera]);

  return (
    <div
      className={[styles.canvas, className].filter(Boolean).join(' ')}
      role="region"
      aria-label={ariaLabel}
    >
      <MapGL
        ref={ref}
        initialViewState={{ ...INITIAL, ...camera }}
        maxPitch={70}
        mapStyle={basemap.style}
        onError={basemap.onError}
        onSourceData={basemap.onSourceData}
        style={{ width: '100%', height: '100%' }}
        onLoad={() => {
          const map = ref.current;
          if (!map) return;
          if (focusPoint) focusProperty(map, focusPoint, false);
          else if (fitBounds)
            map.fitBounds(fitBounds, { ...camera, padding: 48, duration: 0, maxZoom: 16.5 });
        }}
        interactiveLayerIds={interactiveLayerIds}
        onClick={(e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (f && onFeatureClick) onFeatureClick(f.properties);
        }}
        attributionControl={{ compact: true }}
        locale={{
          'NavigationControl.ZoomIn': 'Acercar el mapa',
          'NavigationControl.ZoomOut': 'Alejar el mapa',
          'NavigationControl.ResetBearing': 'Volver a mirar hacia el norte',
          'AttributionControl.ToggleAttribution': 'Créditos cartográficos',
        }}
        dragRotate={pitch > 0}
        touchPitch={pitch > 0}
      >
        <NavigationControl showCompass={pitch > 0} visualizePitch position="top-right" />
        <ScaleControl position="bottom-right" />
        {children}
        <DeckOverlay layers={deckLayers} onClick={onPick} getTooltip={tooltip} />
      </MapGL>
      <BasemapNotice basemap={basemap} />
    </div>
  );
}
