import type { Layer as DeckLayer, PickingInfo } from '@deck.gl/core';
import { MapLibreOverlay } from '@deck.gl/maplibre';
import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import MapGL, {
  NavigationControl,
  ScaleControl,
  useControl,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import { cx } from '@/ui/cx';
import { resolveMapStyle } from './baseStyle';
import type { Bounds } from './geo';

setWorkerUrl(`${import.meta.env.BASE_URL}maplibre/maplibre-gl-worker.mjs`);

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
  interactiveLayerIds?: string[];
  onFeatureClick?: (properties: Record<string, unknown>) => void;
  children?: ReactNode;
  className?: string;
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
  interactiveLayerIds,
  onFeatureClick,
  children,
  className,
}: MapViewProps) {
  const ref = useRef<MapRef>(null);
  const style = useMemo(resolveMapStyle, []);
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!fitBounds || !ref.current) return;
    ref.current.fitBounds(fitBounds, { padding: 48, duration: reduce ? 0 : 500, maxZoom: 16.5 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when fitKey changes
  }, [fitKey]);

  return (
    <div
      className={cx('relative h-full w-full overflow-hidden', className)}
      role="region"
      aria-label={ariaLabel}
    >
      <MapGL
        ref={ref}
        initialViewState={INITIAL}
        mapStyle={style}
        style={{ width: '100%', height: '100%' }}
        onLoad={() =>
          fitBounds && ref.current?.fitBounds(fitBounds, { padding: 48, duration: 0, maxZoom: 16.5 })
        }
        interactiveLayerIds={interactiveLayerIds}
        onClick={(e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (f && onFeatureClick) onFeatureClick(f.properties);
        }}
        attributionControl={{ compact: true }}
        dragRotate={false}
        touchPitch={false}
      >
        <NavigationControl showCompass={false} position="top-right" />
        <ScaleControl position="bottom-right" />
        {children}
        <DeckOverlay layers={deckLayers} onClick={onPick} getTooltip={tooltip} />
      </MapGL>
    </div>
  );
}
