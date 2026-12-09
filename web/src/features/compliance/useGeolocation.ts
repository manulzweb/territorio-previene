import { useCallback, useState } from 'react';

export interface Position {
  lat: number;
  lon: number;
  accuracyM: number;
  capturedAt: string;
}

type State =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'ready'; position: Position }
  | { status: 'error'; message: string };

const MESSAGES: Record<number, string> = {
  1: 'El navegador no tiene permiso de ubicación. Actívelo en los ajustes del sitio y vuelva a intentarlo.',
  2: 'No se pudo obtener la ubicación. Salga a un lugar abierto y vuelva a intentarlo.',
  3: 'La ubicación tardó demasiado. Vuelva a intentarlo.',
};

/** One high-accuracy reading of the device position (the visit is verified against the property). */
export function useGeolocation() {
  const [state, setState] = useState<State>({ status: 'idle' });
  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setState({ status: 'error', message: 'Este dispositivo no permite obtener la ubicación.' });
      return;
    }
    setState({ status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (p) =>
        setState({
          status: 'ready',
          position: {
            lat: p.coords.latitude,
            lon: p.coords.longitude,
            accuracyM: p.coords.accuracy,
            capturedAt: new Date(p.timestamp).toISOString(),
          },
        }),
      (e) => setState({ status: 'error', message: MESSAGES[e.code] ?? 'No se pudo obtener la ubicación.' }),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  }, []);
  return { state, locate };
}
