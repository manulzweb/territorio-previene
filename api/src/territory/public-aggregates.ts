import { emptyLevelCounts, levelDistribution, medianLevel, mergePolygons } from "./territory.aggregation.js";
import {
  type Geometry, type LevelCounts, type MaskedLevelCounts, type PropertyRecord, type PublicUnit, RISK_LEVELS, type RiskLevel, type TerritorialLevel,
} from "./territory.types.js";

/**
 * Public (anonymous) aggregates with statistical disclosure control (audit H-1, M-1, M-2). Rules:
 * 1. Small-cell suppression on the neighborhood × zone CROSS-TAB, not per view: cells with fewer than k = 5
 *    properties go to one `grouped` unit, identical in both views. If `grouped` has fewer than 5 it is dropped.
 * 2. Consistent rounding: each published cell (and the `grouped` block) contributes its property count and its
 *    per-level counts rounded to a multiple of 5. Every unit figure (propertyCount, propertiesByLevel,
 *    highCriticalShare, level) is computed ONLY from the sum of those rounded cell figures, so subtracting a
 *    neighborhood from a zone (or any combination of units of both views) yields sums of rounded cells: the
 *    attacker never gets a figure below the rounding base nor an exact count for one property.
 * 3. A per-level count or the high+critical share is published only when the part AND its complement are ≥ 5
 *    in both the exact and the rounded unit totals; otherwise null (M-1, homogeneous units reveal only `level`).
 * 4. `level` (required by the contract) is the upper median of the rounded distribution (see `medianLevel`).
 * 5. Geometry: only hazard-zone polygons of zones with a published cell; `grouped`/`no-zone` have none (M-2).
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

const roundToBase = (count: number) => Math.round(count / MIN_PUBLIC_CELL) * MIN_PUBLIC_CELL;

/** Published contribution of one cross-tab cell (or of the `grouped` block): every figure rounded to base k. */
interface CellFigures {
  propertyCount: number;
  rounded: LevelCounts;
  exact: LevelCounts;
}

function cellFigures(members: readonly PropertyRecord[], levels: ReadonlyMap<string, RiskLevel>): CellFigures {
  const exact = levelDistribution(members, levels);
  const rounded = emptyLevelCounts();
  for (const l of RISK_LEVELS) rounded[l] = roundToBase(exact[l]);
  return { propertyCount: roundToBase(members.length), rounded, exact };
}

const sumLevels = (counts: LevelCounts) => RISK_LEVELS.reduce((sum, l) => sum + counts[l], 0);

/**
 * A part is published only if it and its complement are ≥ k both in the exact and in the rounded unit totals.
 * The published value is always the rounded (cell-additive) one.
 */
function publishable(exactPart: number, exactTotal: number, roundedPart: number, roundedTotal: number): boolean {
  return exactPart >= MIN_PUBLIC_CELL && exactTotal - exactPart >= MIN_PUBLIC_CELL
    && roundedPart >= MIN_PUBLIC_CELL && roundedTotal - roundedPart >= MIN_PUBLIC_CELL;
}

/** Unit figures are sums of cell figures, so any difference between units equals a sum of rounded cells (H-1). */
function toPublicUnit(code: string, name: string, cells: readonly CellFigures[], geometry: Geometry | null): PublicUnit {
  const exact = emptyLevelCounts();
  const rounded = emptyLevelCounts();
  let propertyCount = 0;
  for (const c of cells) {
    propertyCount += c.propertyCount;
    for (const l of RISK_LEVELS) {
      exact[l] += c.exact[l];
      rounded[l] += c.rounded[l];
    }
  }
  const exactScored = sumLevels(exact);
  const roundedScored = sumLevels(rounded);
  const masked: MaskedLevelCounts = { low: null, medium: null, high: null, critical: null };
  for (const l of RISK_LEVELS) {
    if (publishable(exact[l], exactScored, rounded[l], roundedScored)) masked[l] = rounded[l];
  }
  const roundedHigh = rounded.high + rounded.critical;
  const share = publishable(exact.high + exact.critical, exactScored, roundedHigh, roundedScored)
    ? Math.round((roundedHigh / roundedScored) * 10) / 10
    : null;
  return {
    code,
    name,
    level: medianLevel(roundedScored > 0 ? rounded : exact) ?? "low",
    propertyCount,
    geometry,
    propertiesByLevel: masked,
    highCriticalShare: share,
  };
}

interface UnitAcc {
  cells: CellFigures[];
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
    const acc = units.get(code) ?? { cells: [], names: new Set<string>(), zoneCodes: new Set<string>() };
    acc.cells.push(cellFigures(members, levels));
    acc.zoneCodes.add(zoneCodeOf(first));
    for (const m of members) if (m.neighborhood) acc.names.add(m.neighborhood);
    units.set(code, acc);
  }

  const out = [...units.entries()].sort(([a], [b]) => a.localeCompare(b, "en")).map(([code, acc]) => {
    if (territorialLevel === "zone") {
      const zone = zones.get(code);
      const name = zone?.name ?? (code === NO_ZONE_CODE ? NO_ZONE_NAME : code);
      return toPublicUnit(code, name, acc.cells, mergePolygons(zone?.geometries ?? []));
    }
    const name = code === NO_NEIGHBORHOOD_CODE ? NO_NEIGHBORHOOD_NAME : [...acc.names].sort((a, b) => a.localeCompare(b, "es"))[0];
    // Only zones where the neighborhood has a published (≥ k) cell; each zone once (no duplicated polygons).
    const geometries = [...acc.zoneCodes].sort().flatMap((z) => zones.get(z)?.geometries ?? []);
    return toPublicUnit(code, name, acc.cells, mergePolygons(geometries));
  });

  if (suppressed.length >= MIN_PUBLIC_CELL) {
    out.push(toPublicUnit(GROUPED_UNIT_CODE, GROUPED_UNIT_NAME, [cellFigures(suppressed, levels)], null));
  }
  return out;
}
