import type { StyleSpecification } from 'maplibre-gl';
import { useCallback, useMemo, useRef, useState } from 'react';
import { env } from '@/config/env';

/**
 * Base map providers, tried in order. A provider is abandoned when its style cannot be loaded or when
 * several tile requests fail without a single one succeeding. Every host used here must also be allowed
 * in `connect-src` and `img-src` of web/nginx.conf.
 */
export interface Basemap {
  id: string;
  label: string;
  style: string | StyleSpecification;
}

const ATTRIBUTION = env.VITE_MAP_ATTRIBUTION || '© OpenStreetMap contributors';

/** Desaturated OSM raster, kept as the second option (same look the app shipped with). */
const osmRaster: StyleSpecification = {
  version: 8,
  sources: {
    base: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: ATTRIBUTION,
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#e4eaf0' } },
    {
      id: 'base',
      type: 'raster',
      source: 'base',
      paint: {
        // Light and slightly desaturated: streets and water stay readable under the risk layers.
        'raster-saturation': -0.35,
        'raster-contrast': 0.05,
        'raster-opacity': 1,
      },
    },
  ],
};

export function basemapChain(): Basemap[] {
  if (env.VITE_MAP_STYLE_URL)
    return [{ id: 'custom', label: 'mapa base configurado', style: env.VITE_MAP_STYLE_URL }];
  return [
    // Vector style served from a single host (style, tiles and fonts): the one the geo-engines lab renders.
    { id: 'openfreemap', label: 'OpenFreeMap', style: 'https://tiles.openfreemap.org/styles/positron' },
    { id: 'osm', label: 'OpenStreetMap', style: osmRaster },
  ];
}

/** Tile errors tolerated, with no tile ever loading, before moving to the next provider. */
const ERROR_BUDGET = 4;

export interface BasemapState {
  style: string | StyleSpecification;
  provider: Basemap | undefined;
  /** Every provider failed: only the overlays are visible. */
  unavailable: boolean;
  /** Pass to the map's `onError`. */
  onError: (event: { error?: unknown; sourceId?: string }) => void;
  /** Pass to the map's `onSourceData`. */
  onSourceData: (event: { tile?: unknown; isSourceLoaded?: boolean }) => void;
  retry: () => void;
}

export function useBasemap(): BasemapState {
  const chain = useMemo(basemapChain, []);
  const [index, setIndex] = useState(0);
  const errors = useRef(0);
  const loaded = useRef(false);

  const next = useCallback(() => {
    errors.current = 0;
    loaded.current = false;
    setIndex((i) => Math.min(i + 1, chain.length));
  }, [chain.length]);

  const onError = useCallback(
    (event: { error?: unknown }) => {
      if (loaded.current) return; // A working basemap with the odd failed tile is fine.
      errors.current += 1;
      if (
        errors.current >= ERROR_BUDGET ||
        /style|\.json/i.test(String((event.error as Error | undefined)?.message))
      ) {
        next();
      }
    },
    [next],
  );

  const onSourceData = useCallback((event: { tile?: unknown; isSourceLoaded?: boolean }) => {
    if (event.tile || event.isSourceLoaded) loaded.current = true;
  }, []);

  const retry = useCallback(() => {
    errors.current = 0;
    loaded.current = false;
    setIndex(0);
  }, []);

  const provider = chain[index];
  return {
    style: provider?.style ?? osmRaster,
    provider,
    unavailable: index >= chain.length,
    onError,
    onSourceData,
    retry,
  };
}
