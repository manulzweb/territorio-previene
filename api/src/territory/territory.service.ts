import { BadRequestException, ConflictException, Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { publicUnits, type ZoneInfo } from "./public-aggregates.js";
import { emptyLevelCounts, toZoneFeatureProps, zoneStats } from "./territory.aggregation.js";
import { RISK_LEVEL_PORT, type RiskLevelPort, TERRITORY_DATA_PORT, type TerritoryDataPort } from "./territory.ports.js";
import {
  type Geometry, type PublicAggregates, TERRITORIAL_LEVELS, type TerritorialLevel,
  type ZoneCollection, type ZoneFeatureProps, type ZoneFeatureRecord, type ZoneRiskStats,
} from "./territory.types.js";

const NULL_STATS: { [K in keyof ZoneRiskStats]: null } = {
  propertyCount: null, people: null, propertiesByLevel: null, peopleByLevel: null, highCriticalShare: null, vulnerableInCritical: null,
};

export function parseTerritorialLevel(value: unknown): TerritorialLevel {
  if (value === undefined || value === null || value === "") return "zone";
  if (typeof value === "string" && (TERRITORIAL_LEVELS as readonly string[]).includes(value)) return value as TerritorialLevel;
  throw new BadRequestException({ code: "VALIDATION_ERROR", message: "territorialLevel debe ser 'zone' o 'neighborhood'." });
}

type ZoneEntry = { record: ZoneFeatureRecord; props: ZoneFeatureProps };

/** Read-only territory views of the published edition: `GET /zones` and `GET /public/aggregates`. */
@Injectable()
export class TerritoryService {
  /** Public results of the current published edition, by view. Cleared when the published ingestion changes. */
  private publicCache: { ingestionId: string; byLevel: Map<TerritorialLevel, PublicAggregates> } | null = null;

  constructor(
    @Inject(TERRITORY_DATA_PORT) private readonly data: TerritoryDataPort,
    @Inject(RISK_LEVEL_PORT) private readonly risk: RiskLevelPort,
  ) {}

  private async publishedIngestionId(): Promise<string> {
    const ingestionId = await this.data.publishedIngestionId();
    if (!ingestionId) {
      throw new ConflictException({ code: "NO_PUBLISHED_EDITION", message: "No hay una edición de datos publicada." });
    }
    return ingestionId;
  }

  private async edition(ingestionId: string) {
    const [features, properties, levels] = await Promise.all([
      this.data.zoneFeatures(ingestionId),
      this.data.properties(ingestionId),
      this.risk.levels(ingestionId),
    ]);
    const zones: ZoneEntry[] = features
      .map((f) => ({ record: f, props: toZoneFeatureProps(f.properties, f.zoneId, f.geometry?.type) }))
      .filter((z) => z.props.zoneId !== "");
    return { zones, properties, levels };
  }

  /** Contract declares no 503 here: without risk results the zones are still served (`riskAvailable: false`). */
  async listZones(): Promise<ZoneCollection> {
    const { zones, properties, levels } = await this.edition(await this.publishedIngestionId());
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

  /**
   * `units[].level` is a required `RiskLevel`, so without risk results this answers 503 `RISK_UNAVAILABLE`
   * (same semantics as `/plan`). Results are cached per published edition; unavailable risk is never cached.
   */
  async publicAggregates(territorialLevel: TerritorialLevel): Promise<PublicAggregates> {
    const ingestionId = await this.publishedIngestionId();
    if (this.publicCache?.ingestionId !== ingestionId) this.publicCache = { ingestionId, byLevel: new Map() };
    const cached = this.publicCache.byLevel.get(territorialLevel);
    if (cached) return cached;

    const { zones, properties, levels } = await this.edition(ingestionId);
    if (!levels) {
      throw new ServiceUnavailableException({ code: "RISK_UNAVAILABLE", message: "El riesgo de la edición publicada aún no está calculado." });
    }
    const result: PublicAggregates = {
      territorialLevel,
      units: publicUnits(territorialLevel, properties, polygonsByZone(zones), levels),
      provenance: "calculated",
    };
    if (this.publicCache.ingestionId === ingestionId) this.publicCache.byLevel.set(territorialLevel, result);
    return result;
  }
}

function statsOrEmpty(stats: ZoneRiskStats | undefined, riskAvailable: boolean): ZoneRiskStats {
  if (stats) return stats;
  return {
    propertyCount: 0, people: 0,
    propertiesByLevel: riskAvailable ? emptyLevelCounts() : null,
    peopleByLevel: riskAvailable ? emptyLevelCounts() : null,
    highCriticalShare: null,
    vulnerableInCritical: riskAvailable ? { childrenUnder5: 0, olderAdults: 0, peopleWithDisability: 0 } : null,
  };
}

function polygonsByZone(zones: readonly ZoneEntry[]): Map<string, ZoneInfo> {
  const out = new Map<string, ZoneInfo>();
  for (const { record, props } of zones) {
    if (props.element !== "zone") continue;
    const entry = out.get(props.zoneId) ?? { name: props.zoneName, geometries: [] as Geometry[] };
    if (record.geometry) entry.geometries.push(record.geometry);
    out.set(props.zoneId, entry);
  }
  return out;
}
