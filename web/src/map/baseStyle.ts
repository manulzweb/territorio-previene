import type { StyleSpecification } from 'maplibre-gl';
import { env } from '@/config/env';

/**
 * Base map: configurable style URL; otherwise OSM raster tiles rendered dark (brightness range inverted,
 * desaturated) so the risk colours stay the only saturated hues. The nginx CSP only allows
 * tile.openstreetmap.org; review the OSM tile usage policy for production.
 */
export function resolveMapStyle(): string | StyleSpecification {
  if (env.VITE_MAP_STYLE_URL) return env.VITE_MAP_STYLE_URL;
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: env.VITE_MAP_ATTRIBUTION || '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#070b12' } },
      {
        id: 'base',
        type: 'raster',
        source: 'base',
        paint: {
          // min > max inverts luminance: light OSM cartography becomes a dark basemap.
          'raster-brightness-min': 0.92,
          'raster-brightness-max': 0.06,
          'raster-saturation': -0.85,
          'raster-contrast': 0.1,
          'raster-opacity': 0.95,
        },
      },
    ],
  };
}
