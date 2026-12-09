import bbox from '@turf/bbox';
import type { InmuebleFeature } from '@/shared/api/types';
import type { Bounds } from '@/map/MapShell';

export function boundsOf(features: InmuebleFeature[]): Bounds | null {
  if (features.length === 0) return null;
  const [w, s, e, n] = bbox({ type: 'FeatureCollection', features } as unknown as GeoJSON.FeatureCollection);
  return [w, s, e, n];
}

export function around(c: [number, number], d = 0.0015): Bounds {
  return [c[0] - d, c[1] - d, c[0] + d, c[1] + d];
}

export const inBounds = (c: number[], b: Bounds): boolean =>
  (c[0] ?? 0) >= b[0] && (c[0] ?? 0) <= b[2] && (c[1] ?? 0) >= b[1] && (c[1] ?? 0) <= b[3];
