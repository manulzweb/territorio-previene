import { MapLibreOverlay } from '@deck.gl/maplibre';
import type { Layer as DeckLayer, PickingInfo } from '@deck.gl/core';
import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import MapGL, {
  NavigationControl,
  ScaleControl,
  useControl,
  type MapLayerMouseEvent,
  type MapRef,
} from 'react-map-gl/maplibre';
import { resolveMapStyle } from './baseStyle';
import styles from './MapShell.module.css';
import { useMapUi } from './store';

setWorkerUrl(`${import.meta.env.BASE_URL}maplibre/maplibre-gl-worker.mjs`);

export type Bounds = [number, number, number, number];

function DeckOverlay({ layers, onClick }: { layers: DeckLayer[]; onClick?: (info: PickingInfo) => void }) {
  const overlay = useControl<MapLibreOverlay>(() => new MapLibreOverlay({ layers, onClick }));
  overlay.setProps({ layers, onClick });
  return null;
}

export interface MapShellProps {
  ariaLabel: string;
  deckLayers?: DeckLayer[];
  onPick?: (info: PickingInfo) => void;
  /** Encuadra el mapa a estos límites cuando cambia `fitKey`. */
  fitBounds?: Bounds | null;
  fitKey?: string;
  /** Margen izquierdo (px) reservado por paneles superpuestos al encuadrar. */
  fitPaddingLeft?: number;
  /** Capas nativas (MapLibre) seleccionables y su manejador de clic. */
  interactiveLayerIds?: string[];
  onFeatureClick?: (properties: Record<string, unknown>) => void;
  children?: ReactNode;
  className?: string;
}

const INITIAL = { longitude: -74.8, latitude: 10.96, zoom: 11.5 };

/** Contenedor reutilizable: MapLibre (base y capas vectoriales nativas) + deck.gl (WebGL con picking). */
export default function MapShell({
  ariaLabel,
  deckLayers = [],
  onPick,
  fitBounds,
  fitKey,
  fitPaddingLeft = 24,
  interactiveLayerIds,
  onFeatureClick,
  children,
  className,
}: MapShellProps) {
  const ref = useRef<MapRef>(null);
  const setBounds = useMapUi((s) => s.setBounds);
  const style = useMemo(resolveMapStyle, []);
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const publishBounds = useCallback(() => {
    const b = ref.current?.getBounds();
    if (b) setBounds([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
  }, [setBounds]);

  useEffect(() => {
    if (!fitBounds || !ref.current) return;
    ref.current.fitBounds(fitBounds, {
      padding: { top: 72, left: fitPaddingLeft, right: 24, bottom: 24 },
      duration: reduce ? 0 : 400,
      maxZoom: 17,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo reencuadra cuando cambia fitKey
  }, [fitKey]);

  return (
    <div className={`${styles.root} ${className ?? ''}`} role="region" aria-label={ariaLabel}>
      <MapGL
        ref={ref}
        initialViewState={INITIAL}
        mapStyle={style}
        style={{ width: '100%', height: '100%' }}
        onLoad={publishBounds}
        onMoveEnd={publishBounds}
        interactiveLayerIds={interactiveLayerIds}
        onClick={(e: MapLayerMouseEvent) => {
          const f = e.features?.[0];
          if (f && onFeatureClick) onFeatureClick(f.properties);
        }}
        attributionControl={{ compact: true }}
        dragRotate={false}
        touchPitch={false}
        cursor="grab"
      >
        <NavigationControl showCompass={false} position="top-right" />
        <ScaleControl position="bottom-right" />
        {children}
        <DeckOverlay layers={deckLayers} onClick={onPick} />
      </MapGL>
    </div>
  );
}
