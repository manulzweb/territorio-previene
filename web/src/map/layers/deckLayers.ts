import { ScatterplotLayer } from '@deck.gl/layers';
import type { CapaPuntos, InmuebleFeature, Nivel, Visita } from '@/shared/api/types';
import { mapColors, risk } from '@/theme/tokens';

const hex = (h: string, a = 255): [number, number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};
const DARK = hex('#1F2937');
const WHITE = hex('#FFFFFF');
const levelColor = (n: Nivel) => [...risk[n].rgb, 235] as [number, number, number, number];

export const LAYER_IDS = {
  property: 'PropertyRiskLayer',
  station: 'RainStationLayer',
  event: 'HistoricalEventLayer',
  newConstruction: 'NewConstructionLayer',
  inspection: 'InspectionLayer',
  scenario: 'InterventionScenarioLayer',
} as const;

/** Inmuebles por nivel. Crítico: radio mayor y borde oscuro grueso; selección: anillo de acción. */
export function propertyRiskLayer(p: { data: InmuebleFeature[]; visible: boolean; selectedId?: string }) {
  return new ScatterplotLayer<InmuebleFeature>({
    id: LAYER_IDS.property,
    data: p.data,
    visible: p.visible,
    pickable: true,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: (d) => levelColor(d.properties.nivel),
    getRadius: (d) => (d.properties.nivel === 'critico' ? 9 : d.properties.nivel === 'alto' ? 7.5 : 6),
    radiusUnits: 'meters',
    radiusMinPixels: 4,
    radiusMaxPixels: 16,
    stroked: true,
    getLineColor: (d) =>
      d.properties.id_inmueble === p.selectedId
        ? hex(mapColors.selection)
        : d.properties.nivel === 'critico'
          ? DARK
          : WHITE,
    getLineWidth: (d) =>
      d.properties.id_inmueble === p.selectedId ? 4 : d.properties.nivel === 'critico' ? 2 : 1,
    lineWidthUnits: 'pixels',
    updateTriggers: { getLineColor: [p.selectedId], getLineWidth: [p.selectedId] },
  });
}

type Pt = CapaPuntos['features'][number];

function contextLayer(id: string, data: Pt[], visible: boolean, color: string, r: number) {
  return new ScatterplotLayer<Pt>({
    id,
    data,
    visible,
    pickable: true,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: hex(color, 200),
    getLineColor: WHITE,
    stroked: true,
    getLineWidth: 1,
    lineWidthUnits: 'pixels',
    getRadius: r,
    radiusUnits: 'pixels',
  });
}
export const rainStationLayer = (data: Pt[], visible: boolean) =>
  contextLayer(LAYER_IDS.station, data, visible, mapColors.rainStation, 9);
export const historicalEventLayer = (data: Pt[], visible: boolean) =>
  contextLayer(LAYER_IDS.event, data, visible, mapColors.historicalEvent, 4);

/** Anillo vacío alrededor de inmuebles marcados (construcción nueva sin visita). */
export function newConstructionLayer(data: InmuebleFeature[], visible: boolean) {
  return new ScatterplotLayer<InmuebleFeature>({
    id: LAYER_IDS.newConstruction,
    data: data.filter((d) => d.properties.banderas.includes('construccion_nueva_sin_visita')),
    visible,
    pickable: false,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    filled: false,
    stroked: true,
    getLineColor: hex(mapColors.newConstruction),
    getLineWidth: 2,
    lineWidthUnits: 'pixels',
    getRadius: 12,
    radiusUnits: 'pixels',
  });
}

export function inspectionLayer(data: Visita[], visible: boolean) {
  return new ScatterplotLayer<Visita>({
    id: LAYER_IDS.inspection,
    data: data.filter((v) => v.lon !== undefined && v.lat !== undefined),
    visible,
    pickable: true,
    getPosition: (d) => [d.lon ?? 0, d.lat ?? 0],
    filled: false,
    stroked: true,
    getLineColor: hex(mapColors.inspection),
    getLineWidth: 3,
    lineWidthUnits: 'pixels',
    getRadius: 11,
    radiusUnits: 'pixels',
  });
}

/** Nivel proyectado tras el escenario (solo inmuebles cuyo nivel cambia). */
export function interventionScenarioLayer(
  data: InmuebleFeature[],
  after: Map<string, Nivel>,
  visible: boolean,
) {
  return new ScatterplotLayer<InmuebleFeature>({
    id: LAYER_IDS.scenario,
    data: data.filter((d) => after.has(d.properties.id_inmueble)),
    visible,
    pickable: false,
    getPosition: (d) => d.geometry.coordinates as [number, number],
    getFillColor: (d) => levelColor(after.get(d.properties.id_inmueble) ?? d.properties.nivel),
    getLineColor: hex(mapColors.inspection),
    stroked: true,
    getLineWidth: 2,
    lineWidthUnits: 'pixels',
    getRadius: 10,
    radiusUnits: 'pixels',
    updateTriggers: { getFillColor: [after.size] },
  });
}
