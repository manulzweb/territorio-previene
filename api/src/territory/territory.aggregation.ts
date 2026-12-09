import {
  type Geometry, type HazardLevel, type HazardType, type LevelCounts, type PropertyRecord, type PublicUnit,
  RISK_LEVELS, type RiskLevel, type ZoneElement, type ZoneFeatureProps, type ZoneRiskStats,
} from "./territory.types.js";

/** k-anonymity threshold for the public view (contract `PublicAggregates`: cells with fewer than 5 properties). */
export const MIN_PUBLIC_CELL = 5;
export const GROUPED_UNIT_CODE = "grouped";
export const GROUPED_UNIT_NAME = "Otras unidades agrupadas (menos de 5 inmuebles cada una)";

export const emptyLevelCounts = (): LevelCounts => ({ low: 0, medium: 0, high: 0, critical: 0 });

const round = (value: number, decimals = 4) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** Distribution of properties per level, counting only properties that have a risk result. */
export function levelDistribution(properties: readonly PropertyRecord[], levels: ReadonlyMap<string, RiskLevel>): LevelCounts {
  const counts = emptyLevelCounts();
  for (const p of properties) {
    const level = levels.get(p.propertyId);
    if (level) counts[level]++;
  }
  return counts;
}

const totalOf = (counts: LevelCounts) => RISK_LEVELS.reduce((sum, level) => sum + counts[level], 0);

export function highCriticalShare(counts: LevelCounts): number | null {
  const total = totalOf(counts);
  return total === 0 ? null : round((counts.high + counts.critical) / total);
}

/**
 * Median level: the highest level L such that properties at level ≥ L are at least half of the unit.
 * Replaces "max level per unit" (audit F-07), which marked almost every zone as critical.
 */
export function medianLevel(counts: LevelCounts): RiskLevel | null {
  const total = totalOf(counts);
  if (total === 0) return null;
  let cumulative = 0;
  for (const level of [...RISK_LEVELS].reverse()) {
    cumulative += counts[level];
    if (cumulative * 2 >= total) return level;
  }
  return "low";
}

/** Per-zone aggregates for `GET /zones`. Risk fields stay null when `levels` is null. */
export function zoneStats(properties: readonly PropertyRecord[], levels: ReadonlyMap<string, RiskLevel> | null): Map<string, ZoneRiskStats> {
  const byZone = new Map<string, PropertyRecord[]>();
  for (const p of properties) {
    if (!p.zoneId) continue;
    const list = byZone.get(p.zoneId) ?? [];
    list.push(p);
    byZone.set(p.zoneId, list);
  }
  const out = new Map<string, ZoneRiskStats>();
  for (const [zoneId, list] of byZone) {
    const stats: ZoneRiskStats = {
      propertyCount: list.length,
      people: list.reduce((sum, p) => sum + p.people, 0),
      propertiesByLevel: null, peopleByLevel: null, highCriticalShare: null, vulnerableInCritical: null,
    };
    if (levels) {
      const peopleByLevel = emptyLevelCounts();
      const vulnerable = { childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0 };
      for (const p of list) {
        const level = levels.get(p.propertyId);
        if (!level) continue;
        peopleByLevel[level] += p.people;
        if (level === "critical") {
          vulnerable.childrenUnder5 += p.childrenUnder5;
          vulnerable.olderAdults += p.olderAdults;
          vulnerable.peopleWithDisability += p.peopleWithDisability;
        }
      }
      stats.propertiesByLevel = levelDistribution(list, levels);
      stats.peopleByLevel = peopleByLevel;
      stats.highCriticalShare = highCriticalShare(stats.propertiesByLevel);
      stats.vulnerableInCritical = vulnerable;
    }
    out.set(zoneId, stats);
  }
  return out;
}

// ---------- Zone feature properties (translation at the boundary, NAMING.md §8.3/§8.5) ----------

const HAZARD_TYPES: Record<string, HazardType> = {
  flood: "flood", landslide: "landslide", wildfire: "wildfire",
  inundacion: "flood", deslizamiento: "landslide", incendio_forestal: "wildfire",
};
const HAZARD_LEVELS: Record<string, HazardLevel> = {
  low: "low", medium: "medium", high: "high", baja: "low", media: "medium", alta: "high",
};
const ELEMENTS: Record<string, ZoneElement> = { zone: "zone", watercourse: "watercourse", zona: "zone", cauce: "watercourse" };

const text = (v: unknown): string | undefined => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);
const numberOf = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/** Reads either the English keys (NAMING v1.0.0) or the source keys still stored by the current ingestion. */
export function toZoneFeatureProps(raw: Record<string, unknown>, fallbackZoneId: string | null): ZoneFeatureProps {
  const pick = (en: string, es: string) => raw[en] ?? raw[es];
  const zoneId = text(pick("zoneId", "id_zona")) ?? fallbackZoneId ?? "";
  const neighborhoodsRaw = pick("neighborhoods", "barrios");
  const neighborhoods = Array.isArray(neighborhoodsRaw)
    ? neighborhoodsRaw.filter((n): n is string => typeof n === "string")
    : text(neighborhoodsRaw)?.split(",").map((n) => n.trim()).filter(Boolean);
  const props: ZoneFeatureProps = {
    zoneId,
    zoneName: text(pick("zoneName", "nombre_zona")) ?? zoneId,
    hazardType: HAZARD_TYPES[text(pick("hazardType", "tipo_amenaza")) ?? ""] ?? null,
    hazardLevel: HAZARD_LEVELS[text(pick("hazardLevel", "nivel_amenaza")) ?? ""] ?? null,
    element: ELEMENTS[text(pick("element", "elemento")) ?? ""] ?? "zone",
  };
  const locality = text(pick("locality", "localidad"));
  const hazardSource = text(pick("hazardSource", "fuente"));
  const rainThresholdMmH = numberOf(pick("rainThresholdMmH", "umbral_lluvia_mm_h"));
  if (locality !== undefined) props.locality = locality;
  if (hazardSource !== undefined) props.hazardSource = hazardSource;
  if (neighborhoods !== undefined) props.neighborhoods = neighborhoods;
  if (rainThresholdMmH !== undefined) props.rainThresholdMmH = rainThresholdMmH;
  return props;
}

// ---------- Public aggregates ----------

/** Merges polygon geometries into one Polygon/MultiPolygon (not dissolved). Lines and points are ignored. */
export function mergePolygons(geometries: ReadonlyArray<Geometry | null>): Geometry | null {
  const polygons: unknown[] = [];
  for (const g of geometries) {
    if (g?.type === "Polygon") polygons.push(g.coordinates);
    else if (g?.type === "MultiPolygon") polygons.push(...g.coordinates);
  }
  if (polygons.length === 0) return null;
  if (polygons.length === 1) return { type: "Polygon", coordinates: polygons[0] as unknown[] };
  return { type: "MultiPolygon", coordinates: polygons };
}

/** Candidate unit before suppression: members are internal only. */
export interface UnitDraft {
  code: string;
  name: string;
  members: PropertyRecord[];
  geometry: Geometry | null;
}

function toPublicUnit(draft: UnitDraft, levels: ReadonlyMap<string, RiskLevel> | null): PublicUnit {
  const distribution = levels ? levelDistribution(draft.members, levels) : null;
  return {
    code: draft.code,
    name: draft.name,
    level: distribution ? medianLevel(distribution) : null,
    propertyCount: draft.members.length,
    geometry: draft.geometry,
    propertiesByLevel: distribution,
    highCriticalShare: distribution ? highCriticalShare(distribution) : null,
  };
}

/**
 * k-anonymity: units with fewer than `MIN_PUBLIC_CELL` properties are grouped into one `grouped` unit;
 * if the group itself has fewer than `MIN_PUBLIC_CELL` properties it is dropped.
 */
export function suppressSmallCells(drafts: readonly UnitDraft[], levels: ReadonlyMap<string, RiskLevel> | null) {
  const kept = drafts.filter((d) => d.members.length >= MIN_PUBLIC_CELL);
  const small = drafts.filter((d) => d.members.length < MIN_PUBLIC_CELL);
  const units = kept.map((d) => toPublicUnit(d, levels));
  const groupedMembers = small.flatMap((d) => d.members);
  if (groupedMembers.length >= MIN_PUBLIC_CELL) {
    units.push(toPublicUnit({
      code: GROUPED_UNIT_CODE,
      name: GROUPED_UNIT_NAME,
      members: groupedMembers,
      geometry: mergePolygons(small.map((d) => d.geometry)),
    }, levels));
  }
  return { units, suppressedUnitCount: small.length };
}

/** URL-safe code for a neighborhood name (no official neighborhood code exists in the sample). */
export function neighborhoodCode(name: string): string {
  return name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
