import type { StyleSpecification } from 'maplibre-gl';
import { env } from '@/config/env';

/**
 * Base map: configurable style URL; otherwise a dark raster basemap (CARTO, OSM data) that keeps
 * the risk colours as the only saturated hues on screen. Review tile usage terms for production.
 */
export function resolveMapStyle(): string | StyleSpecification {
  if (env.VITE_MAP_STYLE_URL) return env.VITE_MAP_STYLE_URL;
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: ['a', 'b', 'c'].map((s) => `https://${s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png`),
        tileSize: 256,
        maxzoom: 19,
        attribution: env.VITE_MAP_ATTRIBUTION || '© OpenStreetMap contributors © CARTO',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#070b12' } },
      {
        id: 'base',
        type: 'raster',
        source: 'base',
        paint: { 'raster-opacity': 0.9, 'raster-saturation': -0.3 },
      },
    ],
  };
}
