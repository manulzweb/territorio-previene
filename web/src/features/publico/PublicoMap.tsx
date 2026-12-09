import { Layer, Source } from 'react-map-gl/maplibre';
import MapShell from '@/map/MapShell';
import type { PublicoAgregados } from '@/shared/api/types';
import { risk } from '@/theme/tokens';
import { useMemo } from 'react';
import bbox from '@turf/bbox';

const fillExpr = [
  'match',
  ['get', 'nivel'],
  'bajo',
  risk.bajo.fill,
  'medio',
  risk.medio.fill,
  'alto',
  risk.alto.fill,
  risk.critico.fill,
] as unknown as string;

export default function PublicoMap({
  unidades,
  onSelect,
}: {
  unidades: PublicoAgregados['unidades'];
  onSelect: (codigo: string) => void;
}) {
  const data = useMemo(
    () =>
      ({
        type: 'FeatureCollection',
        features: unidades.filter((u) => u.geometria !== null).map((u) => ({
          type: 'Feature',
          geometry: u.geometria,
          properties: { codigo: u.codigo, nivel: u.nivel },
        })),
      }) as unknown as GeoJSON.FeatureCollection,
    [unidades],
  );
  const fit = useMemo(
    () => (data.features.length ? (bbox(data) as [number, number, number, number]) : null),
    [data],
  );
  return (
    <MapShell
      ariaLabel="Mapa de riesgo agregado por zona. La tabla lateral es la alternativa accesible."
      fitBounds={fit}
      fitKey={String(unidades.length)}
      interactiveLayerIds={['zona-fill']}
      onFeatureClick={(p) => onSelect(String(p.codigo))}
    >
      <Source id="agregados" type="geojson" data={data}>
        <Layer id="zona-fill" type="fill" paint={{ 'fill-color': fillExpr, 'fill-opacity': 0.5 }} />
        <Layer id="zona-line" type="line" paint={{ 'line-color': '#1F2937', 'line-width': 1.5 }} />
      </Source>
    </MapShell>
  );
}
