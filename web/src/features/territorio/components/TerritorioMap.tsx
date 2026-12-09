import { useMemo } from 'react';
import MapShell, { type Bounds } from '@/map/MapShell';
import {
  LAYER_IDS,
  historicalEventLayer,
  inspectionLayer,
  newConstructionLayer,
  propertyRiskLayer,
  rainStationLayer,
} from '@/map/layers/deckLayers';
import { ThreatZoneLayer, WaterwayLayer } from '@/map/layers/NativeLayers';
import { useMapUi } from '@/map/store';
import type { CapaPuntos, InmuebleFeature, Visita, ZonasCollection } from '@/shared/api/types';

/** Composición de capas del territorio. Cargado con React.lazy: MapLibre y deck.gl viajan en chunks aparte. */
export default function TerritorioMap(props: {
  inmuebles: InmuebleFeature[];
  zonas?: ZonasCollection;
  estaciones: CapaPuntos['features'];
  eventos: CapaPuntos['features'];
  visitas: Visita[];
  selectedId?: string;
  onSelect: (id: string) => void;
  fitBounds: Bounds | null;
  fitKey: string;
  fitPaddingLeft?: number;
}) {
  const v = useMapUi((s) => s.visibility);
  const layers = useMemo(
    () => [
      historicalEventLayer(props.eventos, v.historicalEvents),
      rainStationLayer(props.estaciones, v.rainStations),
      propertyRiskLayer({ data: props.inmuebles, visible: v.propertyRisk, selectedId: props.selectedId }),
      newConstructionLayer(props.inmuebles, v.newConstruction),
      inspectionLayer(props.visitas, v.inspections),
    ],
    [props.eventos, props.estaciones, props.inmuebles, props.visitas, props.selectedId, v],
  );
  return (
    <MapShell
      ariaLabel="Mapa de riesgo por inmueble. La lista priorizada es la alternativa en tabla."
      deckLayers={layers}
      onPick={(info) => {
        if (info.layer?.id === LAYER_IDS.property && info.object)
          props.onSelect((info.object as InmuebleFeature).properties.id_inmueble);
      }}
      fitBounds={props.fitBounds}
      fitKey={props.fitKey}
      fitPaddingLeft={props.fitPaddingLeft}
    >
      {props.zonas && (
        <>
          <ThreatZoneLayer zonas={props.zonas} visible={v.threatZones} />
          <WaterwayLayer zonas={props.zonas} visible={v.waterways} />
        </>
      )}
    </MapShell>
  );
}
