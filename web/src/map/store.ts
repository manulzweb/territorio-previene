import { create } from 'zustand';

/** Solo estado de UI del mapa. El server state vive en TanStack Query. */
export type LayerId =
  | 'threatZones'
  | 'waterways'
  | 'propertyRisk'
  | 'rainStations'
  | 'historicalEvents'
  | 'newConstruction'
  | 'inspections'
  | 'interventionScenario';

interface MapUiState {
  visibility: Record<LayerId, boolean>;
  bounds: [number, number, number, number] | null;
  setVisible: (id: LayerId, visible: boolean) => void;
  setBounds: (b: [number, number, number, number]) => void;
}

export const useMapUi = create<MapUiState>((set) => ({
  visibility: {
    threatZones: true,
    waterways: true,
    propertyRisk: true,
    rainStations: false,
    historicalEvents: false,
    newConstruction: false,
    inspections: false,
    interventionScenario: false,
  },
  bounds: null,
  setVisible: (id, visible) => set((s) => ({ visibility: { ...s.visibility, [id]: visible } })),
  setBounds: (bounds) => set({ bounds }),
}));

export const LAYER_LABELS: Record<LayerId, string> = {
  threatZones: 'Zonas de amenaza',
  waterways: 'Cauces',
  propertyRisk: 'Riesgo por inmueble',
  rainStations: 'Estaciones de lluvia',
  historicalEvents: 'Eventos históricos',
  newConstruction: 'Construcciones nuevas sin visita',
  inspections: 'Visitas de inspección',
  interventionScenario: 'Escenario de intervención',
};
