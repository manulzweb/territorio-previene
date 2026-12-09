import type { StyleSpecification } from 'maplibre-gl';
import { env } from '@/config/env';

/** Estilo base: URL configurable; si no, raster OSM con atribución (revisar política de uso de tiles en producción). */
export function resolveMapStyle(): string | StyleSpecification {
  if (env.VITE_MAP_STYLE_URL) return env.VITE_MAP_STYLE_URL;
  return {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: env.VITE_MAP_ATTRIBUTION || '© OpenStreetMap contributors',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#EAEEF3' } },
      {
        id: 'osm',
        type: 'raster',
        source: 'osm',
        paint: { 'raster-saturation': -0.6, 'raster-opacity': 0.85 },
      },
    ],
  };
}
