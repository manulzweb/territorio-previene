import { Layer, Source } from 'react-map-gl/maplibre';
import type { ZonasCollection } from '@/shared/api/types';
import { hazard, mapColors } from '@/theme/tokens';

type FC = GeoJSON.FeatureCollection;
const subset = (z: ZonasCollection, el: 'zona' | 'cauce'): FC =>
  ({
    type: 'FeatureCollection',
    features: z.features.filter((f) => f.properties.elemento === el),
  }) as unknown as FC;

/** ThreatZoneLayer: relleno translúcido + contorno; el tipo de amenaza se distingue por color y trazo. */
export function ThreatZoneLayer({ zonas, visible }: { zonas: ZonasCollection; visible: boolean }) {
  const vis = visible ? 'visible' : 'none';
  const colorExpr = [
    'match',
    ['get', 'tipo_amenaza'],
    'inundacion',
    hazard.inundacion.color,
    'deslizamiento',
    hazard.deslizamiento.color,
    hazard.incendio_forestal.color,
  ] as unknown as string;
  return (
    <Source id="threat-zones" type="geojson" data={subset(zonas, 'zona')}>
      <Layer
        id="threat-fill"
        type="fill"
        layout={{ visibility: vis }}
        paint={{ 'fill-color': colorExpr, 'fill-opacity': 0.14 }}
      />
      <Layer
        id="threat-line"
        type="line"
        layout={{ visibility: vis }}
        paint={{ 'line-color': colorExpr, 'line-width': 1.5, 'line-dasharray': [3, 2] }}
      />
    </Source>
  );
}

/** WaterwayLayer: cauces del sample. */
export function WaterwayLayer({ zonas, visible }: { zonas: ZonasCollection; visible: boolean }) {
  return (
    <Source id="waterways" type="geojson" data={subset(zonas, 'cauce')}>
      <Layer
        id="waterway-line"
        type="line"
        layout={{ visibility: visible ? 'visible' : 'none' }}
        paint={{ 'line-color': mapColors.waterway, 'line-width': 3 }}
      />
    </Source>
  );
}
