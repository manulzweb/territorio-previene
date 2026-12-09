import { levelDistribution, medianLevel, mergePolygons } from "./territory.aggregation.js";
import {
  type Geometry, type MaskedLevelCounts, type PropertyRecord, type PublicUnit, RISK_LEVELS, type RiskLevel, type TerritorialLevel,
} from "./territory.types.js";

/**
 * Public (anonymous) aggregates with statistical disclosure control. Rules (log claude-read-api, for DECISIONS.md):
 * 1. k = 5 is applied to the neighborhood × zone CROSS-TAB, not per view: properties in cells with fewer than 5
 *    properties go to one `grouped` unit, identical in both views; zone and neighborhood units are sums of whole
 *    cells with ≥ 5 properties. Round each eligible cell count to a multiple of 5 before summing it in either view.
 *    Both views use the same rounded cells, and published count differences are multiples of 5 (audit H-1).
 * 2. If the `grouped` unit has fewer than 5 properties it is dropped. Its geometry is always null (M-2).
 * 3. Per-level counts are published only when the count AND its complement (propertyCount − count) are ≥ 5, rounded
 *    to the nearest multiple of 5; otherwise null ("fewer than 5 or too concentrated"). Same rule for the
 *    high+critical share (rounded to 0.1). Homogeneous units (e.g. 5/5 critical) get no exact distribution (M-1).
 * 4. `level` (required by the contract) is the upper median level (see `medianLevel`).
 */
export const MIN_PUBLIC_CELL = 5;
export const GROUPED_UNIT_CODE = "grouped";
export const GROUPED_UNIT_NAME = "Otras unidades agrupadas (celdas con menos de 5 inmuebles)";
export const NO_ZONE_CODE = "no-zone";
export const NO_ZONE_NAME = "Sin zona asignada";
export const NO_NEIGHBORHOOD_CODE = "no-data";
export const NO_NEIGHBORHOOD_NAME = "Sin dato";
const NEIGHBORHOOD_PREFIX = "nbh-";

export interface ZoneInfo {
  name: string;
  geometries: Geometry[];
}

const slug = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Deterministic, unique neighborhood code. Names that differ only in case/accents/punctuation share a code
 * (they are the same neighborhood). The `nbh-` prefix keeps codes disjoint from zone ids and reserved codes;
 * missing names and the source value "Sin dato" go to `no-data`.
 */
export function neighborhoodCode(name: string | null): string {
  const s = name ? slug(name) : "";
  return s === "" || s === "sin-dato" ? NO_NEIGHBORHOOD_CODE : `${NEIGHBORHOOD_PREFIX}${s}`;
}

const zoneCodeOf = (p: PropertyRecord) => p.zoneId ?? NO_ZONE_CODE;

/** Count published only if it and its complement are ≥ k; rounded to a multiple of k. */
export function maskCount(count: number, total: number): number | null {
  if (count < MIN_PUBLIC_CELL || total - count < MIN_PUBLIC_CELL) return null;
  return Math.round(count / MIN_PUBLIC_CELL) * MIN_PUBLIC_CELL;
}

export function maskedShare(part: number, total: number): number | null {
  if (part < MIN_PUBLIC_CELL || total - part < MIN_PUBLIC_CELL) return null;
  return Math.round((part / total) * 10) / 10;
}

const roundPublicCount = (count: number) => Math.round(count / MIN_PUBLIC_CELL) * MIN_PUBLIC_CELL;

function toPublicUnit(code: string, name: string, members: readonly PropertyRecord[], geometry: Geometry | null,
  levels: ReadonlyMap<string, RiskLevel>, propertyCount: number): PublicUnit {
  const exact = levelDistribution(members, levels);
  const scored = RISK_LEVELS.reduce((sum, l) => sum + exact[l], 0);
  const masked: MaskedLevelCounts = { low: null, medium: null, high: null, critical: null };
  for (const l of RISK_LEVELS) masked[l] = maskCount(exact[l], scored);
  return {
    code,
    name,
    level: medianLevel(exact) ?? "low",
    propertyCount,
    geometry,
    propertiesByLevel: masked,
    highCriticalShare: maskedShare(exact.high + exact.critical, scored),
  };
}

interface UnitAcc {
  propertyCount: number;
  members: PropertyRecord[];
  names: Set<string>;
  zoneCodes: Set<string>;
}

/** Builds the public units of one view from the cross-tab (rules in the header). */
export function publicUnits(
  territorialLevel: TerritorialLevel,
  properties: readonly PropertyRecord[],
  zones: ReadonlyMap<string, ZoneInfo>,
  levels: ReadonlyMap<string, RiskLevel>,
): PublicUnit[] {
  const cells = new Map<string, PropertyRecord[]>();
  for (const p of properties) {
    const key = `${zoneCodeOf(p)}\u0000${neighborhoodCode(p.neighborhood)}`;
    const list = cells.get(key);
    if (list) list.push(p);
    else cells.set(key, [p]);
  }

  const units = new Map<string, UnitAcc>();
  const suppressed: PropertyRecord[] = [];
  for (const members of cells.values()) {
    if (members.length < MIN_PUBLIC_CELL) {
      suppressed.push(...members);
      continue;
    }
    const first = members[0];
    const code = territorialLevel === "zone" ? zoneCodeOf(first) : neighborhoodCode(first.neighborhood);
    const acc = units.get(code) ?? { propertyCount: 0, members: [], names: new Set<string>(), zoneCodes: new Set<string>() };
    acc.propertyCount += roundPublicCount(members.length);
    acc.members.push(...members);
    acc.zoneCodes.add(zoneCodeOf(first));
    for (const m of members) if (m.neighborhood) acc.names.add(m.neighborhood);
    units.set(code, acc);
  }

  const out = [...units.entries()].sort(([a], [b]) => a.localeCompare(b, "en")).map(([code, acc]) => {
    if (territorialLevel === "zone") {
      const zone = zones.get(code);
      const name = zone?.name ?? (code === NO_ZONE_CODE ? NO_ZONE_NAME : code);
      return toPublicUnit(code, name, acc.members, mergePolygons(zone?.geometries ?? []), levels, acc.propertyCount);
    }
    const name = code === NO_NEIGHBORHOOD_CODE ? NO_NEIGHBORHOOD_NAME : [...acc.names].sort((a, b) => a.localeCompare(b, "es"))[0];
    // Only zones where the neighborhood has a published (≥ k) cell; each zone once (no duplicated polygons).
    const geometries = [...acc.zoneCodes].sort().flatMap((z) => zones.get(z)?.geometries ?? []);
    return toPublicUnit(code, name, acc.members, mergePolygons(geometries), levels, acc.propertyCount);
  });

  if (suppressed.length >= MIN_PUBLIC_CELL) {
    out.push(toPublicUnit(GROUPED_UNIT_CODE, GROUPED_UNIT_NAME, suppressed, null, levels, roundPublicCount(suppressed.length)));
  }
  return out;
}
