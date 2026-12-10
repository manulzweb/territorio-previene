import type { StyleSpecification } from 'maplibre-gl';
import { env } from '@/config/env';

/**
 * Base map: configurable style URL; otherwise a desaturated OSM reference layer
 * with subdued detail so territorial overlays remain distinct. The nginx CSP only allows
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
        minzoom: 0,
        attribution: env.VITE_MAP_ATTRIBUTION || '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#e4eaf0' } },
      {
        id: 'base',
        type: 'raster',
        source: 'base',
        paint: {
          // Light, slightly desaturated: streets and water stay readable under the risk layers.
          'raster-saturation': -0.35,
          'raster-contrast': 0.05,
          'raster-opacity': 1,
        },
      },
    ],
  };
}
