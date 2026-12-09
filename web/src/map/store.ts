import { create } from 'zustand';

/** UI-only map state. Server state lives in TanStack Query. */
export type LayerId =
  'hazardZones' | 'waterways' | 'propertyRisk' | 'rainStations' | 'historicalEvents' | 'newConstruction';

interface MapUiState {
  visibility: Record<LayerId, boolean>;
  setVisible: (id: LayerId, visible: boolean) => void;
}

export const useMapUi = create<MapUiState>((set) => ({
  visibility: {
    hazardZones: true,
    waterways: true,
    propertyRisk: true,
    rainStations: false,
    historicalEvents: false,
    newConstruction: false,
  },
  setVisible: (id, visible) => set((s) => ({ visibility: { ...s.visibility, [id]: visible } })),
}));

export const LAYER_LABEL: Record<LayerId, string> = {
  hazardZones: 'Zonas de amenaza',
  waterways: 'Cauces',
  propertyRisk: 'Riesgo por inmueble',
  rainStations: 'Estaciones de lluvia',
  historicalEvents: 'Eventos históricos',
  newConstruction: 'Construcciones nuevas sin visita',
};
