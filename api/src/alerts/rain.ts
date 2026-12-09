export interface RainZone {
  zoneId: string;
  zoneName: string;
  thresholdMmH: number;
}

export interface Station {
  stationId: string;
  coveredZoneIds: string;
}

export interface Measurement {
  stationId: string;
  measuredAt: string;
  rainMm: number;
}

export function summarizeRain(zones: RainZone[], stations: Station[], measurements: Measurement[]) {
  const time = (hora: string) => Date.parse(`${hora.replace(" ", "T")}:00-05:00`);
  const reference = measurements.reduce((latest, row) => Math.max(latest, time(row.measuredAt)), -Infinity);
  const stationByZone = new Map<string, string>();
  for (const station of stations) {
    for (const zone of station.coveredZoneIds.split(",")) {
      stationByZone.set(zone.trim(), station.stationId);
    }
  }

  return zones.flatMap((zone) => {
    const stationId = stationByZone.get(zone.zoneId);
    if (!stationId) return [];
    const exceedances = measurements.filter((m) => m.stationId === stationId && m.rainMm > zone.thresholdMmH);
    if (!exceedances.length) return [];
    const peakAt = exceedances.reduce((latest, row) => row.measuredAt > latest ? row.measuredAt : latest, "");
    return [{
      ...zone,
      stationId,
      peakMmH: exceedances.reduce((peak, row) => Math.max(peak, row.rainMm), 0),
      peakAt,
      exceedances: exceedances.length,
      active: reference - time(peakAt) <= 24 * 60 * 60 * 1000,
      provenance: "synthetic_challenge" as const,
    }];
  }).sort((a, b) => Number(b.active) - Number(a.active) || b.peakMmH - a.peakMmH || a.zoneId.localeCompare(b.zoneId));
}
