import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import {
  emptyLevelCounts, mergePolygons, neighborhoodCode, suppressSmallCells, toZoneFeatureProps, type UnitDraft, zoneStats,
} from "./territory.aggregation.js";
import { RISK_LEVEL_PORT, type RiskLevelPort, TERRITORY_DATA_PORT, type TerritoryDataPort } from "./territory.ports.js";
import {
  type Geometry, type PropertyRecord, type PublicAggregates, TERRITORIAL_LEVELS, type TerritorialLevel,
  type ZoneCollection, type ZoneFeatureProps, type ZoneFeatureRecord, type ZoneRiskStats,
} from "./territory.types.js";

const NULL_STATS: { [K in keyof ZoneRiskStats]: null } = {
  propertyCount: null, people: null, propertiesByLevel: null, peopleByLevel: null, highCriticalShare: null, vulnerableInCritical: null,
};

const UNKNOWN_NEIGHBORHOOD = "Sin dato";

export function parseTerritorialLevel(value: unknown): TerritorialLevel {
  if (value === undefined || value === null || value === "") return "zone";
  if (typeof value === "string" && (TERRITORIAL_LEVELS as readonly string[]).includes(value)) return value as TerritorialLevel;
  throw new BadRequestException({ code: "VALIDATION_ERROR", message: "territorialLevel debe ser 'zone' o 'neighborhood'." });
}

/** Read-only territory views of the published edition: `GET /zones` and `GET /public/aggregates`. */
@Injectable()
export class TerritoryService {
  constructor(
    @Inject(TERRITORY_DATA_PORT) private readonly data: TerritoryDataPort,
    @Inject(RISK_LEVEL_PORT) private readonly risk: RiskLevelPort,
  ) {}

  private async publishedEdition() {
    const ingestionId = await this.data.publishedIngestionId();
    if (!ingestionId) {
      throw new ConflictException({ code: "NO_PUBLISHED_EDITION", message: "No hay una edición de datos publicada." });
    }
    const [features, properties, levels] = await Promise.all([
      this.data.zoneFeatures(ingestionId),
      this.data.properties(ingestionId),
      this.risk.levels(ingestionId),
    ]);
    const zones = features.map((f) => ({ record: f, props: toZoneFeatureProps(f.properties, f.zoneId) }));
    return { zones, properties, levels };
  }

  async listZones(): Promise<ZoneCollection> {
    const { zones, properties, levels } = await this.publishedEdition();
    const stats = zoneStats(properties, levels);
    return {
      type: "FeatureCollection",
      features: zones.map(({ record, props }) => ({
        type: "Feature",
        geometry: record.geometry,
        properties: { ...props, ...(props.element === "zone" ? statsOrEmpty(stats.get(props.zoneId), levels !== null) : NULL_STATS) },
      })),
      provenance: levels ? "calculated" : "synthetic_challenge",
      riskAvailable: levels !== null,
    };
  }

  async publicAggregates(territorialLevel: TerritorialLevel): Promise<PublicAggregates> {
    const { zones, properties, levels } = await this.publishedEdition();
    const drafts = territorialLevel === "zone" ? zoneDrafts(zones, properties) : neighborhoodDrafts(zones, properties);
    const { units, suppressedUnitCount } = suppressSmallCells(drafts, levels);
    return { territorialLevel, units, provenance: levels ? "calculated" : "synthetic_challenge", riskAvailable: levels !== null, suppressedUnitCount };
  }
}

function statsOrEmpty(stats: ZoneRiskStats | undefined, riskAvailable: boolean): ZoneRiskStats {
  if (stats) return stats;
  const zero = riskAvailable ? emptyLevelCounts() : null;
  return {
    propertyCount: 0, people: 0, propertiesByLevel: zero, peopleByLevel: zero ? emptyLevelCounts() : null, highCriticalShare: null,
    vulnerableInCritical: riskAvailable ? { childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0 } : null,
  };
}

type ZoneEntry = { record: ZoneFeatureRecord; props: ZoneFeatureProps };

function polygonsByZone(zones: readonly ZoneEntry[]) {
  const out = new Map<string, { name: string; geometries: Array<Geometry | null> }>();
  for (const { record, props } of zones) {
    if (props.element !== "zone" || !props.zoneId) continue;
    const entry = out.get(props.zoneId) ?? { name: props.zoneName, geometries: [] };
    entry.geometries.push(record.geometry);
    out.set(props.zoneId, entry);
  }
  return out;
}

function groupBy(properties: readonly PropertyRecord[], key: (p: PropertyRecord) => string) {
  const out = new Map<string, PropertyRecord[]>();
  for (const p of properties) {
    const k = key(p);
    out.set(k, [...(out.get(k) ?? []), p]);
  }
  return out;
}

/** One unit per zone of the published edition (zones without properties are included, with 0, and get grouped). */
function zoneDrafts(zones: readonly ZoneEntry[], properties: readonly PropertyRecord[]): UnitDraft[] {
  const polygons = polygonsByZone(zones);
  const members = groupBy(properties.filter((p) => p.zoneId), (p) => p.zoneId as string);
  const codes = [...new Set([...polygons.keys(), ...members.keys()])].sort((a, b) => a.localeCompare(b, "en"));
  return codes.map((code) => ({
    code,
    name: polygons.get(code)?.name ?? code,
    members: members.get(code) ?? [],
    geometry: mergePolygons(polygons.get(code)?.geometries ?? []),
  }));
}

/**
 * One unit per neighborhood. The sample has no neighborhood polygons, so the geometry is the (not dissolved)
 * union of the hazard-zone polygons where the neighborhood's properties lie: never property coordinates.
 */
function neighborhoodDrafts(zones: readonly ZoneEntry[], properties: readonly PropertyRecord[]): UnitDraft[] {
  const polygons = polygonsByZone(zones);
  const members = groupBy(properties, (p) => p.neighborhood ?? UNKNOWN_NEIGHBORHOOD);
  return [...members.keys()].sort((a, b) => a.localeCompare(b, "es")).map((name) => {
    const list = members.get(name) ?? [];
    const zoneIds = [...new Set(list.map((p) => p.zoneId).filter((z): z is string => Boolean(z)))].sort();
    return {
      code: neighborhoodCode(name),
      name,
      members: list,
      geometry: mergePolygons(zoneIds.flatMap((z) => polygons.get(z)?.geometries ?? [])),
    };
  });
}
