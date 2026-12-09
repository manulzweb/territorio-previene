/** Great-circle distance in meters (haversine, mean Earth radius). */
export function distanceMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * A visit is flagged when the captured position is farther from the property than this distance plus the
 * reported GPS accuracy (capped), so a weak signal does not produce false alarms nor hide a visit made elsewhere.
 */
export const LOCATION_MISMATCH_M = 150;
export const MAX_ACCURACY_ALLOWANCE_M = 100;

export function isLocationMismatch(distanceM: number | null, accuracyM: number | null): boolean {
  if (distanceM === null) return false;
  return distanceM > LOCATION_MISMATCH_M + Math.min(accuracyM ?? 0, MAX_ACCURACY_ALLOWANCE_M);
}
