const STORAGE_KEY = 'prevenia.map.view';

export type MapView = '2d' | '3d' | 'mapbox';

export interface Support3D {
  /** The browser can create a WebGL2 context. */
  available: boolean;
  /** The device looks weak or constrained: start in 2D unless the person chose 3D before. */
  constrained: boolean;
}

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/** Feature detection for the 3D view; never throws. */
export function detectSupport3D(): Support3D {
  if (typeof document === 'undefined') return { available: false, constrained: true };
  let available = false;
  try {
    const probe = document.createElement('canvas');
    available = Boolean(probe.getContext('webgl2'));
  } catch {
    available = false;
  }
  const nav = navigator as Navigator & NavigatorHints;
  const lowCpu = (nav.hardwareConcurrency ?? 8) <= 2;
  const lowMemory = (nav.deviceMemory ?? 8) <= 2;
  const saveData = Boolean(nav.connection?.saveData);
  const phone = window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 768;
  return { available, constrained: lowCpu || lowMemory || saveData || phone };
}

export function readStoredView(): MapView | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === '2d' || value === '3d' || value === 'mapbox' ? value : null;
  } catch {
    return null;
  }
}

export function storeView(view: MapView) {
  try {
    window.localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Private mode: the choice just is not remembered.
  }
}

/** Initial view: the person's last choice, otherwise 3D unless the device is constrained or lacks WebGL2. */
export function initialView(support: Support3D, hasMapbox = false): MapView {
  if (!support.available) return '2d';
  const stored = readStoredView();
  if (stored) return stored === 'mapbox' && !hasMapbox ? '3d' : stored;
  if (support.constrained) return '2d';
  return hasMapbox ? 'mapbox' : '3d';
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
